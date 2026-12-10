import * as AppleAuthentication from 'expo-apple-authentication';
import { ActivityIndicator, View } from 'react-native';

import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { signInButtonHeight } from '@/components/sign-in-button-height';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { radii, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import type { AccountViewModel } from '../use-settings-view-model';
import { styles } from './AccountSection.styles';
import { ActionRow } from './ActionRow';

/**
 * Settings → Account: backup status, then Apple (when available) / Google sign-in, or Sync now, Sign out
 * and Delete account behind confirms. No email or name is shown: nothing personal is kept.
 */
type AccountSectionProps = {
  account: AccountViewModel;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onSignInApple: () => void;
  onSignInGoogle: () => void;
};

export const AccountSection = ({ account, onSignOut, onDeleteAccount, onSignInApple, onSignInGoogle }: AccountSectionProps) => {
  const t = useT();
  const { colors, scheme } = useTheme();
  const { busy } = account;
  const { fontScale } = useTextScale();
  const signInHeight = signInButtonHeight(fontScale);

  return (
    <>
      <View style={styles.status}>
        <Text variant="body" style={styles.statusText} accessibilityLiveRegion="polite">
          {account.status}
        </Text>
        {busy ? (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel={t('account.working')} />
        ) : null}
      </View>
      {account.scope ? (
        <Text variant="callout" color="textMuted">
          {account.scope}
        </Text>
      ) : null}
      {account.error ? (
        <Text variant="callout" color="overdue" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {account.error}
        </Text>
      ) : null}

      {account.signedIn ? (
        <View>
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <ActionRow
            label={t('account.syncNow')}
            color="text"
            disabled={busy || account.syncing}
            onPress={account.syncNow}
          />
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <ActionRow label={t('account.signOut')} color="text" disabled={busy} onPress={onSignOut} />
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <ActionRow label={t('account.deleteAccount')} color="overdue" disabled={busy} onPress={onDeleteAccount} />
        </View>
      ) : (
        <>
          <Text variant="callout" color="textMuted">
            {t('account.signedOutHint')}
          </Text>
          <View style={styles.buttons}>
            {account.appleAvailable ? (
              <View style={busy ? styles.disabled : null}>
                <AppleAuthentication.AppleAuthenticationButton
                  testID="apple-sign-in"
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                  buttonStyle={
                    scheme === 'dark'
                      ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                      : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                  }
                  cornerRadius={radii.md}
                  accessibilityState={{ disabled: busy }}
                  style={[styles.appleButton, { height: signInHeight }]}
                  onPress={onSignInApple}
                />
              </View>
            ) : null}
            <GoogleSignInButton
              label={t('account.signInWithGoogle')}
              disabled={busy}
              height={signInHeight}
              onPress={onSignInGoogle}
            />
          </View>
        </>
      )}
    </>
  );
};
