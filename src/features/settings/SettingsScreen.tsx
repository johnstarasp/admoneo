import { Platform, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listBottomPadding } from '@/components/list-bottom-padding';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { SnoozeMinutes } from '@/domain/types';
import { AlertModePickerContainer } from '@/features/edit/components/AlertModePickerContainer';
import { Chip } from '@/features/edit/components/Chip';
import { SNOOZE_OPTIONS } from '@/features/edit/constants';
import { useT } from '@/i18n';
import { useTheme, NO_SCROLL_BARS } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { AccountSectionContainer } from './components/AccountSectionContainer';
import { Choice } from './components/Choice';
import { NameCardContainer } from './components/NameCardContainer';
import { Section } from './components/Section';
import { SettingsLinkRow } from './components/SettingsLinkRow';
import { LANGUAGES, THEMES } from './constants';
import { styles } from './SettingsScreen.styles';
import type { SettingsViewModel } from './use-settings-view-model';

type SettingsScreenProps = {
  vm: SettingsViewModel;
  alarmsValue: string;
  /** Set only when alarms are off: the status then links to the system settings. */
  onOpenAlarmSettings?: () => void;
  notificationsValue: string;
  onOpenPrivacyPolicy: () => void;
};

/** Account (backup), appearance (light / dark theme), language, reminder defaults, notification permission and About. */
export const SettingsScreen = ({
  vm,
  alarmsValue,
  onOpenAlarmSettings,
  notificationsValue,
  onOpenPrivacyPolicy,
}: SettingsScreenProps) => {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { isLarge } = useTextScale();
  const { settings } = vm;

  return (
    <ScrollView {...NO_SCROLL_BARS}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingBottom: listBottomPadding(Platform.OS, insets.bottom) }]}>
      <Section title={t('settings.account')}>
        <AccountSectionContainer account={vm.account} />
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
            <AlertModePickerContainer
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
          {/* The whole row opens the app's notification settings; when denied its status reads as a link. */}
          <SettingsLinkRow
            label={t('settings.notifications')}
            value={notificationsValue}
            onPress={vm.openNotificationSettings}
            action={vm.notificationPermission === 'denied'}
            accessibilityRole="button"
          />
          {vm.notificationPermission === 'denied' ? (
            <Text variant="callout" color="textMuted">
              {t('settings.notificationsDenied')}
            </Text>
          ) : null}
        </View>
        <View style={[styles.separator, { backgroundColor: colors.separator }]} />
        <SettingsLinkRow
          label={t('settings.alarms')}
          value={alarmsValue}
          onPress={onOpenAlarmSettings}
          action={!!onOpenAlarmSettings}
        />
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
            testID="diagnostics-switch"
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
        <NameCardContainer />
      </View>

      <Section title={t('settings.about')}>
        <Pressable
          onPress={onOpenPrivacyPolicy}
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
};
