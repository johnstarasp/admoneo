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
import { openUrl } from '@/services/system';
import { space, useTheme } from '@/theme';

import { AccountSection } from './components/AccountSection';
import { useSettingsViewModel, type AlarmStatus } from './use-settings-view-model';

const THEMES = [
  ['system', 'settings.themeSystem'],
  ['light', 'settings.themeLight'],
  ['dark', 'settings.themeDark'],
] as const;

const PALETTES = [
  ['periwinkle', 'settings.palettePeriwinkle'],
  ['orange', 'settings.paletteOrange'],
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
    const value = t('settings.alarmsOff');
    return (
      <Pressable
        onPress={onOpenSettings}
        accessibilityRole="link"
        accessibilityLabel={`${label}, ${value}`}
        style={styles.linkRow}>
        <Text variant="body">{label}</Text>
        <Text variant="body" color="tint" style={styles.rowValue}>
          {value}
        </Text>
      </Pressable>
    );
  }
  const value = t(alarmStatusKey(status));
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.linkRow}>
      <Text variant="body">{label}</Text>
      <Text variant="body" color="textMuted" style={styles.rowValue}>
        {value}
      </Text>
    </View>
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

/** Account (backup), appearance (theme + colour palette), language, reminder defaults, notification permission and About. */
export function SettingsScreen() {
  const vm = useSettingsViewModel();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { settings } = vm;

  const permissionKey = {
    granted: 'settings.permissionGranted',
    denied: 'settings.permissionDenied',
    undetermined: 'settings.permissionUndetermined',
  }[vm.notificationPermission];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
      <Section title={t('settings.account')}>
        <AccountSection account={vm.account} />
      </Section>

      <Section title={t('settings.theme')}>
        <Choice options={THEMES} value={settings.theme} onChange={vm.setTheme} label={t} />
        <View style={styles.group}>
          <Text variant="body">{t('settings.palette')}</Text>
          <Choice options={PALETTES} value={settings.palette} onChange={vm.setPalette} label={t} />
        </View>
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
        <Text variant="body">{t(permissionKey)}</Text>
        {vm.notificationPermission === 'granted' ? null : (
          <Text variant="callout" color="textMuted">
            {t('settings.notificationsDenied')}
          </Text>
        )}
        <Chip
          label={t('settings.openSettings')}
          selected={false}
          accessibilityRole="button"
          onPress={vm.openSystemSettings}
        />
        <View style={[styles.separator, { backgroundColor: colors.separator }]} />
        <AlarmsRow status={vm.alarmStatus} onOpenSettings={vm.openAlarmSettings} />
      </Section>

      <Section title={t('settings.privacy')}>
        <View style={styles.switchRow}>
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
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md },
  rowValue: { flexShrink: 1, textAlign: 'right' },
  separator: { height: StyleSheet.hairlineWidth },
});
