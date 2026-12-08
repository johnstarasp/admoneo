import * as AppleAuthentication from 'expo-apple-authentication';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { signInButtonHeight } from '@/components/sign-in-button-height';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { showAlert } from '@/features/shared/native-alert';
import { useT } from '@/i18n';
import { radii, space, useTheme, type ColorRole } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import type { AccountViewModel } from '../use-settings-view-model';

const BUTTON_HEIGHT = 44;
const DISABLED_OPACITY = 0.45;

function ActionRow({
  label,
  color,
  disabled,
  onPress,
}: {
  label: string;
  color: ColorRole;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.row, disabled ? styles.disabled : null]}>
      <Text variant="body" color={color}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Settings → Account: backup status, then Apple (when available) / Google sign-in, or Sync now, Sign out
 * and Delete account behind confirms. No email or name is shown: nothing personal is kept.
 */
export function AccountSection({ account }: { account: AccountViewModel }) {
  const t = useT();
  const { colors, scheme } = useTheme();
  const { busy } = account;
  const { fontScale } = useTextScale();
  const signInHeight = signInButtonHeight(fontScale);

  const confirmSignOut = () =>
    showAlert(t('account.signOutTitle'), t('account.signOutMessage'), [
      { text: t('actions.cancel'), style: 'cancel' },
      { text: t('account.signOutConfirm'), onPress: account.signOut },
    ]);
  const confirmDelete = () =>
    showAlert(t('account.deleteTitle'), t('account.deleteMessage'), [
      { text: t('actions.cancel'), style: 'cancel' },
      { text: t('account.deleteConfirm'), style: 'destructive', onPress: account.deleteAccount },
    ]);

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
          <ActionRow label={t('account.signOut')} color="text" disabled={busy} onPress={confirmSignOut} />
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <ActionRow label={t('account.deleteAccount')} color="overdue" disabled={busy} onPress={confirmDelete} />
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
                  onPress={() => {
                    if (!busy) account.signIn('apple');
                  }}
                />
              </View>
            ) : null}
            <GoogleSignInButton
              label={t('account.signInWithGoogle')}
              disabled={busy}
              height={signInHeight}
              onPress={() => account.signIn('google')}
            />
          </View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statusText: { flex: 1 },
  buttons: { gap: space.sm },
  appleButton: { width: '100%' },
  row: { justifyContent: 'center', minHeight: BUTTON_HEIGHT },
  disabled: { opacity: DISABLED_OPACITY },
  separator: { height: StyleSheet.hairlineWidth },
});
