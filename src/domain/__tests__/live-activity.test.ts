import { occurrenceId } from '../ids';
import type { HomeItem } from '../home';
import {
  autoCountdownTarget,
  countdownKey,
  countdownOver,
  decideCountdown,
  manualCountdownTarget,
  pruneDismissed,
  withDismissed,
  withoutDismissed,
  type CountdownInput,
  type RunningCountdown,
} from '../live-activity';
import type { Occurrence, Reminder } from '../types';

// Tests run in Europe/Athens (jest.config.js).
const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;

const item = (id: string, at: number, o: Partial<Occurrence> = {}, r: Partial<Reminder> = {}): HomeItem => ({
  reminder: {
    id,
    title: `Title ${id}`,
    note: null,
    alertMode: 'notification',
    schedule: { type: 'once', dueAt: at },
    snoozeMinutes: 10,
    status: 'active',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    noteId: null,
    ...r,
  },
  occurrence: {
    id: occurrenceId(id, at),
    reminderId: id,
    scheduledAt: at,
    fireAt: at,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: 0,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
    ...o,
  },
});

const now = t(2026, 12, 10, 12);

const running = (i: HomeItem, origin: RunningCountdown['origin'] = 'auto'): RunningCountdown => ({
  activityId: 'act-1',
  origin,
  reminderId: i.reminder.id,
  occurrenceId: i.occurrence.id,
  title: i.reminder.title,
  fireAt: i.occurrence.fireAt,
});

const decide = (patch: Partial<CountdownInput>) =>
  decideCountdown({ current: null, items: [], now, autoEnabled: true, trigger: 'leave', dismissed: [], ...patch });

describe('autoCountdownTarget', () => {
  it('picks Next up when it is due within the hour', () => {
    const soon = item('soon', now + 45 * MIN);
    expect(autoCountdownTarget([soon, item('later', now + 50 * MIN)], now, [])).toEqual({
      reminderId: 'soon',
      occurrenceId: soon.occurrence.id,
      title: 'Title soon',
      fireAt: now + 45 * MIN,
    });
  });

  it('includes exactly 60 minutes and excludes anything later', () => {
    expect(autoCountdownTarget([item('a', now + 60 * MIN)], now, [])?.reminderId).toBe('a');
    expect(autoCountdownTarget([item('a', now + 61 * MIN)], now, [])).toBeNull();
  });

  it('never picks a past-due reminder', () => {
    expect(autoCountdownTarget([item('late', now - MIN)], now, [])).toBeNull();
  });

  it('is null on an empty day', () => {
    expect(autoCountdownTarget([], now, [])).toBeNull();
  });

  it('skips the moment the user swiped away, but not the same reminder snoozed to a new time', () => {
    const a = item('a', now + 30 * MIN);
    const key = countdownKey({ occurrenceId: a.occurrence.id, fireAt: a.occurrence.fireAt });
    expect(autoCountdownTarget([a], now, [key])).toBeNull();
    const snoozed = item('a', now + 30 * MIN, { fireAt: now + 40 * MIN, snoozeCount: 1 });
    expect(autoCountdownTarget([snoozed], now, [key])?.fireAt).toBe(now + 40 * MIN);
  });

  it('counts down to a repeat’s pending occurrence', () => {
    const r = item('d', now + 20 * MIN, {}, {
      schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 12, minute: 20 } }, startsAt: t(2026, 12, 1) },
    });
    expect(autoCountdownTarget([r], now, [])?.reminderId).toBe('d');
  });

  it('crosses the spring DST jump by real elapsed time', () => {
    // 28 Mar 2027, 02:50 local; 03:00 does not exist, so 04:20 local is 30 real minutes later.
    const at = t(2027, 3, 28, 2, 50);
    const target = t(2027, 3, 28, 4, 20);
    expect(target - at).toBe(30 * MIN);
    expect(autoCountdownTarget([item('x', target)], at, [])?.reminderId).toBe('x');
  });
});

describe('manualCountdownTarget', () => {
  it('is the reminder’s next pending occurrence still ahead', () => {
    const a = item('a', now + 3 * 60 * MIN);
    expect(manualCountdownTarget([a, item('b', now + MIN)], 'a', now)?.occurrenceId).toBe(a.occurrence.id);
  });

  it('is null when that reminder is past due, done or deleted', () => {
    expect(manualCountdownTarget([item('a', now - MIN)], 'a', now)).toBeNull();
    expect(manualCountdownTarget([item('a', now + MIN, { status: 'done' })], 'a', now)).toBeNull();
    expect(manualCountdownTarget([item('a', now + MIN, {}, { deletedAt: 1 })], 'a', now)).toBeNull();
  });
});

