/**
 * The real ReminderService driving the composite scheduler (native AlarmKit mocked): what reaches
 * AlarmKit when the user settles, edits or snoozes an occurrence that has an alarm.
 */
import * as AlarmKit from '@modules/alarm-kit';
import type { NativeAlarm } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';

import { createNodeDb } from '@test/support/node-db';

import { migrate } from '@/data/db/migrations';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import type { PlannedAlert } from '@/domain/alert-plan';
import { occurrenceId } from '@/domain/ids';
import { initI18n } from '@/i18n';

import { drainAlarmActions } from '../alarm-actions';
import type { AlertScheduler } from '../alert-scheduler';
import { createCompositeScheduler } from '../composite-scheduler';
import { type ReminderDraft, ReminderService } from '../reminder-service';

let mockSeq = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));
jest.mock('@modules/alarm-kit', () => ({
  toAlarmAction: jest.requireActual<typeof import('@modules/alarm-kit')>('@modules/alarm-kit').toAlarmAction,
  isSupported: jest.fn(() => true),
  getAuthorization: jest.fn(() => 'authorized'),
  sync: jest.fn(() => Promise.resolve()),
  stop: jest.fn(() => Promise.resolve()),
  drainActions: jest.fn(() => Promise.resolve([])),
  pendingWidgetDone: jest.fn(() => []),
}));

const K = jest.mocked(AlarmKit);
const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = new Date(2026, 11, 3, 8, 0).getTime();

class FakeNotifications implements AlertScheduler {
  plans: PlannedAlert[][] = [];
  isAlarmSupported = () => false;
  presentedOccurrenceIds = async () => [];
  async apply(plan: PlannedAlert[]): Promise<void> {
    this.plans.push(plan);
  }
}

let now: number;
let service: ReminderService;
let occurrences: OccurrenceRepository;

const lastSync = (): NativeAlarm[] => K.sync.mock.calls[K.sync.mock.calls.length - 1]?.[0] ?? [];
const stopped = (): string[] => K.stop.mock.calls.flatMap(([ids]) => ids);

function draft(partial: Partial<ReminderDraft> = {}): ReminderDraft {
  return {
    title: 'Pills',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: T0 + HOUR },
    snoozeMinutes: 10,
    ...partial,
  };
}

