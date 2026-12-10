import { act, renderHook, waitFor } from '@testing-library/react-native';

import { notifyChanged } from '@/data/changes';
import type { Note } from '@/domain/notes';
import type { Occurrence, Reminder } from '@/domain/types';
import { initI18n } from '@/i18n';
import { telemetry } from '@/services/telemetry';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeNote, makeOccurrence, makeReminder } from '@test/support/fixtures';

import { useReminderDetailViewModel } from '../use-reminder-detail-view-model';

const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const DAY = 86_400_000;

const mockService = {
  get: jest.fn<Promise<Reminder | null>, [string]>(),
  loadReminderOccurrences: jest.fn<Promise<Occurrence[]>, [string]>(),
  markDone: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  skip: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  stopRepeating: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
  deleteReminder: jest.fn<Promise<void>, [string]>(() => Promise.resolve()),
};
const mockNotes = { getNote: jest.fn<Promise<Note | null>, [string]>(() => Promise.resolve(null)) };
jest.mock('@/services/app-services', () => ({
  useServices: () => ({
    service: mockService,
    notes: mockNotes,
    scheduler: {},
    countdown: { supported: false, start: jest.fn(), stop: jest.fn() },
  }),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));

const repeat = makeReminder({
  id: 'r1',
  schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 9, minute: 0 } }, startsAt: NOW - 30 * DAY },
});

function occ(day: number, partial: Partial<Occurrence> = {}): Occurrence {
  const at = NOW + day * DAY;
  return makeOccurrence({ id: `r1@${at}`, reminderId: 'r1', scheduledAt: at, fireAt: at, ...partial });
}

