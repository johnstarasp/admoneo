import { act, renderHook } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import * as AppleAuthentication from 'expo-apple-authentication';
import {
  AppleAuthProvider,
  GoogleAuthProvider,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  revokeToken,
  signInWithCredential,
  signOut,
} from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { GOOGLE_WEB_CLIENT_ID } from '@/config';
import { updateSettings } from '@/data/settings';
import type { RemoteStore } from '@/services/sync/remote-store';
import { loggedEvents } from '@test/support/analytics-guard';

import { createAuthService, useAccount } from '../auth-service';

jest.mock('expo-crypto', () => ({
  randomUUID: () => 'raw-nonce',
  digestStringAsync: jest.fn((_alg: string, data: string) => Promise.resolve(`sha256(${data})`)),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));

type FakeUser = { uid: string; providerData: { providerId: string }[] };
const auth = getAuth() as unknown as { currentUser: FakeUser | null };
const appleUser: FakeUser = { uid: 'uid-apple', providerData: [{ providerId: 'apple.com' }] };
const googleUser: FakeUser = { uid: 'uid-google', providerData: [{ providerId: 'google.com' }] };
const cancelError = () => Object.assign(new Error('The user canceled'), { code: 'ERR_REQUEST_CANCELED' });
const appleSignIn = AppleAuthentication.signInAsync as jest.Mock;
const googleSignIn = GoogleSignin.signIn as jest.Mock;

function appleSucceeds(code = 'auth-code') {
  appleSignIn.mockResolvedValue({ identityToken: 'apple-id-token', authorizationCode: code });
}
function googleSucceeds() {
  googleSignIn.mockResolvedValue({ type: 'success', data: { idToken: 'google-id-token' } });
}
function remoteStore(calls: string[] = []): RemoteStore & { deleteAll: jest.Mock } {
  return {
    pull: jest.fn(),
    push: jest.fn(),
    pruneHistory: jest.fn(),
    deleteAll: jest.fn(async () => void calls.push('deleteAll')),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  Storage.clear();
  updateSettings({ diagnosticsConsent: 'granted' });
  auth.currentUser = null;
  jest.replaceProperty(Platform, 'OS', 'ios');
  (signInWithCredential as jest.Mock).mockImplementation(async (_a: unknown, cred: { providerId: string }) => {
    auth.currentUser = cred.providerId === 'apple.com' ? appleUser : googleUser;
    return { user: auth.currentUser };
  });
  (signOut as jest.Mock).mockImplementation(async () => {
    auth.currentUser = null;
  });
  (deleteUser as jest.Mock).mockImplementation(async () => {
    auth.currentUser = null;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('current / uid', () => {
  it('exposes only the provider of the signed-in user, and the uid separately', () => {
    const service = createAuthService();
    expect(service.current()).toBeNull();
    expect(service.uid()).toBeNull();
    auth.currentUser = { ...appleUser, email: 'a@b.c', displayName: 'Ann' } as FakeUser;
    expect(service.current()).toEqual({ provider: 'apple' });
    expect(service.current()).toBe(service.current()); // stable snapshot for useSyncExternalStore
    expect(service.uid()).toBe('uid-apple');
    auth.currentUser = googleUser;
    expect(service.current()).toEqual({ provider: 'google' });
    auth.currentUser = { uid: 'uid-other', providerData: [{ providerId: 'password' }] };
    expect(service.current()).toBeNull();
    expect(service.uid()).toBeNull(); // never a uid without an account the app shows
  });
});

describe('isAppleAvailable', () => {
  it('asks the native module on iOS', async () => {
    (AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await expect(createAuthService().isAppleAvailable()).resolves.toBe(false);
    await expect(createAuthService().isAppleAvailable()).resolves.toBe(true);
  });

  it('is false on Android without asking', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await expect(createAuthService().isAppleAvailable()).resolves.toBe(false);
    expect(AppleAuthentication.isAvailableAsync).not.toHaveBeenCalled();
  });
});

describe('signIn with Apple', () => {
  it('passes the hashed nonce to Apple and the raw nonce to Firebase', async () => {
    appleSucceeds();
    await expect(createAuthService().signIn('apple')).resolves.toBe('signedIn');
    expect(appleSignIn).toHaveBeenCalledWith(expect.objectContaining({ nonce: 'sha256(raw-nonce)' }));
    expect(AppleAuthProvider.credential).toHaveBeenCalledWith('apple-id-token', 'raw-nonce');
    expect(signInWithCredential).toHaveBeenCalledWith(auth, { providerId: 'apple.com' });
    expect(loggedEvents()).toEqual([['sign_in', { provider: 'apple', result: 'signedIn' }]]);
  });

  it('returns cancelled without calling Firebase when the user cancels', async () => {
    appleSignIn.mockRejectedValue(cancelError());
    await expect(createAuthService().signIn('apple')).resolves.toBe('cancelled');
    expect(signInWithCredential).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([['sign_in', { provider: 'apple', result: 'cancelled' }]]);
  });

  it('fails without an identity token or when Firebase rejects', async () => {
    appleSignIn.mockResolvedValueOnce({ identityToken: null, authorizationCode: null });
    await expect(createAuthService().signIn('apple')).resolves.toBe('failed');
    expect(signInWithCredential).not.toHaveBeenCalled();
    appleSucceeds();
    (signInWithCredential as jest.Mock).mockRejectedValueOnce(new Error('network'));
    await expect(createAuthService().signIn('apple')).resolves.toBe('failed');
    expect(GoogleSignin.signOut).not.toHaveBeenCalled();
  });
});

describe('signIn with Google', () => {
  it('configures the web client id, checks Play services first on Android, then signs in to Firebase', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const order: string[] = [];
    (GoogleSignin.hasPlayServices as jest.Mock).mockImplementation(async () => (order.push('playServices'), true));
    googleSignIn.mockImplementation(async () => {
      order.push('signIn');
      return { type: 'success', data: { idToken: 'google-id-token' } };
    });
    await expect(createAuthService().signIn('google')).resolves.toBe('signedIn');
    expect(GoogleSignin.configure).toHaveBeenCalledWith({ webClientId: GOOGLE_WEB_CLIENT_ID });
    expect(order).toEqual(['playServices', 'signIn']);
    expect(GoogleAuthProvider.credential).toHaveBeenCalledWith('google-id-token');
    expect(signInWithCredential).toHaveBeenCalledWith(auth, { providerId: 'google.com' });
    expect(loggedEvents()).toEqual([['sign_in', { provider: 'google', result: 'signedIn' }]]);
  });

  it('skips the Play services check on iOS', async () => {
    googleSucceeds();
    await expect(createAuthService().signIn('google')).resolves.toBe('signedIn');
    expect(GoogleSignin.hasPlayServices).not.toHaveBeenCalled();
  });

  it('returns cancelled for a cancelled response', async () => {
    googleSignIn.mockResolvedValue({ type: 'cancelled', data: null });
    await expect(createAuthService().signIn('google')).resolves.toBe('cancelled');
    expect(signInWithCredential).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([['sign_in', { provider: 'google', result: 'cancelled' }]]);
  });

  it('fails when Play services are missing or the native call throws', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    (GoogleSignin.hasPlayServices as jest.Mock).mockRejectedValueOnce(new Error('PLAY_SERVICES_NOT_AVAILABLE'));
    await expect(createAuthService().signIn('google')).resolves.toBe('failed');
    googleSignIn.mockRejectedValueOnce(new Error('native'));
    await expect(createAuthService().signIn('google')).resolves.toBe('failed');
    expect(signInWithCredential).not.toHaveBeenCalled();
  });

  it('signs out of the native Google session when Firebase rejects the credential', async () => {
    googleSucceeds();
    (signInWithCredential as jest.Mock).mockRejectedValueOnce(new Error('network'));
    await expect(createAuthService().signIn('google')).resolves.toBe('failed');
    expect(GoogleSignin.signOut).toHaveBeenCalled();
  });
});

describe('signOut', () => {
  it('signs out of Firebase and Google for a Google account', async () => {
    auth.currentUser = googleUser;
    const service = createAuthService();
    await service.signOut();
    expect(signOut).toHaveBeenCalledWith(auth);
    expect(GoogleSignin.signOut).toHaveBeenCalled();
    expect(service.current()).toBeNull();
    expect(loggedEvents()).toEqual([['sign_out', undefined]]);
  });

  it('leaves Google alone for an Apple account', async () => {
    auth.currentUser = appleUser;
    await createAuthService().signOut();
    expect(signOut).toHaveBeenCalled();
    expect(GoogleSignin.signOut).not.toHaveBeenCalled();
  });

  it('never rejects', async () => {
    auth.currentUser = googleUser;
    (GoogleSignin.signOut as jest.Mock).mockRejectedValueOnce(new Error('native'));
    await expect(createAuthService().signOut()).resolves.toBeUndefined();
    (signOut as jest.Mock).mockRejectedValueOnce(new Error('native'));
    await expect(createAuthService().signOut()).resolves.toBeUndefined();
  });
});

describe('deleteAccount', () => {
  function track(calls: string[]) {
    (reauthenticateWithCredential as jest.Mock).mockImplementation(async () => void calls.push('reauth'));
    (revokeToken as jest.Mock).mockImplementation(async () => void calls.push('revoke'));
    (deleteUser as jest.Mock).mockImplementation(async () => {
      calls.push('delete');
      auth.currentUser = null;
    });
  }

  it('Apple: re-authenticates, deletes the backup, revokes the token, then deletes the user', async () => {
    auth.currentUser = appleUser;
    appleSucceeds('fresh-code');
    const calls: string[] = [];
    track(calls);
    const remote = remoteStore(calls);
    await expect(createAuthService().deleteAccount(remote)).resolves.toBe('deleted');
    expect(calls).toEqual(['reauth', 'deleteAll', 'revoke', 'delete']);
    expect(appleSignIn).toHaveBeenCalledWith(expect.objectContaining({ nonce: 'sha256(raw-nonce)' }));
    expect(reauthenticateWithCredential).toHaveBeenCalledWith(appleUser, { providerId: 'apple.com' });
    expect(remote.deleteAll).toHaveBeenCalledWith('uid-apple');
    expect(revokeToken).toHaveBeenCalledWith(auth, 'fresh-code');
    expect(deleteUser).toHaveBeenCalledWith(appleUser);
    expect(loggedEvents()).toEqual([['account_deleted', { result: 'deleted' }]]);
  });

  it('Google: re-authenticates, deletes the backup and the user, without an Apple revoke', async () => {
    auth.currentUser = googleUser;
    googleSucceeds();
    const calls: string[] = [];
    track(calls);
    await expect(createAuthService().deleteAccount(remoteStore(calls))).resolves.toBe('deleted');
    expect(calls).toEqual(['reauth', 'deleteAll', 'delete']);
    expect(revokeToken).not.toHaveBeenCalled();
  });

  it('a cancelled re-authentication touches nothing', async () => {
    auth.currentUser = appleUser;
    appleSignIn.mockRejectedValue(cancelError());
    const remote = remoteStore();
    const service = createAuthService();
    await expect(service.deleteAccount(remote)).resolves.toBe('cancelled');
    expect(reauthenticateWithCredential).not.toHaveBeenCalled();
    expect(remote.deleteAll).not.toHaveBeenCalled();
    expect(revokeToken).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(service.current()).toEqual({ provider: 'apple' });
    expect(loggedEvents()).toEqual([['account_deleted', { result: 'cancelled' }]]);
  });

  it('a failed re-authentication deletes nothing', async () => {
    auth.currentUser = googleUser;
    googleSucceeds();
    (reauthenticateWithCredential as jest.Mock).mockRejectedValueOnce(new Error('auth/user-mismatch'));
    const remote = remoteStore();
    await expect(createAuthService().deleteAccount(remote)).resolves.toBe('failed');
    expect(remote.deleteAll).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('user deletion rejecting → failed and the user stays signed in', async () => {
    auth.currentUser = appleUser;
    appleSucceeds();
    (deleteUser as jest.Mock).mockRejectedValueOnce(new Error('auth/requires-recent-login'));
    const remote = remoteStore();
    const service = createAuthService();
    await expect(service.deleteAccount(remote)).resolves.toBe('failed');
    expect(remote.deleteAll).toHaveBeenCalled();
    expect(service.current()).toEqual({ provider: 'apple' });
    expect(service.uid()).toBe('uid-apple');
    expect(signOut).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual([['account_deleted', { result: 'failed' }]]);
  });

  it('a missing Apple authorization code fails before anything is touched', async () => {
    auth.currentUser = appleUser;
    appleSignIn.mockResolvedValue({ identityToken: 'apple-id-token', authorizationCode: null });
    const remote = remoteStore();
    const service = createAuthService();
    await expect(service.deleteAccount(remote)).resolves.toBe('failed');
    expect(reauthenticateWithCredential).not.toHaveBeenCalled();
    expect(remote.deleteAll).not.toHaveBeenCalled();
    expect(revokeToken).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(service.current()).toEqual({ provider: 'apple' });
    expect(loggedEvents()).toEqual([['account_deleted', { result: 'failed' }]]);
  });

  it('a revoke failure stops before the user deletion and keeps the user signed in', async () => {
    auth.currentUser = appleUser;
    appleSucceeds();
    (revokeToken as jest.Mock).mockRejectedValueOnce(new Error('network'));
    const remote = remoteStore();
    const service = createAuthService();
    await expect(service.deleteAccount(remote)).resolves.toBe('failed');
    expect(remote.deleteAll).toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
    expect(service.current()).toEqual({ provider: 'apple' });
  });

  it('a backup deletion failure stops before the revoke and the user deletion', async () => {
    auth.currentUser = appleUser;
    appleSucceeds();
    const remote = remoteStore();
    remote.deleteAll.mockRejectedValueOnce(new Error('timeout'));
    await expect(createAuthService().deleteAccount(remote)).resolves.toBe('failed');
    expect(revokeToken).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('fails when nobody is signed in', async () => {
    const remote = remoteStore();
    await expect(createAuthService().deleteAccount(remote)).resolves.toBe('failed');
    expect(appleSignIn).not.toHaveBeenCalled();
    expect(remote.deleteAll).not.toHaveBeenCalled();
  });
});

describe('useAccount', () => {
  it('follows auth state changes', async () => {
    let fire: () => void = () => undefined;
    (onAuthStateChanged as jest.Mock).mockImplementation((_a: unknown, next: () => void) => {
      fire = next;
      return () => undefined;
    });
    const service = createAuthService();
    const { result } = await renderHook(() => useAccount(service));
    expect(result.current).toBeNull();
    await act(async () => {
      auth.currentUser = googleUser;
      fire();
    });
    expect(result.current).toEqual({ provider: 'google' });
    await act(async () => {
      auth.currentUser = null;
      fire();
    });
    expect(result.current).toBeNull();
  });
});
