import { router } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Linking, Platform, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { QuickTimeKey } from '@/domain/quick-times';
import { haptics } from '@/features/shared/haptics';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { openAlarmSettings } from '@/services/alarm-permissions';
import { radii, space, useTheme } from '@/theme';

import { AlertModePicker } from './components/AlertModePicker';
import { InlineDateTimePicker, openAndroidDateTimePicker } from './components/DateTimePicker';
import { RepeatPicker } from './components/RepeatPicker';
import { SnoozePicker } from './components/SnoozePicker';
import { TimeChips } from './components/TimeChips';
import { useEditReminderViewModel, type SaveBlock } from './use-edit-reminder-view-model';

type Expanded = 'repeat' | 'snooze' | null;
type SavedHint = 'edit.hint.savedNotificationsOff' | 'edit.hint.savedAlarmsOff';

/** Hints for blocks the user might not notice; an empty title or missing time is self-evident. */
const BLOCK_HINTS: Partial<Record<SaveBlock, string>> = {
  pastTime: 'edit.hint.pastTime',
  noDays: 'edit.hint.noDays',
};

function close(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function openSystemSettings(): void {
  Linking.openSettings().catch(() => undefined); // best-effort deep link
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="overline" color="textMuted" style={styles.sectionLabel} accessibilityRole="header">
      {children}
    </Text>
  );
}

function TopBar({ title, onCancel }: { title: string; onCancel: () => void }) {
  const t = useT();
  return (
    <View style={styles.topBar}>
      <Pressable onPress={onCancel} accessibilityLabel={t('actions.cancel')} style={styles.topSide}>
        <Text variant="headline">{t('actions.cancel')}</Text>
      </Pressable>
      <Text variant="headline" accessibilityRole="header" numberOfLines={2} style={styles.topTitle}>
        {title}
      </Text>
      <View style={styles.topSide} />
    </View>
  );
}

function PrimaryButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[styles.primary, { backgroundColor: colors.tint, opacity: disabled ? 0.45 : 1 }]}>
      <Text variant="headline" color="onTint" style={styles.primaryLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

function Hint({ message, action }: { message: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Card style={styles.hint}>
      <Text variant="callout" accessibilityLiveRegion="polite">
        {message}
      </Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="link" style={styles.hintAction}>
          <Text variant="headline">{action.label} ›</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function NotFound() {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, styles.notFound, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.notFoundBody}>
        <Text variant="title" accessibilityRole="header">
          {t('edit.notFoundTitle')}
        </Text>
        <Text variant="body" color="textMuted">
          {t('edit.notFoundBody')}
        </Text>
      </View>
      <PrimaryButton label={t('a11y.close')} disabled={false} onPress={close} />
    </View>
  );
}

/** Add / Edit bottom sheet: type → tap a time → Add. */
export function EditReminderScreen({ reminderId }: { reminderId?: string }) {
  const vm = useEditReminderViewModel(reminderId);
  const t = useT();
  const { uses24h } = useLocale();
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState<Expanded>(null);
  const [showInlinePicker, setShowInlinePicker] = useState(false);
  /** Saved while a permission was just denied: the sheet stays open on this hint until Done. */
  const [savedHint, setSavedHint] = useState<SavedHint | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const noteRef = useRef<ComponentRef<typeof TextInput>>(null);

  const onFooterLayout = useCallback((e: LayoutChangeEvent) => setFooterHeight(e.nativeEvent.layout.height), []);
  const focusNote = useCallback(() => noteRef.current?.focus(), []);

  const { selectQuickTime, pickDateTime, onDatePickerOpened, save } = vm;

  const onQuickTime = useCallback(
    (key: QuickTimeKey) => {
      // Dismiss the keyboard so the Add button is in reach: type → chip → Add.
      Keyboard.dismiss();
      haptics.light();
      setShowInlinePicker(false);
      selectQuickTime(key);
    },
    [selectQuickTime],
  );

  const pickerValue = new Date(vm.when !== null && vm.when > vm.now ? vm.when : vm.now + 60 * 60_000);
  const onPick = () => {
    Keyboard.dismiss();
    if (Platform.OS === 'android' || !showInlinePicker) onDatePickerOpened();
    if (Platform.OS === 'android') {
      openAndroidDateTimePicker({ value: pickerValue, minimumDate: new Date(vm.now), is24Hour: uses24h, onPick: pickDateTime });
      return;
    }
    // Opening the inline picker also commits its starting value, so the button label is never stale.
    if (!showInlinePicker) pickDateTime(pickerValue.getTime());
    setShowInlinePicker((v) => !v);
  };

  const toggle = (section: Exclude<Expanded, null>) => () => {
    Keyboard.dismiss();
    setExpanded((e) => (e === section ? null : section));
  };

  const onSave = useCallback(async () => {
    const outcome = await save();
    if (outcome === 'notSaved') return;
    haptics.success();
    if (outcome === 'savedNotificationsOff') setSavedHint('edit.hint.savedNotificationsOff');
    else if (outcome === 'savedAlarmsOff') setSavedHint('edit.hint.savedAlarmsOff');
    else close();
  }, [save]);

  if (vm.status === 'notFound') return <NotFound />;
  if (vm.status === 'loading') return <View style={[styles.fill, { backgroundColor: colors.background }]} />;

  const blockHint = vm.blockReason ? BLOCK_HINTS[vm.blockReason] : undefined;
  const footerBottomPadding = Math.max(insets.bottom, space.lg);

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <TopBar title={t(vm.isEdit ? 'edit.titleEdit' : 'edit.titleNew')} onCancel={close} />

      {/* Scrolls the focused input clear of the keyboard plus the sticky footer riding on top of it. */}
      <KeyboardAwareScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        bottomOffset={footerHeight + space.sm}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <Card style={styles.titleCard}>
          <TextInput
            value={vm.title}
            onChangeText={vm.setTitle}
            placeholder={t('edit.whatPlaceholder')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('edit.what')}
            autoFocus={!vm.isEdit}
            returnKeyType="next"
            submitBehavior="submit" // keep the keyboard up while focus moves to the note
            onSubmitEditing={focusNote}
            maxLength={200}
            style={[typography.headline, styles.input, { color: colors.text }]}
          />
          <TextInput
            ref={noteRef}
            value={vm.note}
            onChangeText={vm.setNote}
            placeholder={t('edit.notePlaceholder')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('edit.notePlaceholder')}
            multiline
            returnKeyType="done"
            submitBehavior="blurAndSubmit" // return closes the keyboard instead of adding a line
            onSubmitEditing={Keyboard.dismiss}
            maxLength={1000}
            style={[typography.body, styles.input, { color: colors.text }]}
          />
        </Card>

        <SectionLabel>{t('edit.when')}</SectionLabel>
        <TimeChips
          options={vm.timeOptions}
          pickedLabel={vm.pickedLabel}
          onSelect={onQuickTime}
          onPick={onPick}
        />
        {Platform.OS === 'ios' && showInlinePicker ? (
          <Card style={styles.pickerCard}>
            <InlineDateTimePicker value={pickerValue} minimumDate={new Date(vm.now)} onPick={pickDateTime} />
          </Card>
        ) : null}

        {vm.alertModeOptions.length > 1 ? (
          <>
            <SectionLabel>{t('edit.alertWith')}</SectionLabel>
            <AlertModePicker options={vm.alertModeOptions} value={vm.alertMode} onChange={vm.setAlertMode} />
          </>
        ) : null}

        <Card style={styles.optionsCard}>
          <RepeatPicker
          value={vm.repeat}
            when={vm.when}
            monthDay={vm.monthDay}
            expanded={expanded === 'repeat'}
            onToggle={toggle('repeat')}
            onChange={vm.setRepeat}
/>
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <SnoozePicker
          value={vm.snoozeMinutes}
            expanded={expanded === 'snooze'}
            onToggle={toggle('snooze')}
            onChange={vm.setSnoozeMinutes}
/>
        </Card>

        {savedHint ? (
          <Hint
            message={t(savedHint)}
            action={{
              label: t('edit.openSettings'),
              // Alarms off: the screen for what is off (Android); app settings on iOS.
              onPress: savedHint === 'edit.hint.savedAlarmsOff' ? openAlarmSettings : openSystemSettings,
            }}
          />
        ) : vm.notificationsOff ? (
          <Hint
            message={t('edit.hint.notificationsOff')}
            action={{ label: t('edit.openSettings'), onPress: openSystemSettings }}
/>
        ) : vm.alarmsOff ? (
          <Hint message={t('edit.hint.alarmsOff')} action={{ label: t('edit.openSettings'), onPress: openAlarmSettings }} />
        ) : null}
      </KeyboardAwareScrollView>

      {/* Rides on top of the keyboard while it is open; the keyboard already covers the bottom inset,
          so the opened offset trims the footer's safe-area padding down to a small gap. */}
      <KeyboardStickyView offset={{ closed: 0, opened: footerBottomPadding - space.sm }}>
        <View
          onLayout={onFooterLayout}
          style={[styles.footer, { backgroundColor: colors.background, paddingBottom: footerBottomPadding }]}>
          {blockHint && !savedHint ? (
            <Text variant="callout" color="textMuted" style={styles.footerHint} accessibilityLiveRegion="polite">
              {t(blockHint)}
            </Text>
          ) : null}
          {vm.saveFailed ? (
            <Text variant="callout" color="overdue" style={styles.footerHint} accessibilityLiveRegion="assertive">
              {t('edit.hint.saveFailed')}
            </Text>
          ) : null}
          {savedHint ? (
            <PrimaryButton label={t('actions.done')} disabled={false} onPress={close} />
          ) : (
            <PrimaryButton label={vm.saveLabel} disabled={!vm.canSave} onPress={onSave} />
          )}
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
  },
  topSide: { flex: 1, alignItems: 'flex-start', justifyContent: 'center' },
  topTitle: { flex: 2, textAlign: 'center' },
  content: { padding: space.lg, gap: space.sm, paddingBottom: space.xl },
  titleCard: { gap: space.xs, paddingVertical: space.md },
  input: { paddingVertical: space.xs },
  sectionLabel: { marginTop: space.md, marginHorizontal: space.xs },
  pickerCard: { paddingHorizontal: space.sm, paddingVertical: space.sm },
  optionsCard: { marginTop: space.md, paddingVertical: space.xs },
  separator: { height: StyleSheet.hairlineWidth },
  hint: { marginTop: space.md, gap: space.xs },
  hintAction: { alignSelf: 'flex-start', justifyContent: 'center' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  footerHint: { textAlign: 'center' },
  primary: {
    borderRadius: radii.pill,
    paddingVertical: space.md + 2,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { textAlign: 'center' },
  notFound: { padding: space.lg, justifyContent: 'space-between' },
  notFoundBody: { gap: space.sm, paddingTop: space.xl },
});
