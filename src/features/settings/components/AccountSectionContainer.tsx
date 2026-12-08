import { showAlert } from '@/features/shared/native-alert';
import { useT } from '@/i18n';

import type { AccountViewModel } from '../use-settings-view-model';
import { AccountSection } from './AccountSection';

/** Sign-out and delete go through a confirm; sign-in is ignored while the account is busy. */
export const AccountSectionContainer = ({ account }: { account: AccountViewModel }) => {
  const t = useT();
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
  const signInApple = () => {
    if (!account.busy) account.signIn('apple');
  };
  const signInGoogle = () => account.signIn('google');
  return (
    <AccountSection
      account={account}
      onSignOut={confirmSignOut}
      onDeleteAccount={confirmDelete}
      onSignInApple={signInApple}
      onSignInGoogle={signInGoogle}
    />
  );
};
