import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';

import { SELECT_ICON_SIZE } from './constants';
import { styles } from './SelectButton.styles';

type SelectButtonProps = { onPress: () => void };

/** The header's Select button: a checkmark in a circle, named Select for screen readers. */
export const SelectButton = ({ onPress }: SelectButtonProps) => {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('selection.select')} style={styles.button}>
      <Icon name="select" size={SELECT_ICON_SIZE} color="tint" />
    </Pressable>
  );
};
