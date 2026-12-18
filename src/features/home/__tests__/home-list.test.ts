import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { flattenHome } from '../home-list';

const NOW = new Date(2026, 11, 3, 12).getTime();
const item = (id: string, fireAt: number) => ({
  reminder: makeReminder({ id }),
  occurrence: makeOccurrence({ id: `${id}@${fireAt}`, reminderId: id, scheduledAt: fireAt, fireAt }),
});

describe('flattenHome', () => {
  it('lists Next up first, under its own header, when given (while selecting)', () => {
    const next = item('n', NOW + 1000);
    const later = item('a', NOW + 2000);
    const out = flattenHome([{ key: 'today', items: [later] }], NOW, next);
    expect(out.map((i) => (i.type === 'header' ? `h:${i.key}` : i.item.reminder.id))).toEqual(['h:nextUp', 'n', 'h:today', 'a']);
    expect(out[0]).toMatchObject({ type: 'header', ids: [next.occurrence.id] });
    expect(out[2]).toMatchObject({ type: 'header', ids: [later.occurrence.id] });
  });

  it('has no Next up header without it', () => {
    const out = flattenHome([{ key: 'today', items: [item('a', NOW + 2000)] }], NOW);
    expect(out[0]).toMatchObject({ type: 'header', key: 'today' });
  });
});
