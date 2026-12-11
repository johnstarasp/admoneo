import Storage from 'expo-sqlite/kv-store';
import { getFixedT } from 'i18next';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { analytics } from '@/services/analytics';
import { fakeBridge } from '@test/support/fake-widget-bridge';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { getCountdownState, resetCountdownStateCache } from '../countdown-store';
import { LockScreenCountdown } from '../lock-screen-countdown';

const NOW = new Date(2026, 11, 10, 12).getTime();
const MIN = 60_000;
const item = (id: string, at: number, o: Parameters<typeof makeOccurrence>[0] = {}, title = `Title ${id}`): HomeItem => ({
  reminder: makeReminder({ id, title, schedule: { type: 'once', dueAt: at } }),
  occurrence: makeOccurrence({ id: `${id}@${at}`, reminderId: id, scheduledAt: at, fireAt: at, ...o }),
});

describe('LockScreenCountdown', () => {
  let now = NOW;
  let auto = true;
  let fake = fakeBridge();
  const make = () =>
    new LockScreenCountdown({
      bridge: fake.bridge,
      clock: () => now,
      autoEnabled: () => auto,
      locale: () => ({ t: getFixedT('en'), lang: 'en', uses24h: true }),
    });

  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    Storage.clear();
    resetCountdownStateCache();
    jest.clearAllMocks();
    now = NOW;
    auto = true;
    fake = fakeBridge();
  });

  it('starts by itself as the app is left, with the title, time, link and stale date', async () => {
    await make().evaluate('leave', [item('a', NOW + 30 * MIN, {}, 'Call mom')]);
    expect(fake.running.size).toBe(1);
    const [[id, activity]] = [...fake.running];
    expect(activity.props).toMatchObject({ title: 'Call mom', fireAt: NOW + 30 * MIN, startedAt: NOW, at: 'at 12:30' });
    expect(activity.url).toBe('reminderapp://reminder/a');
    expect(activity.staleDate.getTime()).toBe(NOW + 30 * MIN);
    expect(getCountdownState().current).toMatchObject({ activityId: id, origin: 'auto', reminderId: 'a' });
    expect(analytics.event).toHaveBeenCalledWith('live_activity_started', { origin: 'auto' });
  });

  it('never sends the title or ids to analytics', async () => {
    await make().evaluate('leave', [item('secret-id', NOW + 30 * MIN, {}, 'Secret title')]);
    expect(JSON.stringify((analytics.event as jest.Mock).mock.calls)).not.toMatch(/secret/i);
  });

  it('ends it at once when the reminder is done', async () => {
    const countdown = make();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    await countdown.evaluate('change', [item('a', NOW + 30 * MIN, { status: 'done' })]);
    expect(fake.running.size).toBe(0);
    expect(getCountdownState().current).toBeNull();
  });

  it('restarts a snoozed one for its new time', async () => {
    const countdown = make();
    now = NOW + 29 * MIN;
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    now = NOW + 31 * MIN;
    await countdown.evaluate('change', [item('a', NOW + 30 * MIN, { fireAt: NOW + 41 * MIN, snoozeCount: 1 })]);
    expect([...fake.running.values()].map((a) => a.props.fireAt)).toEqual([NOW + 41 * MIN]);
  });

  it('does not bring back a countdown the user swiped away, but does for the next reminder', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN)];
    await countdown.evaluate('leave', items);
    fake.dismiss(getCountdownState().current!.activityId);
    await countdown.evaluate('resume', items);
    await countdown.evaluate('leave', items);
    expect(fake.running.size).toBe(0);
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN, { status: 'done' }), item('b', NOW + 40 * MIN)]);
    expect([...fake.running.values()].map((a) => a.props.title)).toEqual(['Title b']);
  });

  it('keeps one at a time: a manual start replaces the running one', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN), item('b', NOW + 3 * 60 * MIN)];
    await countdown.evaluate('leave', items);
    expect(await countdown.startFor('b', items)).toBe(true);
    expect([...fake.running.values()].map((a) => a.props.title)).toEqual(['Title b']);
    expect(getCountdownState().current?.origin).toBe('manual');
    // Leaving again does not swap the chosen one for the sooner automatic one.
    await countdown.evaluate('leave', items);
    expect([...fake.running.values()].map((a) => a.props.title)).toEqual(['Title b']);
  });

  it('ends strays it does not know (one at a time)', async () => {
    fake.bridge.startCountdown({} as never, 'x', new Date());
    await make().evaluate('resume', []);
    expect(fake.running.size).toBe(0);
  });

  it('cannot start for a reminder with nothing ahead', async () => {
    expect(await make().startFor('a', [item('a', NOW - MIN)])).toBe(false);
    expect(fake.bridge.startCountdown).not.toHaveBeenCalled();
  });

  it('reports false and keeps no state when iOS refuses the start', async () => {
    fake.refuse(true);
    expect(await make().startFor('a', [item('a', NOW + MIN)])).toBe(false);
    expect(getCountdownState().current).toBeNull();
  });

  it('does not bring back a countdown stopped in the app: not on leaving, coming back, a change or a restart', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN)];
    await countdown.evaluate('leave', items);
    await countdown.stop();
    expect(fake.running.size).toBe(0);
    for (const trigger of ['leave', 'resume', 'change', 'leave'] as const) await countdown.evaluate(trigger, items);
    expect(fake.running.size).toBe(0);
    // A relaunch reads the dismissal back from storage.
    resetCountdownStateCache();
    await make().evaluate('leave', items);
    expect(fake.running.size).toBe(0);
  });

  it('stops a manual one for good too, yet starts it again when asked by hand', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN)];
    await countdown.startFor('a', items);
    await countdown.stop();
    await countdown.evaluate('leave', items);
    expect(fake.running.size).toBe(0);
    expect(await countdown.startFor('a', items)).toBe(true);
    expect(getCountdownState().dismissed).toEqual([]);
    await countdown.stop();
    await countdown.evaluate('leave', items);
    expect(fake.running.size).toBe(0);
  });

  it('starts by itself again for a stopped reminder once it is snoozed, or for its next occurrence', async () => {
    const countdown = make();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    await countdown.stop();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN, { fireAt: NOW + 40 * MIN, snoozeCount: 1 })]);
    expect([...fake.running.values()].map((a) => a.props.fireAt)).toEqual([NOW + 40 * MIN]);
  });

  it('forgets stopped moments once they are past', async () => {
    const countdown = make();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    await countdown.stop();
    expect(getCountdownState().dismissed).toHaveLength(1);
    now = NOW + 31 * MIN;
    await countdown.evaluate('resume', []);
    expect(getCountdownState().dismissed).toEqual([]);
  });

  it('ends a countdown at 0:00 when the app runs then', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN)];
    await countdown.evaluate('leave', items);
    expect(countdown.endsAt()).toBe(NOW + 30 * MIN);
    now = NOW + 30 * MIN;
    await countdown.evaluate('change', items);
    expect(fake.running.size).toBe(0);
    expect(countdown.endsAt()).toBeNull();
  });

  it('retitles a renamed reminder in place', async () => {
    const countdown = make();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    await countdown.evaluate('change', [item('a', NOW + 30 * MIN, {}, 'Renamed')]);
    expect([...fake.running.values()].map((a) => a.props.title)).toEqual(['Renamed']);
    expect(getCountdownState().current?.title).toBe('Renamed');
  });

  it('ends an automatic one when the setting is switched off', async () => {
    const countdown = make();
    const items = [item('a', NOW + 30 * MIN)];
    await countdown.evaluate('leave', items);
    auto = false;
    await countdown.evaluate('change', items);
    expect(fake.running.size).toBe(0);
  });

  it('does nothing where Live Activities are not supported', async () => {
    fake.bridge.countdowns = false;
    const countdown = make();
    await countdown.evaluate('leave', [item('a', NOW + 30 * MIN)]);
    expect(await countdown.startFor('a', [item('a', NOW + 30 * MIN)])).toBe(false);
    expect(fake.bridge.startCountdown).not.toHaveBeenCalled();
  });
});
