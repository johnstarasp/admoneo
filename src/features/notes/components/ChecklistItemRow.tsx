import type { Ref } from 'react';
import {
  Text,
  TextInput,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import type { GestureType } from 'react-native-gesture-handler';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { MAX_ITEM_TEXT } from '@/domain/notes-constants';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { CHECKBOX_ICON_SIZE, STRIKE_THICKNESS } from '../constants';
import type { TextInputHandle } from './checklist-item-handlers';
import { styles } from './ChecklistItemRow.styles';
import { DragHandle } from './DragHandle';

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
  /** The hold on the handle that lifts the item (useHandleDragHold); no handle for a done item. */
  dragHold?: GestureType;
  /** Just ticked: a line sweeps across the text (strikeStyle) instead of the plain strike-through. */
  sweeping?: boolean;
  strikeStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  /** The row's gentle fade as it lands in the done group. */
  rowStyle?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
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
  dragHold,
  sweeping = false,
  strikeStyle,
  rowStyle,
}: ChecklistItemRowProps) => {
  const t = useT();
  const { colors, typography } = useTheme();
  return (
    <Animated.View testID={testID} style={[styles.row, rowStyle]}>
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
      <View style={styles.field}>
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
          style={[
            typography.body,
            styles.input,
            { color: done ? colors.textMuted : colors.text },
            done && !sweeping && styles.done,
          ]}
        />
        {sweeping ? (
          <View testID="checklist-strike-sweep" pointerEvents="none" style={styles.strike}>
            <View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={TEXT_SCALE_CAPS.body}
                accessible={false}
                importantForAccessibility="no"
                style={[typography.body, styles.strikeText]}>
                {text}
              </Text>
              <Animated.View
                style={[
                  styles.strikeLine,
                  { height: STRIKE_THICKNESS, marginTop: -STRIKE_THICKNESS / 2, backgroundColor: colors.textMuted },
                  strikeStyle,
                ]}
              />
            </View>
          </View>
        ) : null}
      </View>
      {dragHold ? <DragHandle hold={dragHold} /> : null}
    </Animated.View>
  );
};
