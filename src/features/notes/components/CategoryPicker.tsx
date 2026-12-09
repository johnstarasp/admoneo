import { FlatList, Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useTheme, NO_SCROLL_BARS } from '@/theme';

import { CategoryOption, type CategoryChoice } from './CategoryOption';
import { styles } from './CategoryPicker.styles';

type CategoryPickerProps = {
  visible: boolean;
  choices: CategoryChoice[];
  onSelect: (id: string | null) => void;
  onClose: () => void;
};

const keyOf = (c: CategoryChoice) => c.id ?? 'none';

/** The category list: a sheet (iOS page sheet, Android full screen) of radio rows plus "No category", with Cancel. */
export const CategoryPicker = ({ visible, choices, onSelect, onClose }: CategoryPickerProps) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      onRequestClose={onClose}>
      <View testID="category-picker" style={[styles.fill, { backgroundColor: colors.background, paddingTop: Platform.OS === 'ios' ? 0 : insets.top }]}>
        <View style={styles.header}>
          <Text variant="headline" accessibilityRole="header" style={styles.title}>
            {t('notes.chooseCategory')}
          </Text>
          <Pressable onPress={onClose} accessibilityLabel={t('actions.cancel')} style={styles.cancel}>
            <Text variant="body" color="tint">
              {t('actions.cancel')}
            </Text>
          </Pressable>
        </View>
        <FlatList {...NO_SCROLL_BARS}
          data={choices}
          keyExtractor={keyOf}
          accessibilityRole="radiogroup"
          contentContainerStyle={{ paddingBottom: insets.bottom }}
          renderItem={({ item }) => <CategoryOption choice={item} onPress={() => onSelect(item.id)} />}
        />
      </View>
    </Modal>
  );
};
