import { View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';

import type { IconSpec } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { CategoryColor } from '@/domain/notes';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { categoryColor } from '@/theme/category-colors';
import { useTextScale } from '@/theme/useTextScale';

import { DRAG_DELAY_MS, DRAG_ICON_SIZE, NOTE_TITLE_LINES, NOTE_TITLE_LINES_LARGE, ROW_ICON_SIZE } from '../constants';
import { styles } from './NoteRow.styles';

type NoteRowProps = {
  testID: string;
  title: string;
  /** One line of context under the title; empty for none. */
  preview: string;
  /** The category's colour and icon, or null for a note without a category. */
  color: CategoryColor | null;
  icon: IconSpec | null;
  /** Done / total of a checklist's items, or null (a text note, or no items yet). */
  progress: { done: number; total: number } | null;
  /** The note has an upcoming reminder: a small alarm mark. */
  hasUpcomingReminder: boolean;
  a11yLabel: string;
  /** More actions, and Move up / down while dragging is on. */
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
  onPress: () => void;
  onLongPress: () => void;
  /** Starts a drag from the handle; no handle when dragging is off. */
  onDragStart?: () => void;
};

/** One note card: category colour bar, icon and title, a preview line, and a drag handle in My order. */
export const NoteRow = ({
  testID,
  title,
  preview,
  color,
  icon,
  progress,
  hasUpcomingReminder,
  a11yLabel,
  accessibilityActions,
  onAccessibilityAction,
  onPress,
  onLongPress,
  onDragStart,
}: NoteRowProps) => {
  const t = useT();
  const { colors, scheme, shadows } = useTheme();
  const { isLarge } = useTextScale();
  const tint = color ? categoryColor(color, scheme) : undefined;
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.card }, shadows.card]}>
      <View testID="note-category-bar" style={[styles.bar, { backgroundColor: tint ?? 'transparent' }]} />
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={a11yLabel}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        style={styles.main}>
        <View style={styles.titleRow}>
          {icon ? (
            <View style={styles.icon}>
              <Icon name={icon} size={ROW_ICON_SIZE} tint={tint} />
            </View>
          ) : null}
          <Text variant="headline" numberOfLines={isLarge ? NOTE_TITLE_LINES_LARGE : NOTE_TITLE_LINES} style={styles.title}>
            {title}
          </Text>
          {progress ? (
            <Text variant="callout" color="textMuted" style={styles.progress}>
              {`${progress.done}/${progress.total}`}
            </Text>
          ) : null}
          {hasUpcomingReminder ? (
            <View style={styles.icon}>
              <Icon name="alarm" size={ROW_ICON_SIZE} color="textMuted" />
            </View>
          ) : null}
        </View>
        {preview ? (
          <Text variant="callout" color="textMuted" numberOfLines={1}>
            {preview}
          </Text>
        ) : null}
      </Pressable>
      {onDragStart ? (
        <Pressable onLongPress={onDragStart} delayLongPress={DRAG_DELAY_MS} accessibilityLabel={t('notes.reorder')} style={styles.handle}>
          <Icon name="drag" size={DRAG_ICON_SIZE} color="textMuted" />
        </Pressable>
      ) : null}
    </View>
  );
};
