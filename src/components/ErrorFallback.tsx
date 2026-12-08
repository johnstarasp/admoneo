import { useT } from '@/i18n';

import { Pressable } from './Pressable';
import { Screen } from './Screen';
import { Text } from './Text';

export const ErrorFallback = ({ onRetry }: { onRetry: () => void }) => {
  const t = useT();
  return (
    <Screen>
      <Text variant="title">{t('errors.generic.title')}</Text>
      <Pressable onPress={onRetry}>
        <Text>{t('errors.generic.retry')}</Text>
      </Pressable>
    </Screen>
  );
};
