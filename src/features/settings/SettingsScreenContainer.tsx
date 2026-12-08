import { useT } from '@/i18n';
import { openUrl } from '@/services/system';

import { alarmStatusKey } from './alarm-status-key';
import { NOTIFICATION_STATUS_KEY } from './constants';
import { SettingsScreen } from './SettingsScreen';
import { useSettingsViewModel } from './use-settings-view-model';

/** Settings' behaviour: the view model, the status texts of the permission rows, and the privacy link. */
export const SettingsScreenContainer = () => {
  const vm = useSettingsViewModel();
  const t = useT();
  const alarmsOff = vm.alarmStatus === 'off';
  return (
    <SettingsScreen
      vm={vm}
      alarmsValue={t(vm.alarmStatus === 'off' ? 'settings.alarmsOff' : alarmStatusKey(vm.alarmStatus))}
      // "Off — Open Settings" as a link to the alarm settings (Android: the screen for what is off).
      onOpenAlarmSettings={alarmsOff ? vm.openAlarmSettings : undefined}
      notificationsValue={t(NOTIFICATION_STATUS_KEY[vm.notificationPermission])}
      onOpenPrivacyPolicy={() => openUrl(vm.privacyPolicyUrl)}
    />
  );
};
