import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { PrimaryButton } from '@/features/edit/components/PrimaryButton';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';

import { styles } from '../NoteScreen.styles';

/** The note to edit no longer exists (deleted elsewhere). */
export const NoteNotFound = ({ onBack }: { onBack: () => void }) => {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fill, styles.notFound, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.notFoundBody}>
        <Text variant="title" accessibilityRole="header">
          {t('notes.notFoundTitle')}
        </Text>
        <Text variant="body" color="textMuted">
          {t('notes.notFoundBody')}
        </Text>
      </View>
      <PrimaryButton label={t('a11y.back')} disabled={false} onPress={onBack} />
    </View>
  );
};
