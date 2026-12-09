import type { IconName } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { ColorRole } from '@/theme';

import { EDITOR_ACTION_ICON_SIZE } from '../constants';
import { styles } from './NoteActionButton.styles';

type NoteActionButtonProps = { icon: IconName; label: string; color?: ColorRole; onPress: () => void };

/** One button of the editor's bottom action row: an icon over its label. */
export const NoteActionButton = ({ icon, label, color = 'tint', onPress }: NoteActionButtonProps) => (
  <Pressable onPress={onPress} accessibilityLabel={label} style={styles.button}>
    <Icon name={icon} size={EDITOR_ACTION_ICON_SIZE} color={color} />
    <Text variant="caption" color={color} style={styles.label}>
      {label}
    </Text>
  </Pressable>
);