describe('decideCountdown', () => {
  const keep = { end: false, retitle: null, start: null };

  it('starts automatically only when the app is leaving and the setting is on', () => {
    const a = item('a', now + 30 * MIN);
    expect(decide({ items: [a] }).start?.reminderId).toBe('a');
    expect(decide({ items: [a], trigger: 'change' })).toEqual(keep);
    expect(decide({ items: [a], trigger: 'resume' })).toEqual(keep);
    expect(decide({ items: [a], autoEnabled: false })).toEqual(keep);
  });

  it('does nothing on an empty day', () => {
    expect(decide({ items: [] })).toEqual(keep);
  });

  it('keeps a running countdown that is still valid', () => {
    const a = item('a', now + 30 * MIN);
    expect(decide({ items: [a], current: running(a) })).toEqual(keep);
  });

  it('ends when the occurrence is done, skipped or deleted', () => {
    const a = item('a', now + 30 * MIN);
    const current = running(a);
    expect(decide({ current, items: [item('a', now + 30 * MIN, { status: 'done' })], trigger: 'change' }).end).toBe(true);
    expect(decide({ current, items: [item('a', now + 30 * MIN, { status: 'skipped' })], trigger: 'change' }).end).toBe(true);
    expect(decide({ current, items: [], trigger: 'change' })).toEqual({ end: true, retitle: null, start: null });
  });

  it('ends a reminder that was stopped or deleted', () => {
    const a = item('a', now + 30 * MIN);
    expect(decide({ current: running(a), items: [item('a', now + 30 * MIN, {}, { deletedAt: 1 })], trigger: 'change' }).end).toBe(true);
    expect(decide({ current: running(a), items: [item('a', now + 30 * MIN, {}, { status: 'stopped' })], trigger: 'change' }).end).toBe(true);
  });

  it('restarts a snoozed one for its new time when the automatic rule applies', () => {
    const a = item('a', now - MIN);
    const snoozed = item('a', now - MIN, { fireAt: now + 9 * MIN, snoozeCount: 1 });
    const decision = decide({ current: running(a, 'manual'), items: [snoozed], trigger: 'change' });
    expect(decision.end).toBe(true);
    expect(decision.start?.fireAt).toBe(now + 9 * MIN);
  });

  it('does not restart a snoozed one when the setting is off', () => {
    const a = item('a', now - MIN);
    const snoozed = item('a', now - MIN, { fireAt: now + 9 * MIN, snoozeCount: 1 });
    expect(decide({ current: running(a, 'manual'), items: [snoozed], autoEnabled: false, trigger: 'change' })).toEqual({
      end: true,
      retitle: null,
      start: null,
    });
  });

  it('ends at 0:00, never leaving a finished countdown showing', () => {
    const a = item('a', now);
    expect(decide({ current: running(a, 'manual'), items: [a], now: now - 1, trigger: 'change' }).end).toBe(false);
    expect(decide({ current: running(a, 'manual'), items: [a], now, trigger: 'change' }).end).toBe(true);
    expect(decide({ current: running(a, 'auto'), items: [a], now: now + 4 * MIN, trigger: 'resume' }).end).toBe(true);
  });

  it('does not start again by itself for a moment the user stopped, but does for the next one', () => {
    const a = item('a', now + 30 * MIN);
    const key = countdownKey({ occurrenceId: a.occurrence.id, fireAt: a.occurrence.fireAt });
    expect(decide({ items: [a], dismissed: [key] })).toEqual(keep);
    const next = item('a', now + 50 * MIN);
    expect(decide({ items: [next], dismissed: [key] }).start?.fireAt).toBe(now + 50 * MIN);
  });

  it('ends an automatic one when the setting goes off, but keeps a manual one', () => {
    const a = item('a', now + 30 * MIN);
    expect(decide({ current: running(a, 'auto'), items: [a], autoEnabled: false, trigger: 'change' }).end).toBe(true);
    expect(decide({ current: running(a, 'manual'), items: [a], autoEnabled: false, trigger: 'change' }).end).toBe(false);
  });

  it('replaces an automatic one when a sooner reminder becomes Next up', () => {
    const later = item('later', now + 50 * MIN);
    const sooner = item('sooner', now + 10 * MIN);
    const decision = decide({ current: running(later, 'auto'), items: [later, sooner] });
    expect(decision.end).toBe(true);
    expect(decision.start?.reminderId).toBe('sooner');
  });

  it('never replaces a manual one automatically', () => {
    const later = item('later', now + 3 * 60 * MIN);
    const sooner = item('sooner', now + 10 * MIN);
    expect(decide({ current: running(later, 'manual'), items: [later, sooner] })).toEqual(keep);
  });

  it('starts the next automatic one when the running one ended as the app leaves', () => {
    const done = item('a', now - 10 * MIN, { status: 'done' });
    const next = item('b', now + 20 * MIN);
    const decision = decide({ current: running(item('a', now - 10 * MIN)), items: [done, next] });
    expect(decision).toEqual({ end: true, retitle: null, start: expect.objectContaining({ reminderId: 'b' }) });
  });

  it('retitles a renamed reminder in place', () => {
    const a = item('a', now + 30 * MIN);
    const renamed = item('a', now + 30 * MIN, {}, { title: 'New title' });
    expect(decide({ current: running(a), items: [renamed], trigger: 'change' })).toEqual({ ...keep, retitle: 'New title' });
  });
});

describe('dismissed countdowns', () => {
  const key = (id: string, at: number) => countdownKey({ occurrenceId: occurrenceId(id, at), fireAt: at });

  it('remembers several moments, each once, and forgets one started again by hand', () => {
    const a = key('a', now + 10 * MIN);
    const b = key('b', now + 20 * MIN);
    const both = withDismissed(withDismissed(withDismissed([], a, now), b, now), a, now);
    expect([...both].sort()).toEqual([a, b].sort());
    expect(withoutDismissed(both, a, now)).toEqual([b]);
  });

  it('drops moments that are past, malformed or beyond the cap', () => {
    const past = key('a', now - MIN);
    const ahead = key('b', now + MIN);
    expect(pruneDismissed([past, 'garbage', ahead, ahead], now)).toEqual([ahead]);
    const many = Array.from({ length: 30 }, (_, i) => key(`r${i}`, now + (i + 1) * MIN));
    const kept = pruneDismissed(many, now);
    expect(kept).toHaveLength(20);
    expect(kept.at(-1)).toBe(many.at(-1));
  });

  it('counts a countdown over from its 0:00 on', () => {
    expect(countdownOver({ fireAt: now }, now - 1)).toBe(false);
    expect(countdownOver({ fireAt: now }, now)).toBe(true);
  });
});
