import { type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { SnoozeMinutes } from '@/domain/types';
import { Chip } from '@/features/edit/components/Chip';
import { AlertModePicker } from '@/features/edit/components/AlertModePicker';
import { SNOOZE_OPTIONS } from '@/features/edit/use-edit-reminder-view-model';
import { useT } from '@/i18n';
import type { NotificationPermission } from '@/services/notification-permissions';
import { openUrl } from '@/services/system';
import { space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { AccountSection } from './components/AccountSection';
import { NameCard } from './components/NameCard';
import { SettingsLinkRow } from './components/SettingsLinkRow';
import { useSettingsViewModel, type AlarmStatus } from './use-settings-view-model';

const THEMES = [
  ['system', 'settings.themeSystem'],
  ['light', 'settings.themeLight'],
  ['dark', 'settings.themeDark'],
] as const;

const LANGUAGES = [
  ['system', 'settings.languageSystem'],
  ['en', 'settings.languageEn'],
  ['el', 'settings.languageEl'],
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted" accessibilityRole="header">
        {title}
      </Text>
      <Card style={styles.card}>{children}</Card>
    </View>
  );
}

const alarmStatusKey = (status: Exclude<AlarmStatus, 'off'>): string => {
  switch (status) {
    case 'on':
      return 'settings.alarmsOn';
    case 'notAsked':
      return 'settings.alarmsNotAsked';
    case 'unavailable':
      return Platform.OS === 'ios' ? 'settings.alarmsUnavailableIos' : 'settings.alarmsUnavailable';
  }
};

/** "Alarms  On" — or, when denied, "Off — Open Settings" as a link to the alarm settings (Android: the screen for what is off). */
function AlarmsRow({ status, onOpenSettings }: { status: AlarmStatus; onOpenSettings: () => void }) {
  const t = useT();
  const label = t('settings.alarms');
  if (status === 'off') {
    return <SettingsLinkRow label={label} value={t('settings.alarmsOff')} onPress={onOpenSettings} action />;
  }
  return <SettingsLinkRow label={label} value={t(alarmStatusKey(status))} />;
}

const NOTIFICATION_STATUS_KEY: Record<NotificationPermission, string> = {
  granted: 'settings.notificationsOn',
  denied: 'settings.notificationsOff',
  undetermined: 'settings.notificationsNotAsked',
};

/**
 * "Notifications  On", laid out like the Alarms row. The whole row opens the app's notification
 * settings; when denied its status reads "Off — Open Settings" as a link.
 */
function NotificationsRow({
  permission,
  onOpenSettings,
}: {
  permission: NotificationPermission;
  onOpenSettings: () => void;
}) {
  const t = useT();
  return (
    <SettingsLinkRow
      label={t('settings.notifications')}
      value={t(NOTIFICATION_STATUS_KEY[permission])}
      onPress={onOpenSettings}
      action={permission === 'denied'}
      accessibilityRole="button"
    />
  );
}

function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  label: (key: string) => string;
}) {
  return (
    <View accessibilityRole="radiogroup" style={styles.wrap}>
      {options.map(([v, key]) => (
        <Chip key={v} label={label(key)} selected={v === value} accessibilityRole="radio" onPress={() => onChange(v)} />
      ))}
    </View>
  );
}

