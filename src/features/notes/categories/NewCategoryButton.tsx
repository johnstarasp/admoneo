import { memo } from 'react';

import { Icon } from '@/components/Icon';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';

import { styles } from './NewCategoryButton.styles';
import { LIST_ICON_SIZE } from './constants';

type NewCategoryButtonProps = { onPress: () => void };

/** "+ New category" at the end of the list. */
export const NewCategoryButton = memo(({ onPress }: NewCategoryButtonProps) => {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('categories.newCategory')} style={styles.button}>
      <Icon name="plus" size={LIST_ICON_SIZE} color="tint" />
      <Text variant="headline" color="tint">
        {t('categories.newCategory')}
      </Text>
    </Pressable>
  );
});
NewCategoryButton.displayName = 'NewCategoryButton';
