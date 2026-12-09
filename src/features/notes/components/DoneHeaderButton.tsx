import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { styles } from './DoneHeaderButton.styles';

/** The header's Done while the keyboard is up: closes the keyboard. */
export const DoneHeaderButton = ({ onPress }: { onPress: () => void }) => {
  const t = useT();
  return (
    <Pressable onPress={onPress} accessibilityLabel={t('actions.done')} style={styles.button}>
      <Text variant="headline" color="tint" maxFontSizeMultiplier={TEXT_SCALE_CAPS.title}>
        {t('actions.done')}
      </Text>
    </Pressable>
  );
};
