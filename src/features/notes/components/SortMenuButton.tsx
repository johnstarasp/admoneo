import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { useT } from '@/i18n';

import { SORT_ICON_SIZE } from '../constants';
import { styles } from './SortMenuButton.styles';

type SortMenuButtonProps = { onPress: () => void };

/** The Notes header's sort button; the sort sheet is the caller's. */
export const SortMenuButton = ({ onPress }: SortMenuButtonProps) => {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('notes.sort')} style={styles.button}>
      <Icon name="sort" size={SORT_ICON_SIZE} color="tint" />
    </Pressable>
  );
};
