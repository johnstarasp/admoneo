import Animated from 'react-native-reanimated';

import { BottomSheetContainer } from '@/components/BottomSheetContainer';
import { useT } from '@/i18n';
import { NO_SCROLL_BARS } from '@/theme';

import { CategoryOption, type CategoryChoice } from './CategoryOption';
import { styles } from './CategoryPicker.styles';

type CategoryPickerProps = {
  visible: boolean;
  choices: CategoryChoice[];
  onSelect: (id: string | null) => void;
  onClose: () => void;
};

const keyOf = (c: CategoryChoice) => c.id ?? 'none';

/** The category list: a bottom sheet (as tall as its rows, up to 75% of the screen) of radio rows plus "No category", with Cancel. */
export const CategoryPicker = ({ visible, choices, onSelect, onClose }: CategoryPickerProps) => {
  const t = useT();
  return (
    <BottomSheetContainer visible={visible} testID="category-picker" title={t('notes.chooseCategory')} actionLabel={t('actions.cancel')} onClose={onClose}>
      {(list) => (
        <Animated.FlatList {...NO_SCROLL_BARS} {...list}
          testID="category-picker-list"
          data={choices}
          keyExtractor={keyOf}
          accessibilityRole="radiogroup"
          style={styles.list}
          renderItem={({ item }) => <CategoryOption choice={item} onPress={() => onSelect(item.id)} />}
        />
      )}
    </BottomSheetContainer>
  );
};
