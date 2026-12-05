import { makeOccurrence } from '@test/support/fixtures';

import { nextPendingBySlot } from '../next-occurrence';

describe('nextPendingBySlot', () => {
  it('picks the earliest slot even when its snooze alerts after a later slot', () => {
    const snoozed = makeOccurrence({ id: 'a', scheduledAt: 100, fireAt: 500 });
    const later = makeOccurrence({ id: 'b', scheduledAt: 200, fireAt: 200 });
    expect(nextPendingBySlot([later, snoozed])?.id).toBe('a');
  });

  it('ignores done, skipped and deleted rows', () => {
    const done = makeOccurrence({ id: 'a', scheduledAt: 1, status: 'done' });
    const gone = makeOccurrence({ id: 'b', scheduledAt: 2, deletedAt: 5 });
    const live = makeOccurrence({ id: 'c', scheduledAt: 3 });
    expect(nextPendingBySlot([done, gone, live])?.id).toBe('c');
    expect(nextPendingBySlot([done, gone])).toBeNull();
  });
});