/** Account (backup), appearance (light / dark theme), language, reminder defaults, notification permission and About. */
export function SettingsScreen() {
  const vm = useSettingsViewModel();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const { settings } = vm;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Section title={t('settings.account')}>
        <AccountSection account={vm.account} />
      </Section>

      <Section title={t('settings.theme')}>
        <Choice options={THEMES} value={settings.theme} onChange={vm.setTheme} label={t} />
      </Section>

      <Section title={t('settings.language')}>
        <Choice options={LANGUAGES} value={settings.language} onChange={vm.setLanguage} label={t} />
      </Section>

      <Section title={t('settings.remindersSection')}>
        {vm.alertModeOptions.length > 1 ? (
          <View style={styles.group}>
            <Text variant="body">{t('settings.defaultAlertMode')}</Text>
            <AlertModePicker
              options={vm.alertModeOptions}
              value={settings.defaultAlertMode}
              onChange={vm.setDefaultAlertMode}
            />
          </View>
        ) : null}
        <View style={styles.group}>
          <Text variant="body">{t('settings.defaultSnooze')}</Text>
          <View accessibilityRole="radiogroup" style={styles.wrap}>
            {SNOOZE_OPTIONS.map((m: SnoozeMinutes) => (
              <Chip
                key={m}
                label={t('edit.snoozeMinutes', { count: m })}
                selected={m === settings.defaultSnoozeMinutes}
                accessibilityRole="radio"
                onPress={() => vm.setDefaultSnooze(m)}
              />
            ))}
          </View>
        </View>
      </Section>

      <Section title={t('settings.notifications')}>
        <View>
          <NotificationsRow permission={vm.notificationPermission} onOpenSettings={vm.openNotificationSettings} />
          {vm.notificationPermission === 'denied' ? (
            <Text variant="callout" color="textMuted">
              {t('settings.notificationsDenied')}
            </Text>
          ) : null}
        </View>
        <View style={[styles.separator, { backgroundColor: colors.separator }]} />
        <AlarmsRow status={vm.alarmStatus} onOpenSettings={vm.openAlarmSettings} />
      </Section>

      <Section title={t('settings.privacy')}>
        {/* Large text: the switch goes under the text, which then gets the full width. */}
        <View style={[styles.switchRow, isLarge && styles.switchRowLarge]}>
          <View style={styles.switchText}>
            <Text variant="body">{t('settings.shareDiagnostics')}</Text>
            <Text variant="callout" color="textMuted">
              {t('settings.shareDiagnosticsHint')}
            </Text>
          </View>
          <Switch
            value={vm.diagnosticsEnabled}
            onValueChange={vm.setDiagnosticsEnabled}
            accessibilityLabel={t('settings.shareDiagnostics')}
            accessibilityRole="switch"
            thumbColor={colors.switchThumb}
            trackColor={{ true: colors.tint, false: colors.switchTrackOff }}
            ios_backgroundColor={colors.switchTrackOff}
          />
        </View>
      </Section>

      <View style={styles.section}>
        <Text variant="overline" color="textMuted" accessibilityRole="header">
          {t('settings.name.section')}
        </Text>
        <NameCard />
      </View>

      <Section title={t('settings.about')}>
        <Pressable
          onPress={() => openUrl(vm.privacyPolicyUrl)}
          accessibilityRole="link"
          accessibilityLabel={t('settings.privacyPolicy')}
          style={styles.linkRow}>
          <Text variant="body" color="tint">
            {t('settings.privacyPolicy')}
          </Text>
        </Pressable>
        {vm.smokeTest ? (
          <Pressable onPress={vm.smokeTest.sendTestError} accessibilityLabel={t('settings.smokeError')} style={styles.linkRow}>
            <Text variant="body" color="tint">
              {t('settings.smokeError')}
            </Text>
          </Pressable>
        ) : null}
        {vm.smokeTest?.canCrash ? (
          <Pressable onPress={vm.smokeTest.crash} accessibilityLabel={t('settings.smokeCrash')} style={styles.linkRow}>
            <Text variant="body" color="overdue">
              {t('settings.smokeCrash')}
            </Text>
          </Pressable>
        ) : null}
        <View accessible accessibilityLabel={`${t('settings.version')}, ${vm.version}`} style={styles.linkRow}>
          <Text variant="body">{t('settings.version')}</Text>
          <Text variant="body" color="textMuted">
            {vm.version}
          </Text>
        </View>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  section: { gap: space.sm },
  card: { gap: space.md },
  group: { gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  switchText: { flex: 1, gap: space.xs },
  switchRowLarge: { flexDirection: 'column', alignItems: 'flex-start' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  separator: { height: StyleSheet.hairlineWidth },
});