async function createOk(d: ReminderDraft) {
  const res = await service.create(d);
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

beforeAll(() => initI18n('en'));

beforeEach(async () => {
  jest.clearAllMocks();
  (Storage as unknown as { clear(): void }).clear();
  const db = createNodeDb();
  await migrate(db);
  occurrences = new OccurrenceRepository(db);
  now = T0;
  service = new ReminderService({
    db,
    reminders: new ReminderRepository(db),
    occurrences,
    scheduler: createCompositeScheduler(new FakeNotifications()),
    clock: () => now,
  });
});

describe('alarms through the service', () => {
  it('Done on an occurrence with a scheduled alarm stops it and the next sync excludes it', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    expect(lastSync().map((a) => a.occurrenceId)).toEqual([id]);
    await service.markDone(id);
    expect(stopped()).toContain(id);
    expect(lastSync()).toEqual([]);
  });

  it('Done while the alarm is ringing (overdue) stops it', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR + 30_000;
    await service.markDone(id);
    expect(stopped()).toEqual([id]);
  });

  it('Skip and Delete stop the alarm of the settled occurrence; Stop repeating keeps only the next alarm', async () => {
    const daily = { type: 'repeat' as const, rule: { kind: 'daily' as const, time: { hour: 9, minute: 0 } }, startsAt: T0 };
    const a = await createOk(draft({ schedule: daily }));
    const aId = occurrenceId(a.id, T0 + HOUR);
    await service.skip(aId);
    expect(stopped()).toContain(aId);

    const b = await createOk(draft({ schedule: daily, title: 'B' }));
    const bPending = (await occurrences.listPending()).filter((o) => o.reminderId === b.id).map((o) => o.id);
    K.stop.mockClear();
    await service.deleteReminder(b.id);
    expect(stopped()).toEqual(expect.arrayContaining(bPending));
    expect(lastSync().some((x) => x.reminderId === b.id)).toBe(false);

    const c = await createOk(draft({ schedule: daily, title: 'C' }));
    const cPending = (await occurrences.listPending()).filter((o) => o.reminderId === c.id).map((o) => o.id);
    K.stop.mockClear();
    expect(cPending).toHaveLength(1);
    expect(lastSync().filter((x) => x.reminderId === c.id).length).toBeGreaterThan(1);
    await service.stopRepeating(c.id);
    // Stop repeating keeps the next one: its alarm stays, every later (lookahead) alarm goes.
    expect(stopped()).not.toContain(cPending[0]);
    expect(lastSync().filter((x) => x.reminderId === c.id).map((x) => x.occurrenceId)).toEqual(cPending);
  });

  it('editing the time replaces the alarm: one alarm for the reminder, at the new time; the old one stopped', async () => {
    const r = await createOk(draft());
    const oldId = occurrenceId(r.id, T0 + HOUR);
    await service.update(r.id, draft({ schedule: { type: 'once', dueAt: T0 + 2 * HOUR } }));
    const mine = lastSync().filter((a) => a.reminderId === r.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ occurrenceId: occurrenceId(r.id, T0 + 2 * HOUR), fireAt: T0 + 2 * HOUR });
    expect(stopped()).toContain(oldId);
  });

  it('an in-app snooze re-syncs the alarm at the new time and never stops it', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR + MIN;
    await service.snooze(id);
    expect(stopped()).not.toContain(id);
    expect(lastSync()).toEqual([expect.objectContaining({ occurrenceId: id, fireAt: now + 10 * MIN })]);
  });

  it('editing the time while a rowless lookahead alarm rings stops it', async () => {
    const daily = { type: 'repeat' as const, rule: { kind: 'daily' as const, time: { hour: 9, minute: 0 } }, startsAt: T0 };
    const r = await createOk(draft({ schedule: daily }));
    const tomorrow9 = new Date(2026, 11, 4, 9, 0).getTime();
    const ringing = occurrenceId(r.id, tomorrow9);
    expect(lastSync().map((a) => a.occurrenceId)).toContain(ringing); // planned as lookahead, no row
    expect(await occurrences.get(ringing)).toBeNull();
    now = tomorrow9 + 20_000; // it is ringing; nothing has reconciled yet
    await service.update(r.id, draft({ schedule: { ...daily, rule: { kind: 'daily', time: { hour: 10, minute: 0 } } } }));
    expect(stopped()).toContain(ringing);
  });

  it('a native snooze applied and then interrupted (crash before it was cleared) counts once', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const tapped = T0 + HOUR + MIN;
    now = tapped + MIN;
    K.drainActions.mockResolvedValueOnce([{ key: 'n1', occurrenceId: id, action: 'snooze', at: tapped }]);
    const realSnooze = service.snooze.bind(service);
    const spy = jest.spyOn(service, 'snooze').mockImplementationOnce(async (occ, o) => {
      await realSnooze(occ, o);
      throw new Error('killed after commit');
    });
    await drainAlarmActions(service);
    spy.mockRestore();
    await drainAlarmActions(service);
    await drainAlarmActions(service);
    expect(await occurrences.get(id)).toMatchObject({ snoozeCount: 1, fireAt: tapped + 10 * MIN });
  });

  it('a native snooze whose write failed is retried and counts once', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const tapped = T0 + HOUR + MIN;
    now = tapped + MIN;
    K.drainActions.mockResolvedValueOnce([{ key: 'n2', occurrenceId: id, action: 'snooze', at: tapped }]);
    const spy = jest.spyOn(service, 'snooze').mockRejectedValueOnce(new Error('db'));
    await drainAlarmActions(service);
    spy.mockRestore();
    expect(await drainAlarmActions(service)).toBe(1);
    expect(await drainAlarmActions(service)).toBe(0);
    expect(await occurrences.get(id)).toMatchObject({ snoozeCount: 1 });
  });

  it('a native Done (Android) marks the occurrence done exactly once and silences it', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    now = T0 + HOUR + MIN;
    const done = { key: `${id}:done:${now}`, occurrenceId: id, action: 'done' as const, at: now };
    K.drainActions.mockResolvedValueOnce([done]).mockResolvedValueOnce([done]);
    expect(await drainAlarmActions(service)).toBe(1);
    expect(await occurrences.get(id)).toMatchObject({ status: 'done', completedAt: now });
    expect(stopped()).toContain(id);
    expect(lastSync().some((a) => a.occurrenceId === id)).toBe(false);
    // Delivered again (live event + drain on start): a duplicate, nothing changes.
    now += MIN;
    expect(await drainAlarmActions(service)).toBe(0);
    expect(await occurrences.get(id)).toMatchObject({ status: 'done', completedAt: T0 + HOUR + MIN });
  });

  it('a native Done on a repeating reminder settles that occurrence and keeps the next one ringing', async () => {
    const daily = { type: 'repeat' as const, rule: { kind: 'daily' as const, time: { hour: 9, minute: 0 } }, startsAt: T0 };
    const r = await createOk(draft({ schedule: daily }));
    const today9 = new Date(2026, 11, 3, 9, 0).getTime();
    const tomorrow9 = new Date(2026, 11, 4, 9, 0).getTime();
    const id = occurrenceId(r.id, today9);
    const next = occurrenceId(r.id, tomorrow9);
    now = today9 + MIN;
    K.stop.mockClear();
    K.sync.mockClear();
    K.drainActions.mockResolvedValueOnce([{ key: `${id}:done:${now}`, occurrenceId: id, action: 'done', at: now }]);
    expect(await drainAlarmActions(service)).toBe(1);
    expect(await occurrences.get(id)).toMatchObject({ status: 'done', completedAt: now });
    expect(stopped()).toContain(id);
    expect(stopped()).not.toContain(next);
    expect(lastSync().some((a) => a.occurrenceId === id)).toBe(false);
    expect(lastSync()).toEqual(expect.arrayContaining([expect.objectContaining({ occurrenceId: next, fireAt: tomorrow9 })]));
  });

  it('a native snooze drained late counts once and re-rings from when it was tapped, not from the drain', async () => {
    const r = await createOk(draft());
    const id = occurrenceId(r.id, T0 + HOUR);
    const tapped = T0 + HOUR + MIN;
    K.drainActions.mockResolvedValueOnce([{ key: 'n1', occurrenceId: id, action: 'snooze', at: tapped }]);
    now = tapped + 5 * MIN; // app opened 5 minutes later, re-ring still ahead
    expect(await drainAlarmActions(service)).toBe(1);
    const row = await occurrences.get(id);
    expect(row).toMatchObject({ snoozeCount: 1, fireAt: tapped + 10 * MIN });
    expect(lastSync()).toEqual([expect.objectContaining({ occurrenceId: id, fireAt: tapped + 10 * MIN })]);
    expect(stopped()).not.toContain(id);
  });
});
