import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import {
  AppleAuthProvider,
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  revokeToken,
  signInWithCredential,
  signOut as firebaseSignOut,
  type AuthCredential,
  type User,
} from '@react-native-firebase/auth';
import { GoogleSignin, isCancelledResponse } from '@react-native-google-signin/google-signin';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { GOOGLE_WEB_CLIENT_ID } from '@/config';
import { analytics } from '@/services/analytics';
import type { RemoteStore } from '@/services/sync/remote-store';

export type AuthProvider = 'apple' | 'google';
/** Nothing personal is kept in app state: no uid, email or name. */
export type AccountUser = { provider: AuthProvider };
export type SignInResult = 'signedIn' | 'cancelled' | 'failed';
export type DeleteResult = 'deleted' | 'cancelled' | 'failed';

export interface AuthService {
  current(): AccountUser | null;
  /** For SyncEngine only; never logged. */
  uid(): string | null;
  /** Auth state changes. */
  subscribe(listener: () => void): () => void;
  /** iOS 13+ with Sign in with Apple available; always false on Android. */
  isAppleAvailable(): Promise<boolean>;
  signIn(provider: AuthProvider): Promise<SignInResult>;
  /** Signs out of Firebase (and Google); local data stays on the device. Never rejects. */
  signOut(): Promise<void>;
  /**
   * Re-authenticates with the account's provider first (a cancel there touches nothing), then deletes
   * the backup, revokes the Apple token and deletes the Firebase user. Any failure after re-auth leaves
   * the user signed in: the caller re-syncs so a partly wiped backup is re-uploaded.
   */
  deleteAccount(remote: RemoteStore): Promise<DeleteResult>;
}

/** A fresh provider credential; `authorizationCode` is Apple's, for token revocation. */
type ProviderCredential = { credential: AuthCredential; authorizationCode: string | null };

// Stable snapshots: useSyncExternalStore compares current() results by identity.
const ACCOUNTS: Record<AuthProvider, AccountUser> = {
  apple: { provider: 'apple' },
  google: { provider: 'google' },
};
const PROVIDER_IDS: Record<string, AuthProvider> = { 'apple.com': 'apple', 'google.com': 'google' };

function providerOf(user: User | null): AuthProvider | null {
  for (const info of user?.providerData ?? []) {
    const provider = PROVIDER_IDS[info.providerId];
    if (provider) return provider;
  }
  return null;
}

function isAppleCancel(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === 'ERR_REQUEST_CANCELED';
}

/** Apple: random raw nonce, its SHA-256 to Apple, the raw nonce with the identity token to Firebase. */
async function appleCredential(): Promise<ProviderCredential | 'cancelled'> {
  const rawNonce = randomUUID();
  const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce);
  let response: AppleAuthentication.AppleAuthenticationCredential;
  try {
    // No scopes: the app keeps no name or email.
    response = await AppleAuthentication.signInAsync({ nonce: hashedNonce });
  } catch (error) {
    if (isAppleCancel(error)) return 'cancelled';
    throw error;
  }
  if (!response.identityToken) throw new Error('Apple sign-in returned no identity token');
  return {
    credential: AppleAuthProvider.credential(response.identityToken, rawNonce),
    authorizationCode: response.authorizationCode,
  };
}

async function googleCredential(): Promise<ProviderCredential | 'cancelled'> {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID }); // cheap and idempotent
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (isCancelledResponse(response)) return 'cancelled';
  if (!response.data.idToken) throw new Error('Google sign-in returned no ID token');
  return { credential: GoogleAuthProvider.credential(response.data.idToken), authorizationCode: null };
}

function providerCredential(provider: AuthProvider): Promise<ProviderCredential | 'cancelled'> {
  return provider === 'apple' ? appleCredential() : googleCredential();
}

export function createAuthService(): AuthService {
  const current = (): AccountUser | null => {
    const provider = providerOf(getAuth().currentUser);
    return provider ? ACCOUNTS[provider] : null;
  };

  async function signIn(provider: AuthProvider): Promise<SignInResult> {
    let result: SignInResult;
    try {
      const fresh = await providerCredential(provider);
      if (fresh === 'cancelled') {
        result = 'cancelled';
      } else {
        await signInWithCredential(getAuth(), fresh.credential);
        result = 'signedIn';
      }
    } catch {
      result = 'failed';
      // Keep the native Google session in step with Firebase.
      if (provider === 'google') await GoogleSignin.signOut().catch(() => undefined);
    }
    analytics.event('sign_in', { provider, result });
    return result;
  }

  async function signOut(): Promise<void> {
    const provider = current()?.provider;
    try {
      await firebaseSignOut(getAuth());
    } catch {
      return; // Still signed in; the UI keeps showing the account.
    }
    if (provider === 'google') await GoogleSignin.signOut().catch(() => undefined);
    analytics.event('sign_out');
  }

  async function removeAccount(remote: RemoteStore): Promise<DeleteResult> {
    const user = getAuth().currentUser;
    const provider = providerOf(user);
    if (!user || !provider) return 'failed';
    try {
      const fresh = await providerCredential(provider);
      if (fresh === 'cancelled') return 'cancelled';
      // Apple's revoke needs this code: without it, fail before anything is touched.
      if (provider === 'apple' && !fresh.authorizationCode) return 'failed';
      await reauthenticateWithCredential(user, fresh.credential);
      await remote.deleteAll(user.uid);
      if (provider === 'apple' && fresh.authorizationCode) await revokeToken(getAuth(), fresh.authorizationCode);
      await deleteUser(user);
    } catch {
      return 'failed';
    }
    if (provider === 'google') await GoogleSignin.signOut().catch(() => undefined);
    return 'deleted';
  }

  return {
    current,
    // Same gate as current(): a uid only for an account the app shows as signed in.
    uid: () => {
      const user = getAuth().currentUser;
      return providerOf(user) ? (user?.uid ?? null) : null;
    },
    subscribe: (listener) => onAuthStateChanged(getAuth(), () => listener()),
    async isAppleAvailable() {
      if (Platform.OS !== 'ios') return false;
      try {
        return await AppleAuthentication.isAvailableAsync();
      } catch {
        return false;
      }
    },
    signIn,
    signOut,
    async deleteAccount(remote) {
      const result = await removeAccount(remote);
      analytics.event('account_deleted', { result });
      return result;
    },
  };
}

/** The signed-in account (provider only), re-rendering on auth state changes. */
export function useAccount(auth: AuthService): AccountUser | null {
  return useSyncExternalStore(auth.subscribe, auth.current, () => null);
}
