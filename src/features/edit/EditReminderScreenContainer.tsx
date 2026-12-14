import { useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  Platform,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInput,
} from 'react-native';
import { useKeyboardState, type KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { QuickParseResult } from '@/domain/quick-parse';
import type { QuickTimeKey } from '@/domain/quick-times';
import type { AlertMode } from '@/domain/types';
import { haptics } from '@/features/shared/haptics';
import { showAlert } from '@/features/shared/prompts';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { openAlarmSettings } from '@/services/alarm-permissions';
import { space, useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { openAndroidDateTimePicker } from './components/android-date-time-picker';
import { EditNotFound } from './components/EditNotFound';
import { BLOCK_HINTS } from './constants';
import { closeEdit, openSystemSettings } from './edit-navigation';
import type { Expanded, HeaderSave, SavedHint } from './edit-types';
import { EditReminderScreen } from './EditReminderScreen';
import { styles } from './EditReminderScreen.styles';
import { aboveKeyboardOffset, keyboardBottomOffset, revealOffset } from './scroll-offsets';
import { useEditReminderViewModel } from './use-edit-reminder-view-model';
import { useFocusAfterTransition } from './use-focus-after-transition';
import { useQuickParse } from './use-quick-parse';

/**
 * The add / edit sheet's behaviour: the view model, the discard guard, the date picker (inline on iOS,
 * dialogs on Android) and revealing it, keyboard and footer measurements, and what to say after saving.
 */
type EditReminderScreenContainerProps = {
  reminderId?: string;
  /** A new reminder made from this note (prefilled, and linked to it). */
  noteId?: string;
  /** A new reminder's starting title (from Siri). */
  initialText?: string;
};

export const EditReminderScreenContainer = ({ reminderId, noteId, initialText }: EditReminderScreenContainerProps) => {
  const vm = useEditReminderViewModel(reminderId, noteId, initialText);
  const t = useT();
  const { uses24h } = useLocale();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isLarge } = useTextScale();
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

  // A new, empty reminder's title. A sheet prefilled from a note keeps the keyboard down, so the times show.
  useFocusAfterTransition(titleRef, !vm.isEdit && !vm.isPrefilled && vm.status === 'ready');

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

  const { selectQuickTime, pickDateTime, onDatePickerOpened, save, setAlertMode, setTitle, setRepeat } = vm;

  // Quick add: "Call mom tomorrow at 6" → Use fills the time and repeat and keeps "Call mom".
  const onQuickParse = useCallback(
    (result: QuickParseResult) => {
      haptics.light();
      setShowInlinePicker(false);
      setTitle(result.title);
      pickDateTime(result.at);
      if (result.repeat) setRepeat(result.repeat);
    },
    [setTitle, pickDateTime, setRepeat],
  );
  const quickParseRef = useRef<ComponentRef<typeof View>>(null);
  const keyboardHeight = useKeyboardState((k) => (k.isVisible ? k.height : 0));
  const quickParse = useQuickParse({ text: vm.title, now: vm.now, ready: vm.status === 'ready', onUse: onQuickParse });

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
      closeEdit();
    }
  }, [save, disablePrevention]);

  if (vm.status === 'notFound') return <EditNotFound onClose={closeEdit} />;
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
  const footerHint = blockHint && !savedHint ? blockHint : undefined;
  const footerEmpty = headerSave !== undefined && !footerHint && !vm.saveFailed;

  const bottomOffset = keyboardBottomOffset(footerHeight, footerBottomPadding, !footerEmpty);
  // The chip sits under the title being typed; with large text on a small phone it would land under the keyboard.
  // Measured against the scroll view in the same (sheet) coordinates: the sheet's bottom is the scroll view's bottom
  // plus the footer under it, and the keyboard rises from there.
  const onQuickParseLayout = () =>
    requestAnimationFrame(() =>
      scrollRef.current?.measureInWindow((_sx, scrollTop, _sw, scrollHeight) =>
        quickParseRef.current?.measureInWindow((_x, y, _w, h) => {
          const sheetBottom = scrollTop + scrollHeight + footerHeight;
          const card = { top: y, bottom: y + h };
          const target = aboveKeyboardOffset(card, scrollTop, sheetBottom, keyboardHeight, bottomOffset, scrollY.current);
          if (target !== null) scrollRef.current?.scrollTo({ y: target, animated: true });
        }),
      ),
    );

  const hint = savedHint
    ? {
        message: t(savedHint),
        action: {
          label: t('edit.openSettings'),
          // Alarms off: the screen for what is off (Android); app settings on iOS.
          onPress: savedHint === 'edit.hint.savedAlarmsOff' ? openAlarmSettings : openSystemSettings,
        },
      }
    : vm.notificationsOff
      ? { message: t('edit.hint.notificationsOff'), action: { label: t('edit.openSettings'), onPress: openSystemSettings } }
      : vm.alarmsOff
        ? { message: t('edit.hint.alarmsOff'), action: { label: t('edit.openSettings'), onPress: openAlarmSettings } }
        : null;

  return (
    <EditReminderScreen
      vm={vm}
      expanded={expanded}
      showInlinePicker={showInlinePicker}
      pickerValue={pickerValue}
      headerSave={headerSave}
      hint={hint}
      footerHint={footerHint}
      footerEmpty={footerEmpty}
      footerBottomPadding={footerBottomPadding}
      bottomOffset={bottomOffset}
      showDone={savedHint !== null}
      quickParse={quickParse.chip}
      quickParseRef={quickParseRef}
      onQuickParseLayout={onQuickParseLayout}
      onQuickParseUse={quickParse.use}
      onQuickParseDismiss={quickParse.dismiss}
      titleRef={titleRef}
      noteRef={noteRef}
      scrollRef={scrollRef}
      onScroll={onScroll}
      onScrollLayout={onScrollLayout}
      onPickerLayout={onPickerLayout}
      onFooterLayout={onFooterLayout}
      onFocusNote={focusNote}
      onQuickTime={onQuickTime}
      onPick={onPick}
      onToggleRepeat={toggle('repeat')}
      onToggleSnooze={toggle('snooze')}
      onAlertMode={onAlertMode}
      onSave={onSave}
      onClose={closeEdit}
    />
  );
};
