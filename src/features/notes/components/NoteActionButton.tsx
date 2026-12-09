import type { IconName } from '@/components/icons';
import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import type { ColorRole } from '@/theme';

import { EDITOR_ACTION_ICON_SIZE, EDITOR_ACTION_LABEL_MIN_SCALE } from '../constants';
import { styles } from './NoteActionButton.styles';

type NoteActionButtonProps = {
  icon: IconName;
  label: string;
  /** What assistive tech hears, when the visible label is a short form of it. */
  a11yLabel?: string;
  color?: ColorRole;
  onPress: () => void;
};

/** One button of the editor's bottom action row: an icon over its label (one line, shrinking to fit). */
export const NoteActionButton = ({ icon, label, a11yLabel, color = 'tint', onPress }: NoteActionButtonProps) => (
  <Pressable onPress={onPress} accessibilityLabel={a11yLabel ?? label} style={styles.button}>
    <Icon name={icon} size={EDITOR_ACTION_ICON_SIZE} color={color} />
    <Text
      variant="caption"
      color={color}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={EDITOR_ACTION_LABEL_MIN_SCALE}
      style={styles.label}>
      {label}
    </Text>
  </Pressable>
);
