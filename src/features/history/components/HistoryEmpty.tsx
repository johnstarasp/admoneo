import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { HistoryFilter } from '@/domain/history';
import { useT } from '@/i18n';
import { space } from '@/theme';

/** Empty state per filter, or a "no matches" state while searching. */
export const HistoryEmpty = memo(function HistoryEmpty({
  filter,
  isSearching,
}: {
  filter: HistoryFilter;
  isSearching: boolean;
}) {
  const t = useT();
  const title = isSearching
    ? t('history.emptySearch')
    : filter === 'done'
      ? t('history.emptyDone')
      : filter === 'missed'
        ? t('history.emptyMissed')
        : t('history.emptyAll');
  const body = isSearching ? t('history.emptySearchBody') : filter === 'all' ? t('history.emptyAllBody') : null;
  return (
    <View style={styles.container}>
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      {body ? (
        <Text color="textMuted" style={styles.center}>
          {body}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { alignItems: 'center', paddingTop: space.xxl * 2, paddingHorizontal: space.xl, gap: space.sm },
  center: { textAlign: 'center' },
});
