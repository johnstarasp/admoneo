import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import {
  fromOccurrenceDoc,
  fromReminderDoc,
  compareOccurrenceVersions,
  remoteWins,
  SYNC_DOC_VERSION,
  toOccurrenceDoc,
  toReminderDoc,
} from '@/domain/sync-docs';
import type { Schedule } from '@/domain/types';

const time = { hour: 9, minute: 30 };
const schedules: Schedule[] = [
  { type: 'once', dueAt: 5 },
  { type: 'repeat', startsAt: 1, rule: { kind: 'daily', time } },
  { type: 'repeat', startsAt: 1, rule: { kind: 'weekdays', time } },
  { type: 'repeat', startsAt: 1, rule: { kind: 'weekly', days: [0, 3, 6], time } },
  { type: 'repeat', startsAt: 1, rule: { kind: 'monthly', dayOfMonth: 31, time } },
  { type: 'repeat', startsAt: 1, rule: { kind: 'everyNDays', interval: 30, time } },
];

describe('reminder docs', () => {
  it.each(schedules)('round-trips %j', (schedule) => {
    const r = makeReminder({ schedule, note: 'n', deletedAt: 9 });
    expect(fromReminderDoc(r.id, toReminderDoc(r))).toEqual(r);
  });

  it('carries the note link both ways', () => {
    const r = makeReminder({ noteId: 'n1' });
    expect(toReminderDoc(r).noteId).toBe('n1');
    expect(fromReminderDoc(r.id, toReminderDoc(r))?.noteId).toBe('n1');
    expect(fromReminderDoc(r.id, toReminderDoc({ ...r, noteId: null }))?.noteId).toBeNull();
  });

  it('reads a doc without the field (an older app) as "link unknown" (undefined), not as an unlink', () => {
    const { noteId: _n, ...old } = toReminderDoc(makeReminder({ noteId: 'n1' }));
    expect(fromReminderDoc('r1', old)?.noteId).toBeUndefined();
  });

  it.each([['a number', 5], ['an empty string', ''], ['too long', 'x'.repeat(65)]])('rejects a note link that is %s', (_l, noteId) => {
    expect(fromReminderDoc('r1', { ...toReminderDoc(makeReminder()), noteId })).toBeNull();
  });

  const doc = toReminderDoc(makeReminder());
  const weekly = (days: unknown[]) => ({
    type: 'repeat',
    startsAt: 0,
    rule: { kind: 'weekly', days, time: { hour: 9, minute: 0 } },
  });
  const rule = (r: object) => ({ type: 'repeat', startsAt: 0, rule: r });
  const { title: _title, ...noTitle } = doc;

  it.each([
    ['unknown alertMode', { ...doc, alertMode: 'loud' }],
    ['missing title', noTitle],
    ['future version', { ...doc, v: SYNC_DOC_VERSION + 1 }],
    ['empty weekly days', { ...doc, schedule: weekly([]) }],
    ['weekday out of range', { ...doc, schedule: weekly([7]) }],
    ['blank title', { ...doc, title: '  ' }],
    ['version 0', { ...doc, v: 0 }],
    ['title too long', { ...doc, title: 'x'.repeat(201) }],
    ['note too long', { ...doc, note: 'x'.repeat(1001) }],
    ['bad monthly day', { ...doc, schedule: rule({ kind: 'monthly', dayOfMonth: 32, time }) }],
    ['bad interval', { ...doc, schedule: rule({ kind: 'everyNDays', interval: 1, time }) }],
    ['bad hour', { ...doc, schedule: rule({ kind: 'daily', time: { hour: 24, minute: 0 } }) }],
    ['non-finite time', { ...doc, updatedAt: Infinity }],
    ['bad snooze', { ...doc, snoozeMinutes: 7 }],
    ['not an object', 'x'],
  ])('rejects %s', (_name, bad) => {
    expect(fromReminderDoc('r1', bad)).toBeNull();
  });

  it('accepts the editor limits', () => {
    const r = makeReminder({ title: 'x'.repeat(200), note: 'y'.repeat(1000) });
    expect(fromReminderDoc(r.id, toReminderDoc(r))).toEqual(r);
  });
});

describe('occurrence docs', () => {
  it('round-trips', () => {
    const o = makeOccurrence({ status: 'done', completedAt: 7, deletedAt: 8, plannedTz: null });
    expect(fromOccurrenceDoc(o.id, toOccurrenceDoc(o))).toEqual(o);
  });

  it('rejects bad status, future version and missing fields', () => {
    const d = toOccurrenceDoc(makeOccurrence());
    expect(fromOccurrenceDoc('o1', { ...d, status: 'weird' })).toBeNull();
    expect(fromOccurrenceDoc('o1', { ...d, v: 2 })).toBeNull();
    expect(fromOccurrenceDoc('o1', { ...d, fireAt: undefined })).toBeNull();
  });
});

describe('remoteWins', () => {
  it('is last-write-wins with ties keeping local', () => {
    expect(remoteWins(null, 1)).toBe(true);
    expect(remoteWins(5, 5)).toBe(false);
    expect(remoteWins(5, 6)).toBe(true);
    expect(remoteWins(6, 5)).toBe(false);
  });
});

describe('compareOccurrenceVersions', () => {
  const o = (status: 'pending' | 'missed' | 'done' | 'skipped', snoozeCount: number, updatedAt: number) =>
    makeOccurrence({ status, snoozeCount, updatedAt, completedAt: status === 'done' ? updatedAt : null });
  const sign = (n: number) => Math.sign(n);

  it.each([
    ['done beats a later pending', o('done', 0, 1), o('pending', 0, 9), 1],
    ['done beats a later snoozed pending', o('done', 0, 1), o('pending', 3, 9), 1],
    ['done beats a later missed', o('done', 0, 1), o('missed', 0, 9), 1],
    ['skipped beats a later missed', o('skipped', 0, 1), o('missed', 0, 9), 1],
    ['missed beats a later pending', o('missed', 0, 1), o('pending', 0, 9), 1],
    ['a snoozed pending beats a later pristine pending', o('pending', 1, 1), o('pending', 0, 9), 1],
    ['more snoozes win', o('pending', 2, 1), o('pending', 1, 9), 1],
    ['same rank and snoozes: later wins', o('pending', 0, 9), o('pending', 0, 1), 1],
    ['done vs skipped: later wins', o('skipped', 0, 9), o('done', 0, 1), 1],
    ['identical versions tie', o('done', 0, 5), o('done', 0, 5), 0],
  ])('%s', (_name, a, b, expected) => {
    expect(sign(compareOccurrenceVersions(a, b))).toBe(expected);
    expect(sign(compareOccurrenceVersions(b, a))).toBe(-expected || 0);
  });
});
