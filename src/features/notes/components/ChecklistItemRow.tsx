import type { Ref } from 'react';
import { TextInput, View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { MAX_ITEM_TEXT } from '@/domain/notes-constants';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { CHECKBOX_ICON_SIZE, DRAG_DELAY_MS, DRAG_ICON_SIZE } from '../constants';
import type { TextInputHandle } from './checklist-item-handlers';
import { styles } from './ChecklistItemRow.styles';

type ChecklistItemRowProps = {
  testID?: string;
  text: string;
  done: boolean;
  /** False while a convert runs. */
  editable: boolean;
  inputRef: Ref<TextInputHandle>;
  /** The checkbox's spoken name: the item's text, or a generic name for a blank item. */
  checkboxLabel: string;
  /** Move up / Move down / Delete, as they apply. */
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
  onToggle: () => void;
  onChangeText: (text: string) => void;
  /** Return: adds an item after this one (no new line). */
  onSubmit: () => void;
  onKeyPress: (key: string) => void;
  onFocus: () => void;
  /** Starts a drag from the handle; no handle for a done item. */
  onDragStart?: () => void;
};

/** One checklist item: its box, its text (wrapping, struck through when done) and, when open, a drag handle. */
export const ChecklistItemRow = ({
  testID,
  text,
  done,
  editable,
  inputRef,
  checkboxLabel,
  accessibilityActions,
  onAccessibilityAction,
  onToggle,
  onChangeText,
  onSubmit,
  onKeyPress,
  onFocus,
  onDragStart,
}: ChecklistItemRowProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  return (
    <View testID={testID} style={styles.row}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={checkboxLabel}
        style={styles.box}>
        <Icon
          name={done ? 'checkbox-checked' : 'checkbox'}
          size={CHECKBOX_ICON_SIZE}
          color={done ? 'tint' : 'textMuted'}
        />
      </Pressable>
      <TextInput
        ref={inputRef}
        value={text}
        editable={editable}
        onChangeText={onChangeText}
        onKeyPress={(e) => onKeyPress(e.nativeEvent.key)}
        onFocus={onFocus}
        accessibilityLabel={t('notes.item')}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        maxLength={MAX_ITEM_TEXT}
        maxFontSizeMultiplier={TEXT_SCALE_CAPS.body}
        // Wraps, so a long item shows in full at large text; Return adds an item instead of a new line.
        multiline
        scrollEnabled={false}
        submitBehavior="submit"
        returnKeyType="next"
        onSubmitEditing={onSubmit}
        style={[typography.body, styles.input, { color: done ? colors.textMuted : colors.text }, done && styles.done]}
      />
      {onDragStart ? (
        <Pressable
          onLongPress={onDragStart}
          delayLongPress={DRAG_DELAY_MS}
          accessibilityLabel={t('notes.reorder')}
          style={styles.handle}>
          <Icon name="drag" size={DRAG_ICON_SIZE} color="textMuted" />
        </Pressable>
      ) : null}
    </View>
  );
};
