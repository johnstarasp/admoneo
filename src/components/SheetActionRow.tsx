import { SHEET_ACTION_ICON_SIZE } from './constants';
import { Icon } from './Icon';
import type { IconName } from './icons';
import { Pressable } from './Pressable';
import { styles } from './SheetActionRow.styles';
import { Text } from './Text';

type SheetActionRowProps = {
  testID: string;
  label: string;
  icon?: IconName;
  destructive?: boolean;
  checked?: boolean;
  onPress: () => void;
};

/** One action sheet row: icon, label (wraps at large text) and, for the current choice, a check. At least 44 pt tall. */
export const SheetActionRow = ({ testID, label, icon, destructive = false, checked = false, onPress }: SheetActionRowProps) => {
  const color = destructive ? 'alarm' : 'text';
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: checked }}
      style={styles.row}>
      {icon ? <Icon name={icon} size={SHEET_ACTION_ICON_SIZE} color={destructive ? 'alarm' : 'tint'} /> : null}
      <Text variant="body" color={color} style={styles.label}>
        {label}
      </Text>
      {checked ? <Icon name="check" size={SHEET_ACTION_ICON_SIZE} color="tint" /> : null}
    </Pressable>
  );
};
