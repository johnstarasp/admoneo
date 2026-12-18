import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';

import { styles } from './HeaderTextButton.styles';

type HeaderTextButtonProps = { label: string; onPress: () => void; bold?: boolean };

/** A text button for a native header (Select, Cancel, Select all). */
export const HeaderTextButton = ({ label, onPress, bold = false }: HeaderTextButtonProps) => (
  <Pressable onPress={onPress} accessibilityLabel={label} style={styles.button}>
    <Text variant={bold ? 'headline' : 'body'} color="tint" numberOfLines={1}>
      {label}
    </Text>
  </Pressable>
);
