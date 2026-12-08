import { router, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  Keyboard,
  Linking,
  Platform,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { QuickTimeKey } from '@/domain/quick-times';
import type { AlertMode } from '@/domain/types';
import { haptics } from '@/features/shared/haptics';
import { showAlert } from '@/features/shared/native-alert';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { openAlarmSettings } from '@/services/alarm-permissions';
import { radii, space, useTheme } from '@/theme';
import { TEXT_SCALE_CAPS, useTextScale } from '@/theme/useTextScale';

import { AlertModePickerContainer } from './components/AlertModePickerContainer';
import { openAndroidDateTimePicker } from './components/android-date-time-picker';
import { InlineDateTimePicker } from './components/DateTimePicker';
import { RepeatPickerContainer } from './components/RepeatPickerContainer';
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

/** Focus the title even if the sheet never reports the end of its slide-in (it normally does in ~0.4 s). */
const TITLE_FOCUS_FALLBACK_MS = 800;

type TransitionEndEvent = { data?: { closing?: boolean } };
type TransitionListener = (type: 'transitionEnd', cb: (e: TransitionEndEvent) => void) => () => void;

/**
 * Focuses the title once the sheet has finished sliding in. `autoFocus` focused it mid-animation: the
 * keyboard scroll was measured against a moving sheet (the form opened scrolled past the title) and the
 * first typed key could be lost.
 */
function useFocusAfterTransition(ref: RefObject<ComponentRef<typeof TextInput> | null>, enabled: boolean): void {
  const navigation = useNavigation();
  useEffect(() => {
    if (!enabled) return;
    let done = false;
    const focus = () => {
      if (done) return;
      done = true;
      // The user already tapped a field (e.g. the note) before the sheet settled: don't pull focus back.
      if (TextInput.State.currentlyFocusedInput()) return;
      ref.current?.focus();
    };
    const addListener = navigation.addListener as unknown as TransitionListener;
    const unsubscribe = addListener('transitionEnd', (e) => {
      if (!e.data?.closing) focus();
    });
    const fallback = setTimeout(focus, TITLE_FOCUS_FALLBACK_MS);
    return () => {
      done = true;
      unsubscribe();
      clearTimeout(fallback);
    };
  }, [enabled, navigation, ref]);
}

/**
 * How far above the keyboard a focused input must end. With the keyboard up, the sticky footer sits on it
 * lifted by its height minus the trimmed safe-area padding (`opened` offset = bottomPadding − sm), so only
 * that part covers the form; a small gap is added on top. Without a sticky footer (large text, nothing to
 * show) the keyboard covers the spacer and only the gap remains. Counting the whole footer plus its padding
 * scrolled the form further than needed, past the title on small screens.
 */
export function keyboardBottomOffset(footerHeight: number, footerBottomPadding: number, sticky: boolean): number {
  if (!sticky) return space.sm;
  return Math.max(0, footerHeight - (footerBottomPadding - space.sm)) + space.sm;
}

/**
 * Where to scroll so a card that just opened (the inline calendar) is fully in view, or null when it already is.
 * Scrolls only as far as needed for the card's bottom plus `gap` to reach the viewport's bottom; a card taller
 * than the viewport is aligned by its top instead, so its start is never scrolled out of sight.
 */
export function revealOffset(top: number, height: number, scrollY: number, viewport: number, gap: number): number | null {
  const target = Math.min(top + height + gap - viewport, top - gap);
  return target > scrollY ? target : null;
}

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

/** Large-text top bar: Cancel and Add / Save grow like a title so both fit one row (Greek: Ακύρωση · Αποθήκευση). */
const TOP_ACTION_SCALE_CAP = TEXT_SCALE_CAPS.title;

type HeaderSave = { label: string; a11yLabel: string; disabled: boolean; onPress: () => void };

function TopBar({
  title,
  onCancel,
  save,
}: {
  title: string;
  onCancel: () => void;
  /** Large text only: Add / Save moves up here so the form gets the room the footer took. */
  save?: HeaderSave;
}) {
  const t = useT();
  const { isLarge } = useTextScale();
  if (isLarge) {
    // Cancel / Add on their own row, the title on its own line: nothing wraps mid-word or truncates.
    return (
      <View testID="edit-top-bar" style={styles.topBarLarge}>
        <View testID="edit-top-actions" style={styles.topActions}>
          <Pressable onPress={onCancel} accessibilityLabel={t('actions.cancel')} style={styles.topAction}>
            <Text variant="headline" numberOfLines={1} maxFontSizeMultiplier={TOP_ACTION_SCALE_CAP}>
              {t('actions.cancel')}
            </Text>
          </Pressable>
          {save ? (
            <Pressable
              testID="edit-top-save"
              onPress={save.onPress}
              disabled={save.disabled}
              accessibilityLabel={save.a11yLabel}
              accessibilityState={{ disabled: save.disabled }}
              style={[styles.topAction, styles.topActionEnd, save.disabled && styles.dimmed]}>
              <Text variant="headline" color="tint" numberOfLines={1} maxFontSizeMultiplier={TOP_ACTION_SCALE_CAP}>
                {save.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      </View>
    );
  }
  return (
    <View testID="edit-top-bar" style={styles.topBar}>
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

/** Android presents this screen full-screen (not as a sheet), so it clears the status bar itself. */
const topInset = (top: number) => (Platform.OS === 'android' ? top : 0);

function NotFound() {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.fill,
        styles.notFound,
        { backgroundColor: colors.background, paddingTop: topInset(insets.top), paddingBottom: insets.bottom + space.lg },
      ]}>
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
  const { fontScale, isEnlarged, isLarge } = useTextScale();
  const [expanded, setExpanded] = useState<Expanded>(null);
  const [showInlinePicker, setShowInlinePicker] = useState(false);
  /** Saved while a permission was just denied: the sheet stays open on this hint until Done. */
  const [savedHint, setSavedHint] = useState<SavedHint | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const noteRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof KeyboardAwareScrollView>>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  /** Set when the inline calendar opens: its first layout scrolls it into view. */
  const revealPicker = useRef(false);
  /** The open calendar's place in the form, kept so it can be revealed again once the sheet has grown. */
  const pickerRect = useRef<{ y: number; height: number } | null>(null);
  const sheetNavigation = useNavigation();
  /** The user chose Discard: stop guarding so the repeated close goes through. */
  const [discarded, setDiscarded] = useState(false);

  useFocusAfterTransition(titleRef, !vm.isEdit);

  // Cancel, swipe down, header back and Android back all ask first when something was changed.
  const disablePrevention = usePreventRemove(vm.isDirty && !discarded, ({ repeat }) => {
    Keyboard.dismiss();
    showAlert(t('edit.discard.title'), t('edit.discard.message'), [
      { text: t('edit.discard.keepEditing'), style: 'cancel' },
      {
        text: t('edit.discard.discard'),
        style: 'destructive',
        onPress: () => {
          setDiscarded(true);
          repeat();
        },
      },
    ]);
  });

  const onFooterLayout = useCallback((e: LayoutChangeEvent) => setFooterHeight(e.nativeEvent.layout.height), []);
  const focusNote = useCallback(() => noteRef.current?.focus(), []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  }, []);
  const reveal = useCallback(() => {
    const rect = pickerRect.current;
    if (!rect) return;
    const target = revealOffset(rect.y, rect.height, scrollY.current, viewportHeight.current, space.md);
    if (target !== null) requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: target, animated: true }));
  }, []);
  const onScrollLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const grew = e.nativeEvent.layout.height > viewportHeight.current;
      viewportHeight.current = e.nativeEvent.layout.height;
      // The sheet just grew to full height for the calendar: reveal it again with the new room.
      if (grew && revealPicker.current) {
        revealPicker.current = false;
        reveal();
      }
    },
    [reveal],
  );
  const onPickerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      if (!revealPicker.current) return;
      const { y, height } = e.nativeEvent.layout;
      pickerRect.current = { y, height };
      // iOS 3/4 sheet on a small phone: the calendar is taller than the room left, so open the sheet fully
      // and reveal once it has grown (onScrollLayout); otherwise reveal now.
      if (Platform.OS === 'ios' && height + 2 * space.md > viewportHeight.current) {
        sheetNavigation.setOptions({ sheetAllowedDetents: [1] });
        // Already full height (nothing grows): reveal with the room there is, aligned by its top.
        setTimeout(() => {
          if (!revealPicker.current) return;
          revealPicker.current = false;
          reveal();
        }, 400);
        return;
      }
      revealPicker.current = false;
      reveal();
    },
    [reveal, sheetNavigation],
  );

  const { selectQuickTime, pickDateTime, onDatePickerOpened, save, setAlertMode } = vm;

  const onAlertMode = useCallback(
    (mode: AlertMode) => {
      Keyboard.dismiss();
      setAlertMode(mode);
    },
    [setAlertMode],
  );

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
    if (!showInlinePicker) {
      pickDateTime(pickerValue.getTime());
      revealPicker.current = true;
    }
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
    else {
      // Saved: nothing to discard. Lift the guard now, as the re-render with the saved state may come after close().
      disablePrevention();
      close();
    }
  }, [save, disablePrevention]);

  if (vm.status === 'notFound') return <NotFound />;
  if (vm.status === 'loading') return <View style={[styles.fill, { backgroundColor: colors.background }]} />;

  const blockHint = vm.blockReason ? BLOCK_HINTS[vm.blockReason] : undefined;
  const footerBottomPadding = Math.max(insets.bottom, space.lg);
  // Large text: Add / Save lives in the top bar (the short verb; assistive tech hears the full label).
  const headerSave: HeaderSave | undefined =
    isLarge && !savedHint
      ? {
          label: t(vm.isEdit ? 'actions.save' : 'actions.add'),
          a11yLabel: vm.saveLabel,
          disabled: !vm.canSave,
          onPress: onSave,
        }
      : undefined;
  // Android sizes a multiline input by its text, not by a placeholder that wraps at larger text sizes: while
  // empty, keep room for two lines so the placeholder is not cut off.
  const placeholderRoom = (variant: 'headline' | 'body', value: string) =>
    Platform.OS === 'android' && isEnlarged && value === ''
      ? { minHeight: 2 * (typography[variant].lineHeight ?? 0) * Math.min(fontScale, TEXT_SCALE_CAPS[variant]) + 2 * space.xs }
      : null;
  const footerHint = blockHint && !savedHint ? blockHint : undefined;
  const footerEmpty = headerSave !== undefined && !footerHint && !vm.saveFailed;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: topInset(insets.top) }]}>
      <TopBar title={t(vm.isEdit ? 'edit.titleEdit' : 'edit.titleNew')} onCancel={close} save={headerSave} />

      {/* Scrolls the focused input clear of the keyboard plus the sticky footer riding on top of it. */}
      <KeyboardAwareScrollView
        ref={scrollRef}
        onScroll={onScroll}
        onLayout={onScrollLayout}
        style={styles.fill}
        contentContainerStyle={styles.content}
        bottomOffset={keyboardBottomOffset(footerHeight, footerBottomPadding, !footerEmpty)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <Card style={styles.titleCard}>
          <TextInput
            value={vm.title}
            onChangeText={vm.setTitle}
            placeholder={t('edit.whatPlaceholder')}
            placeholderTextColor={colors.textMuted}
            ref={titleRef}
            accessibilityLabel={t('edit.what')}
            multiline={isEnlarged} // larger text: a long title wraps instead of scrolling out of sight
            returnKeyType="next"
            submitBehavior="submit" // keep the keyboard up while focus moves to the note
            onSubmitEditing={focusNote}
            maxLength={200}
            maxFontSizeMultiplier={TEXT_SCALE_CAPS.headline}
            style={[typography.headline, styles.input, { color: colors.text }, placeholderRoom('headline', vm.title)]}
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
            maxFontSizeMultiplier={TEXT_SCALE_CAPS.body}
            style={[typography.body, styles.input, { color: colors.text }, placeholderRoom('body', vm.note)]}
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
          <View onLayout={onPickerLayout}>
            <Card style={styles.pickerCard}>
              <InlineDateTimePicker value={pickerValue} minimumDate={new Date(vm.now)} onPick={pickDateTime} />
            </Card>
          </View>
        ) : null}

        {vm.alertModeOptions.length > 1 ? (
          <>
            <SectionLabel>{t('edit.alertWith')}</SectionLabel>
            <AlertModePickerContainer options={vm.alertModeOptions} value={vm.alertMode} onChange={onAlertMode} />
          </>
        ) : null}

        <Card style={styles.optionsCard}>
          <RepeatPickerContainer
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
      {footerEmpty ? (
        // Large text, nothing to say: only the safe-area gap stays at the bottom.
        <View style={{ height: insets.bottom }} onLayout={onFooterLayout} />
      ) : (
        <KeyboardStickyView offset={{ closed: 0, opened: footerBottomPadding - space.sm }}>
          <View
            onLayout={onFooterLayout}
            style={[styles.footer, { backgroundColor: colors.background, paddingBottom: footerBottomPadding }]}>
            {footerHint ? (
              <Text variant="callout" color="textMuted" style={styles.footerHint} accessibilityLiveRegion="polite">
                {t(footerHint)}
              </Text>
            ) : null}
            {vm.saveFailed ? (
              <Text variant="callout" color="overdue" style={styles.footerHint} accessibilityLiveRegion="assertive">
                {t('edit.hint.saveFailed')}
              </Text>
            ) : null}
            {savedHint ? (
              <PrimaryButton label={t('actions.done')} disabled={false} onPress={close} />
            ) : headerSave ? null : (
              <PrimaryButton label={vm.saveLabel} disabled={!vm.canSave} onPress={onSave} />
            )}
          </View>
        </KeyboardStickyView>
      )}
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
  topBarLarge: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.xs },
  topActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  topAction: { justifyContent: 'center', flexShrink: 1 },
  topActionEnd: { alignItems: 'flex-end' },
  dimmed: { opacity: 0.45 },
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
