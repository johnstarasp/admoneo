import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { styles } from '../ReminderDetailScreen.styles';
import { ActionButton } from './ActionButton';

/** The reminder no longer exists (deleted elsewhere, or a stale link). */
export const DetailNotFound = ({ onBack }: { onBack: () => void }) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.fill, { backgroundColor: colors.background }, styles.notFound, { paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.notFoundBody}>
        <Text variant="title" accessibilityRole="header">
          {t('edit.notFoundTitle')}
        </Text>
        <Text variant="body" color="textMuted">
          {t('edit.notFoundBody')}
        </Text>
      </View>
      <ActionButton label={t('a11y.back')} onPress={onBack} tone="primary" />
    </View>
  );
};
