import type { HistoryFilter as Filter } from '@/domain/history';

export const FILTERS: readonly { value: Filter; labelKey: 'history.filterAll' | 'history.filterDone' | 'history.filterMissed' }[] = [
  { value: 'all', labelKey: 'history.filterAll' },
  { value: 'done', labelKey: 'history.filterDone' },
  { value: 'missed', labelKey: 'history.filterMissed' },
];