describe('useReminderDetailViewModel', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    mockService.get.mockResolvedValue(repeat);
    mockNotes.getNote.mockResolvedValue(null);
  });
  afterEach(() => jest.useRealTimers());

  async function renderVm(occs: Occurrence[], onGone = jest.fn()) {
    mockService.loadReminderOccurrences.mockResolvedValue(occs);
    const hook = await renderHook(() => useReminderDetailViewModel('r1', onGone));
    await waitFor(() => expect(hook.result.current.isLoaded).toBe(true));
    return { ...hook, onGone };
  }

  it('recent excludes pending, is newest first, and pending is exposed', async () => {
    const old = occ(-3, { status: 'done', completedAt: NOW - 3 * DAY });
    const mid = occ(-2, { status: 'missed' });
    const recentSkipped = occ(-1, { status: 'skipped' });
    const pend = occ(0, { status: 'pending' });
    const { result } = await renderVm([old, pend, recentSkipped, mid]);
    expect(result.current.recent.map((o) => o.id)).toEqual([recentSkipped.id, mid.id, old.id]);
    expect(result.current.pending?.id).toBe(pend.id);
    expect(result.current.reminder?.id).toBe('r1');
  });

  it('stopKeeps is the next occurrence by slot even when a snooze pushes its fireAt past the next slot', async () => {
    const snoozed = occ(0, { snoozeCount: 1, fireAt: NOW + 2 * DAY });
    const nextSlot = occ(1);
    const { result } = await renderVm([nextSlot, snoozed]);
    expect(result.current.pending?.id).toBe(nextSlot.id); // earliest alert
    expect(result.current.stopKeeps?.id).toBe(snoozed.id); // what Stop repeating keeps
  });

  it('keeps only the last 20 past occurrences', async () => {
    const many = Array.from({ length: 25 }, (_, i) => occ(-(i + 1), { status: 'missed' }));
    const { result } = await renderVm(many);
    expect(result.current.recent).toHaveLength(20);
    expect(result.current.recent[0].id).toBe(many[0].id);
  });

  it('labels the schedule', async () => {
    const { result } = await renderVm([]);
    expect(result.current.scheduleLabel).toBe('Every day · 09:00');
  });

  it('onDone marks the pending occurrence done', async () => {
    const pend = occ(0);
    const { result } = await renderVm([pend]);
    await act(async () => result.current.onDone());
    expect(mockService.markDone).toHaveBeenCalledWith(pend.id);
  });

  it('onStopRepeating calls the service', async () => {
    const { result } = await renderVm([]);
    await act(async () => result.current.onStopRepeating());
    expect(mockService.stopRepeating).toHaveBeenCalledWith('r1');
  });

  it('onDelete asks skip/delete for a repeat with a pending occurrence, else confirm', async () => {
    const { result } = await renderVm([occ(0)]);
    expect(result.current.onDelete()).toBe('askSkipOrDelete');
    mockService.get.mockResolvedValue(makeReminder({ id: 'r1' }));
    const once = await renderVm([occ(0)]);
    await waitFor(() => expect(once.result.current.reminder?.schedule.type).toBe('once'));
    expect(once.result.current.onDelete()).toBe('confirmDelete');
  });

  it('onSkip and onDeleteReminder call the service', async () => {
    const pend = occ(0);
    const { result } = await renderVm([pend]);
    await act(async () => result.current.onSkip());
    await act(async () => result.current.onDeleteReminder());
    expect(mockService.skip).toHaveBeenCalledWith(pend.id);
    expect(mockService.deleteReminder).toHaveBeenCalledWith('r1');
  });

  it('unknown id yields reminder null once loaded', async () => {
    mockService.get.mockResolvedValue(null);
    const { result } = await renderVm([]);
    expect(result.current.reminder).toBeNull();
    expect(result.current.isLoaded).toBe(true);
  });

  it('calls onGone when the reminder disappears after being shown', async () => {
    const { onGone } = await renderVm([]);
    expect(onGone).not.toHaveBeenCalled();
    mockService.get.mockResolvedValue(null);
    await act(async () => notifyChanged());
    await waitFor(() => expect(onGone).toHaveBeenCalled());
  });

  it('shows the stopped state after stopRepeating', async () => {
    const { result } = await renderVm([]);
    expect(result.current.canStop).toBe(true);
    mockService.get.mockResolvedValue({ ...repeat, status: 'stopped' });
    await act(async () => notifyChanged());
    await waitFor(() => expect(result.current.isStopped).toBe(true));
    expect(result.current.canStop).toBe(false);
  });

  it('logs done (source detail), skip, stop and delete with the repeat flag; never ids', async () => {
    const { result } = await renderVm([occ(0, { status: 'pending' })]);
    await act(async () => result.current.onDone());
    await act(async () => result.current.onSkip());
    await act(async () => result.current.onStopRepeating());
    await act(async () => result.current.onDeleteReminder());
    expect(loggedEvents()).toEqual([
      ['reminder_done', { source: 'detail' }],
      ['occurrence_skipped', undefined],
      ['repeat_stopped', undefined],
      ['reminder_deleted', { repeat: 1 }],
    ]);
  });

  it('logs reminder_deleted with repeat 0 for a one-time reminder', async () => {
    mockService.get.mockResolvedValue(makeReminder({ id: 'r1', schedule: { type: 'once', dueAt: NOW + DAY } }));
    const { result } = await renderVm([]);
    await act(async () => result.current.onDeleteReminder());
    expect(loggedEvents()).toEqual([['reminder_deleted', { repeat: 0 }]]);
  });

  describe('fromNote', () => {
    it('is null for a reminder not made from a note, without reading any note', async () => {
      const { result } = await renderVm([]);
      expect(result.current.fromNote).toBeNull();
      expect(mockNotes.getNote).not.toHaveBeenCalled();
    });

    it('names the linked note (its display title), also when the note is archived', async () => {
      mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
      mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: '', body: '\n  Buy milk\nEggs', archived: true }));
      const { result } = await renderVm([]);
      expect(mockNotes.getNote).toHaveBeenCalledWith('n1');
      expect(result.current.fromNote).toEqual({ id: 'n1', title: 'Buy milk' });
    });

    it('a failed note read still shows the reminder, without a From note row, and is reported', async () => {
      const capture = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
      mockNotes.getNote.mockRejectedValue(new Error('db'));
      const { result } = await renderVm([]);
      expect(result.current.reminder?.id).toBe('r1');
      expect(result.current.fromNote).toBeNull();
      expect(capture).toHaveBeenCalledWith(expect.any(Error), { op: 'detail.fromNote' });
      capture.mockRestore();
    });

    it('updates live and becomes null once the note is removed', async () => {
      mockService.get.mockResolvedValue({ ...repeat, noteId: 'n1' });
      mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Groceries' }));
      const { result } = await renderVm([]);
      expect(result.current.fromNote).toEqual({ id: 'n1', title: 'Groceries' });
      mockNotes.getNote.mockResolvedValue(makeNote({ id: 'n1', title: 'Shopping' }));
      await act(async () => notifyChanged());
      await waitFor(() => expect(result.current.fromNote).toEqual({ id: 'n1', title: 'Shopping' }));
      mockNotes.getNote.mockResolvedValue(null);
      await act(async () => notifyChanged());
      await waitFor(() => expect(result.current.fromNote).toBeNull());
      expect(result.current.reminder?.id).toBe('r1');
    });
  });
});
