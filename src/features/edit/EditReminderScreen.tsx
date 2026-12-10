import type { ComponentRef, RefObject } from 'react';
import {
  Keyboard,
  Platform,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import type { QuickTimeKey } from '@/domain/quick-times';
import type { AlertMode } from '@/domain/types';
import { useT } from '@/i18n';
import { space, useTheme, NO_SCROLL_BARS } from '@/theme';
import { TEXT_SCALE_CAPS, useTextScale } from '@/theme/useTextScale';

import { AlertModePickerContainer } from './components/AlertModePickerContainer';
import { InlineDateTimePicker } from './components/DateTimePicker';
import { Hint } from './components/Hint';
import { PrimaryButton } from './components/PrimaryButton';
import { QuickParseChip } from './components/QuickParseChip';
import { RepeatPickerContainer } from './components/RepeatPickerContainer';
import { SectionLabel } from './components/SectionLabel';
import { SnoozePicker } from './components/SnoozePicker';
import { TimeChips } from './components/TimeChips';
import { TopBar } from './components/TopBar';
import { topInset } from './edit-navigation';
import type { Expanded, HeaderSave } from './edit-types';
import { styles } from './EditReminderScreen.styles';
import type { EditReminderViewModel } from './use-edit-reminder-view-model';
import type { QuickParseChipModel } from './use-quick-parse';

type EditReminderScreenProps = {
  vm: EditReminderViewModel;
  expanded: Expanded;
  showInlinePicker: boolean;
  pickerValue: Date;
  /** Large text: Add / Save in the top bar instead of the footer. */
  headerSave: HeaderSave | undefined;
  hint: { message: string; action: { label: string; onPress: () => void } } | null;
  /** Translation key of a hint shown above the footer button. */
  footerHint: string | undefined;
  footerEmpty: boolean;
  footerBottomPadding: number;
  /** How far above the keyboard a focused input ends. */
  bottomOffset: number;
  /** Saved with a permission off: the footer shows Done. */
  showDone: boolean;
  /** What quick add understood in the title, or null. */
  quickParse: QuickParseChipModel | null;
  quickParseRef: RefObject<ComponentRef<typeof View> | null>;
  /** The chip appeared or changed size: keep it clear of the keyboard. */
  onQuickParseLayout: () => void;
  onQuickParseUse: () => void;
  onQuickParseDismiss: () => void;
  titleRef: RefObject<ComponentRef<typeof TextInput> | null>;
  noteRef: RefObject<ComponentRef<typeof TextInput> | null>;
  scrollRef: RefObject<ComponentRef<typeof KeyboardAwareScrollView> | null>;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollLayout: (e: LayoutChangeEvent) => void;
  onPickerLayout: (e: LayoutChangeEvent) => void;
  onFooterLayout: (e: LayoutChangeEvent) => void;
  onFocusNote: () => void;
  onQuickTime: (key: QuickTimeKey) => void;
  onPick: () => void;
  onToggleRepeat: () => void;
  onToggleSnooze: () => void;
  onAlertMode: (mode: AlertMode) => void;
  onSave: () => void;
  onClose: () => void;
};

/** Add / Edit bottom sheet: type → tap a time → Add. */
export const EditReminderScreen = ({
  vm,
  expanded,
  showInlinePicker,
  pickerValue,
  headerSave,
  hint,
  footerHint,
  footerEmpty,
  footerBottomPadding,
  bottomOffset,
  showDone,
  quickParse,
  quickParseRef,
  onQuickParseLayout,
  onQuickParseUse,
  onQuickParseDismiss,
  titleRef,
  noteRef,
  scrollRef,
  onScroll,
  onScrollLayout,
  onPickerLayout,
  onFooterLayout,
  onFocusNote,
  onQuickTime,
  onPick,
  onToggleRepeat,
  onToggleSnooze,
  onAlertMode,
  onSave,
  onClose,
}: EditReminderScreenProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale, isEnlarged } = useTextScale();
  // Android sizes a multiline input by its text, not by a placeholder that wraps at larger text sizes: while
  // empty, keep room for two lines so the placeholder is not cut off.
  const placeholderRoom = (variant: 'headline' | 'body', value: string) =>
    Platform.OS === 'android' && isEnlarged && value === ''
      ? { minHeight: 2 * (typography[variant].lineHeight ?? 0) * Math.min(fontScale, TEXT_SCALE_CAPS[variant]) + 2 * space.xs }
      : null;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: topInset(insets.top) }]}>
      <TopBar title={t(vm.isEdit ? 'edit.titleEdit' : 'edit.titleNew')} onCancel={onClose} save={headerSave} />

      {/* Scrolls the focused input clear of the keyboard plus the sticky footer riding on top of it. */}
      <KeyboardAwareScrollView {...NO_SCROLL_BARS}
        ref={scrollRef}
        onScroll={onScroll}
        onLayout={onScrollLayout}
        style={styles.fill}
        contentContainerStyle={styles.content}
        bottomOffset={bottomOffset}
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
            onSubmitEditing={onFocusNote}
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

        {quickParse ? (
          <View ref={quickParseRef} onLayout={onQuickParseLayout}>
            <QuickParseChip
              summary={quickParse.summary}
              a11yLabel={quickParse.a11yLabel}
              segments={quickParse.segments}
              useLabel={t('edit.quickParse.use')}
              dismissLabel={t('edit.quickParse.dismiss')}
              onUse={onQuickParseUse}
              onDismiss={onQuickParseDismiss}
            />
          </View>
        ) : null}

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
              <InlineDateTimePicker value={pickerValue} minimumDate={new Date(vm.now)} onPick={vm.pickDateTime} />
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
            onToggle={onToggleRepeat}
            onChange={vm.setRepeat}
          />
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          <SnoozePicker
            value={vm.snoozeMinutes}
            expanded={expanded === 'snooze'}
            onToggle={onToggleSnooze}
            onChange={vm.setSnoozeMinutes}
          />
        </Card>

        {hint ? <Hint message={hint.message} action={hint.action} /> : null}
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
            {showDone ? (
              <PrimaryButton label={t('actions.done')} disabled={false} onPress={onClose} />
            ) : headerSave ? null : (
              <PrimaryButton label={vm.saveLabel} disabled={!vm.canSave} onPress={onSave} />
            )}
          </View>
        </KeyboardStickyView>
      )}
    </View>
  );
};
