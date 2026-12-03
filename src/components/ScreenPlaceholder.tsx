import { Screen } from './Screen';
import { Text } from './Text';
import { useT } from '@/i18n';

/** Temporary screen body used by routes until their feature task lands. */
export function ScreenPlaceholder({ titleKey }: { titleKey: string }) {
  const t = useT();
  return (
    <Screen>
      <Text variant="title">{t(titleKey)}</Text>
    </Screen>
  );
}
