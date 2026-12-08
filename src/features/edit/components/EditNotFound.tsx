import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { topInset } from '../edit-navigation';
import { styles } from '../EditReminderScreen.styles';
import { PrimaryButton } from './PrimaryButton';

/** The reminder to edit no longer exists. */
export const EditNotFound = ({ onClose }: { onClose: () => void }) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.fill,
        styles.notFound,
        { backgroundColor: colors.background, paddingTop: topInset(insets.top), paddingBottom: insets.bottom + space.lg },
      ]}>
      <View style={styles.notFoundBody}>
        <Text variant="title" accessibilityRole="header">
          {t('edit.notFoundTitle')}
        </Text>
        <Text variant="body" color="textMuted">
          {t('edit.notFoundBody')}
        </Text>
      </View>
      <PrimaryButton label={t('a11y.close')} disabled={false} onPress={onClose} />
    </View>
  );
};
