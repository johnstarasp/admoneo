import { act, renderHook, waitFor } from '@testing-library/react-native';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { getSettings, updateSettings } from '@/data/settings';
import type { Note } from '@/domain/notes';
import { nextTimes } from '@/domain/recurrence';
import type { Reminder, Result } from '@/domain/types';
import { initI18n } from '@/i18n';
import type { ReminderDraft } from '@/services/reminder-service';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeNote, makeReminder } from '@test/support/fixtures';

import { useEditReminderViewModel } from '../use-edit-reminder-view-model';

const NOW = new Date(2026, 11, 3, 12, 0).getTime(); // Thu 3 Dec 2026, 12:00 local
const MIN = 60_000;
type VM = ReturnType<typeof useEditReminderViewModel>;

const mockService = {
  create: jest.fn<Promise<Result<Reminder, 'emptyTitle'>>, [ReminderDraft]>(),
  update: jest.fn<Promise<Result<Reminder, 'emptyTitle' | 'notFound'>>, [string, ReminderDraft]>(),
  get: jest.fn<Promise<Reminder | null>, [string]>(),
};
const mockNotes = { getNote: jest.fn<Promise<Note | null>, [string]>() };
const mockScheduler = { isAlarmSupported: jest.fn(() => true), apply: jest.fn() };

jest.mock('@/services/app-services', () => ({
  useServices: () => ({ service: mockService, notes: mockNotes, scheduler: mockScheduler }),
}));
jest.mock('@/services/notification-permissions', () => ({
  getNotificationPermission: jest.fn(() => Promise.resolve('undetermined')),
  ensureNotificationPermission: jest.fn(() => Promise.resolve('granted')),
}));
jest.mock('@/services/alarm-permissions', () => ({
  isAlarmKitSupported: jest.fn(() => true),
  getAlarmAvailability: jest.fn(() => 'notDetermined'),
  ensureAlarmPermission: jest.fn(() => Promise.resolve('authorized')),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));

const permissions = jest.requireMock<{
  getNotificationPermission: jest.Mock;
  ensureNotificationPermission: jest.Mock;
}>('@/services/notification-permissions');

const alarms = jest.requireMock<{
  isAlarmKitSupported: jest.Mock;
  getAlarmAvailability: jest.Mock;
  ensureAlarmPermission: jest.Mock;
}>('@/services/alarm-permissions');

async function renderVm(reminderId?: string, noteId?: string) {
  const hook = await renderHook(() => useEditReminderViewModel(reminderId, noteId));
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  return hook;
}

describe('useEditReminderViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    Storage.clear();
    updateSettings({});
    mockScheduler.isAlarmSupported.mockReturnValue(true);
    alarms.isAlarmKitSupported.mockReturnValue(true);
    alarms.getAlarmAvailability.mockReturnValue('notDetermined');
    alarms.ensureAlarmPermission.mockResolvedValue('authorized');
    mockService.create.mockImplementation(async (d) => ({ ok: true, value: makeReminder({ ...d, title: d.title }) }));
    mockService.update.mockImplementation(async (id, d) => ({ ok: true, value: makeReminder({ ...d, id }) }));
  });

  afterEach(() => jest.useRealTimers());

  it('turns line breaks in a typed or pasted title into spaces', async () => {
    const { result } = await renderVm();
    await act(async () => result.current.setTitle('Call\nmum\r\nnow'));
    expect(result.current.title).toBe('Call mum now');
  });

  describe('isDirty (asks before discarding)', () => {
    it('a new reminder is clean at first', async () => {
      const { result } = await renderVm();
      expect(result.current.isDirty).toBe(false);
    });

    it.each([
      ['typing a title', (vm: VM) => vm.setTitle('Call mum')],
      ['typing a note', (vm: VM) => vm.setNote('the number is on the fridge')],
      ['choosing a quick time', (vm: VM) => vm.selectQuickTime('in1h')],
      ['picking a date', (vm: VM) => vm.pickDateTime(NOW + 90 * MIN)],
      ['changing the mode', (vm: VM) => vm.setAlertMode('notification')],
      ['choosing a repeat', (vm: VM) => vm.setRepeat({ kind: 'daily' })],
      ['changing the snooze', (vm: VM) => vm.setSnoozeMinutes(30)],
    ])('a new reminder becomes dirty after %s', async (_label, change) => {
      updateSettings({ defaultAlertMode: 'alarm', lastAlertMode: null, defaultSnoozeMinutes: 10 });
      const { result } = await renderVm();
      await act(async () => change(result.current));
      expect(result.current.isDirty).toBe(true);
    });

    it('clearing what was typed makes a new reminder clean again', async () => {
      const { result } = await renderVm();
      await act(async () => result.current.setTitle('C'));
      await act(async () => result.current.setTitle(''));
      expect(result.current.isDirty).toBe(false);
    });

    it('editing: clean right after load, dirty after any change', async () => {
      mockService.get.mockResolvedValue(
        makeReminder({
          id: 'r5',
          title: 'Pills',
          note: 'blue box',
          alertMode: 'both',
          snoozeMinutes: 15,
          schedule: { type: 'once', dueAt: NOW + 60 * MIN },
        }),
      );
      const { result } = await renderVm('r5');
      expect(result.current.isDirty).toBe(false);
      await act(async () => result.current.setNote('blue box, top shelf'));
      expect(result.current.isDirty).toBe(true);
      await act(async () => result.current.setNote('blue box'));
      expect(result.current.isDirty).toBe(false);
      await act(async () => result.current.setAlertMode('alarm'));
      expect(result.current.isDirty).toBe(true);
    });

    it('a saved sheet is clean, so closing it never asks', async () => {
      const { result } = await renderVm();
      await act(async () => {
        result.current.setTitle('Call mum');
        result.current.selectQuickTime('in1h');
      });
      expect(result.current.isDirty).toBe(true);
      await act(async () => {
        await result.current.save();
      });
      expect(result.current.isDirty).toBe(false);
    });
  });

  it('cannot save with a whitespace title or without a time', async () => {
    const { result } = await renderVm();
    expect(result.current.canSave).toBe(false);

    await act(async () => result.current.setTitle('   '));
    await act(async () => result.current.selectQuickTime('in30'));
    expect(result.current.canSave).toBe(false);
    expect(result.current.blockReason).toBe('noTitle');

    await act(async () => result.current.setTitle('Call mum'));
    expect(result.current.canSave).toBe(true);

    const fresh = await renderVm();
    await act(async () => fresh.result.current.setTitle('Call mum'));
    expect(fresh.result.current.when).toBeNull();
    expect(fresh.result.current.canSave).toBe(false);
    expect(fresh.result.current.blockReason).toBe('noTime');
  });

  it('selecting "in1h" sets when to now + 60 min and labels the button', async () => {
    const { result } = await renderVm();
    await act(async () => result.current.selectQuickTime('in1h'));
    expect(result.current.when).toBe(NOW + 60 * MIN);
    expect(result.current.timeOptions.find((o) => o.key === 'in1h')?.selected).toBe(true);
    expect(result.current.saveLabel).toBe('Add · 13:00 today');
  });

  it.each([
    ['in30', 10, 47],
    ['in1h', 11, 17],
  ] as const)('a daily repeat started "%s" at 10:17:42 first occurs today at the previewed time', async (key, h, m) => {
    jest.setSystemTime(new Date(2026, 11, 3, 10, 17, 42).getTime());
    const { result } = await renderVm();
    const slot = new Date(2026, 11, 3, h, m).getTime();
    await act(async () => {
      result.current.setTitle('Stretch');
      result.current.selectQuickTime(key);
      result.current.setRepeat({ kind: 'daily' });
    });
    const label = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    expect(result.current.saveLabel).toBe(`Add · ${label}, every day`);
    await act(async () => {
      await result.current.save();
    });
    const schedule = mockService.create.mock.calls[0]?.[0].schedule;
    expect(schedule).toEqual({ type: 'repeat', rule: { kind: 'daily', time: { hour: h, minute: m } }, startsAt: slot });
    expect(nextTimes(schedule!, Date.now(), 1)).toEqual([slot]);
  });

  it('offers only notifications when alarms are unsupported', async () => {
    alarms.isAlarmKitSupported.mockReturnValue(false);
    alarms.getAlarmAvailability.mockReturnValue('unsupported');
    updateSettings({ defaultAlertMode: 'alarm' });
    const { result } = await renderVm();
    expect(result.current.alertModeOptions).toEqual(['notification']);
    expect(result.current.alertMode).toBe('notification');
  });

  it('offers all modes and starts from the last choice, else the default', async () => {
    updateSettings({ defaultAlertMode: 'both', lastAlertMode: null });
    const a = await renderVm();
    expect(a.result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
    expect(a.result.current.alertMode).toBe('both');

    updateSettings({ lastAlertMode: 'notification' });
    const b = await renderVm();
    expect(b.result.current.alertMode).toBe('notification');
  });

  it('offers Alarm/Both when AlarmKit exists even though permission was never asked', async () => {
    mockScheduler.isAlarmSupported.mockReturnValue(false); // the composite value is not what the UI offers
    alarms.getAlarmAvailability.mockReturnValue('notDetermined');
    const { result } = await renderVm();
    expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
    expect(result.current.alarmsOff).toBe(false);
  });

  it.each(['alarm', 'both'] as const)('saving with %s asks for alarm permission once, before saving', async (mode) => {
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Wake up');
      result.current.selectQuickTime('in1h');
      result.current.setAlertMode(mode);
    });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(outcome).toBe('saved');
    expect(alarms.ensureAlarmPermission).toHaveBeenCalledTimes(1);
    expect(alarms.ensureAlarmPermission.mock.invocationCallOrder[0]).toBeLessThan(
      mockService.create.mock.invocationCallOrder[0] ?? 0,
    );
    expect(result.current.alarmsOff).toBe(false);
  });

  it('on Android offers Alarm/Both when supported and asks the alarm permission on save, like iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      const { result } = await renderVm();
      expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
      await act(async () => {
        result.current.setTitle('Wake up');
        result.current.selectQuickTime('in1h');
        result.current.setAlertMode('alarm');
      });
      await act(async () => {
        await result.current.save();
      });
      expect(alarms.ensureAlarmPermission).toHaveBeenCalledTimes(1);
      expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ alertMode: 'alarm' }));
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('does not ask for alarm permission when saving a notification', async () => {
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Call mum');
      result.current.selectQuickTime('in1h');
      result.current.setAlertMode('notification');
    });
    await act(async () => {
      await result.current.save();
    });
    expect(alarms.ensureAlarmPermission).not.toHaveBeenCalled();
    expect(mockService.create).toHaveBeenCalledTimes(1);
  });

  it('alarm permission denied on save: still saves with the chosen mode and shows the alarms-off hint', async () => {
    alarms.ensureAlarmPermission.mockResolvedValueOnce('denied');
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Wake up');
      result.current.selectQuickTime('in1h');
      result.current.setAlertMode('alarm');
    });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(outcome).toBe('savedAlarmsOff');
    expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ alertMode: 'alarm' }));
    expect(getSettings().lastAlertMode).toBe('alarm');
    expect(result.current.alarmsOff).toBe(true);
  });

  it('notifications denied too: the notifications-off outcome wins', async () => {
    alarms.ensureAlarmPermission.mockResolvedValueOnce('denied');
    permissions.ensureNotificationPermission.mockResolvedValueOnce('denied');
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Wake up');
      result.current.selectQuickTime('in1h');
      result.current.setAlertMode('both');
    });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(outcome).toBe('savedNotificationsOff');
  });

  it('alarms already denied: starts on notification, hints when Alarm is picked, saves without re-prompting', async () => {
    alarms.getAlarmAvailability.mockReturnValue('denied');
    alarms.ensureAlarmPermission.mockResolvedValue('denied');
    updateSettings({ defaultAlertMode: 'alarm', lastAlertMode: 'both' });
    const { result } = await renderVm();
    expect(result.current.alertModeOptions).toEqual(['alarm', 'notification', 'both']);
    expect(result.current.alertMode).toBe('notification');
    expect(result.current.alarmsOff).toBe(false);

    await act(async () => {
      result.current.setTitle('Wake up');
      result.current.selectQuickTime('in1h');
      result.current.setAlertMode('alarm');
    });
    expect(result.current.alarmsOff).toBe(true);
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(outcome).toBe('saved'); // the hint was already on screen
    expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ alertMode: 'alarm' }));
  });

  it('edit mode keeps the reminder\'s alarm mode when alarms are denied and shows the hint', async () => {
    alarms.getAlarmAvailability.mockReturnValue('denied');
    mockService.get.mockResolvedValue(
      makeReminder({ id: 'r1', alertMode: 'both', schedule: { type: 'once', dueAt: NOW + 60 * MIN } }),
    );
    const { result } = await renderVm('r1');
    expect(result.current.alertMode).toBe('both');
    expect(result.current.alarmsOff).toBe(true);
  });

  it('saves a daily repeat whose time is taken from when, and remembers the alert mode', async () => {
    updateSettings({ defaultSnoozeMinutes: 15 });
    const { result } = await renderVm();
    const at = new Date(2026, 11, 3, 18, 30).getTime();
    await act(async () => {
      result.current.setTitle('  Water plants ');
      result.current.pickDateTime(at);
      result.current.setRepeat({ kind: 'daily' });
      result.current.setAlertMode('both');
    });

    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });

    expect(outcome).toBe('saved');
    expect(mockService.create).toHaveBeenCalledWith({
      title: '  Water plants ',
      note: null,
      alertMode: 'both',
      snoozeMinutes: 15,
      schedule: { type: 'repeat', rule: { kind: 'daily', time: { hour: 18, minute: 30 } }, startsAt: at },
    });
    expect(getSettings().lastAlertMode).toBe('both');
  });

  it('saves a one-time reminder with its note', async () => {
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Pick up package');
      result.current.setNote('Post office');
      result.current.selectQuickTime('in30');
    });
    await act(async () => {
      await result.current.save();
    });
    expect(mockService.create).toHaveBeenCalledWith(
      expect.objectContaining({ note: 'Post office', schedule: { type: 'once', dueAt: NOW + 30 * MIN } }),
    );
  });

  it('weekly needs at least one day; monthly uses the day of when', async () => {
    const { result } = await renderVm();
    const at = new Date(2026, 11, 7, 9, 0).getTime(); // Mon 7 Dec
    await act(async () => {
      result.current.setTitle('Gym');
      result.current.pickDateTime(at);
      result.current.setRepeat({ kind: 'weekly', days: [] });
    });
    expect(result.current.canSave).toBe(false);
    expect(result.current.blockReason).toBe('noDays');

    await act(async () => result.current.setRepeat({ kind: 'monthly' }));
    expect(result.current.canSave).toBe(true);
    await act(async () => {
      await result.current.save();
    });
    expect(mockService.create.mock.calls[0]?.[0].schedule).toEqual({
      type: 'repeat',
      rule: { kind: 'monthly', dayOfMonth: 7, time: { hour: 9, minute: 0 } },
      startsAt: at,
    });
  });

  it('blocks a one-time reminder whose picked time has passed', async () => {
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Late');
      result.current.pickDateTime(NOW - 5 * MIN);
    });
    expect(result.current.canSave).toBe(false);
    expect(result.current.blockReason).toBe('pastTime');
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(outcome).toBe('notSaved');
    expect(mockService.create).not.toHaveBeenCalled();
  });

  it('asks for notification permission on save and still saves when denied', async () => {
    permissions.ensureNotificationPermission.mockResolvedValueOnce('denied');
    const { result } = await renderVm();
    await act(async () => {
      result.current.setTitle('Call mum');
      result.current.selectQuickTime('in1h');
    });
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.save();
    });
    expect(permissions.ensureNotificationPermission).toHaveBeenCalledTimes(1);
    expect(mockService.create).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('savedNotificationsOff');
    expect(result.current.notificationsOff).toBe(true);
  });

  it('shows the notifications-off hint up front when already denied', async () => {
    permissions.getNotificationPermission.mockResolvedValueOnce('denied');
    const { result } = await renderVm();
    await waitFor(() => expect(result.current.notificationsOff).toBe(true));
  });

  it('pre-fills from an existing reminder in edit mode and calls update', async () => {
    const dueAt = new Date(2026, 11, 4, 9, 0).getTime();
    mockService.get.mockResolvedValue(
      makeReminder({
        id: 'r9',
        title: 'Dentist',
        note: 'Bring card',
        alertMode: 'notification',
        snoozeMinutes: 5,
        schedule: { type: 'once', dueAt },
      }),
    );
    const { result } = await renderVm('r9');
    expect(mockService.get).toHaveBeenCalledWith('r9');
    expect(result.current.isEdit).toBe(true);
    expect(result.current.title).toBe('Dentist');
    expect(result.current.note).toBe('Bring card');
    expect(result.current.when).toBe(dueAt);
    expect(result.current.alertMode).toBe('notification');
    expect(result.current.snoozeMinutes).toBe(5);
    expect(result.current.repeat).toBeNull();
    expect(result.current.saveLabel).toBe('Save · 09:00 tomorrow');

    await act(async () => result.current.setTitle('Dentist at 9'));
    await act(async () => {
      await result.current.save();
    });
    expect(mockService.update).toHaveBeenCalledWith('r9', {
      title: 'Dentist at 9',
      note: 'Bring card',
      alertMode: 'notification',
      snoozeMinutes: 5,
      schedule: { type: 'once', dueAt },
    });
    expect(mockService.create).not.toHaveBeenCalled();
  });

  it('pre-fills a weekly repeat with its days and next time', async () => {
    mockService.get.mockResolvedValue(
      makeReminder({
        id: 'r2',
        schedule: { type: 'repeat', rule: { kind: 'weekly', days: [1, 3], time: { hour: 8, minute: 15 } }, startsAt: 0 },
      }),
    );
    const { result } = await renderVm('r2');
    expect(result.current.repeat).toEqual({ kind: 'weekly', days: [1, 3] });
    expect(result.current.when).not.toBeNull();
    const when = new Date(result.current.when ?? 0);
    expect([when.getHours(), when.getMinutes()]).toEqual([8, 15]);
  });

  it('lets an overdue one-time reminder be edited without changing its time', async () => {
    const dueAt = NOW - 60 * MIN;
    mockService.get.mockResolvedValue(makeReminder({ id: 'r3', schedule: { type: 'once', dueAt } }));
    const { result } = await renderVm('r3');
    expect(result.current.canSave).toBe(true);
  });

  it('reports a missing reminder as not found', async () => {
    mockService.get.mockResolvedValue(null);
    const { result } = await renderHook(() => useEditReminderViewModel('gone'));
    await waitFor(() => expect(result.current.status).toBe('notFound'));
  });

  describe('from a note', () => {
    const groceries = makeNote({
      id: 'n7',
      kind: 'checklist',
      title: 'Groceries',
      items: [
        { id: 'a', text: 'Milk', done: false },
        { id: 'b', text: 'Eggs', done: true },
        { id: 'c', text: 'Bread', done: false },
      ],
    });

    it('starts with what was said to Siri as the title, one line', async () => {
      const hook = await renderHook(() => useEditReminderViewModel(undefined, undefined, 'Buy milk\nand eggs'));
      await waitFor(() => expect(hook.result.current.status).toBe('ready'));
      expect(hook.result.current.title).toBe('Buy milk and eggs');
      expect(hook.result.current.isEdit).toBe(false);
    });

    it('fills in the time it understands in what was said to Siri', async () => {
      const hook = await renderHook(() => useEditReminderViewModel(undefined, undefined, 'Call mom tomorrow at 6'));
      await waitFor(() => expect(hook.result.current.status).toBe('ready'));
      expect(hook.result.current.title).toBe('Call mom');
      expect(hook.result.current.when).toBe(new Date(2026, 11, 4, 18, 0).getTime());
    });

    it('waits for the note, then prefills the title and note from it', async () => {
      let resolve: (n: Note) => void = () => undefined;
      mockNotes.getNote.mockReturnValue(new Promise<Note>((r) => (resolve = r)));
      const hook = await renderHook(() => useEditReminderViewModel(undefined, 'n7'));
      expect(hook.result.current.status).toBe('loading');
      await act(async () => resolve(groceries));
      await waitFor(() => expect(hook.result.current.status).toBe('ready'));
      expect(mockNotes.getNote).toHaveBeenCalledWith('n7');
      expect(hook.result.current.isEdit).toBe(false);
      expect(hook.result.current.title).toBe('Groceries');
      expect(hook.result.current.note).toBe('• Milk\n• Bread');
      expect(hook.result.current.isPrefilled).toBe(true);
    });

    it('counts the prefilled sheet as untouched: Cancel right away asks nothing and creates nothing', async () => {
      mockNotes.getNote.mockResolvedValue(groceries);
      const { result, unmount } = await renderVm(undefined, 'n7');
      expect(result.current.isDirty).toBe(false);
      await act(async () => result.current.setTitle('Groceries!'));
      expect(result.current.isDirty).toBe(true);
      await act(async () => result.current.setTitle('Groceries'));
      expect(result.current.isDirty).toBe(false);
      await unmount();
      expect(mockService.create).not.toHaveBeenCalled();
      expect(loggedEvents().filter(([n]) => n === 'note_to_reminder')).toEqual([]);
    });

    it('saves a reminder linked to the note and tracks note_to_reminder', async () => {
      mockNotes.getNote.mockResolvedValue(groceries);
      const { result } = await renderVm(undefined, 'n7');
      await act(async () => result.current.selectQuickTime('in1h'));
      await act(async () => {
        await result.current.save();
      });
      expect(mockService.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Groceries', note: '• Milk\n• Bread', noteId: 'n7' }),
      );
      expect(loggedEvents()).toEqual([
        ['quick_time_chip', { chip: 'in1h' }],
        ['reminder_created', { alert_mode: 'notification', repeat_kind: 'none', time_source: 'in1h', has_note: 1 }],
        ['note_added', { sheet: 'new' }],
        ['note_to_reminder', undefined],
      ]);
    });

    it('does not track note_to_reminder when the save fails', async () => {
      mockNotes.getNote.mockResolvedValue(groceries);
      mockService.create.mockRejectedValueOnce(new Error('db'));
      const { result } = await renderVm(undefined, 'n7');
      await act(async () => result.current.selectQuickTime('in1h'));
      await act(async () => {
        await result.current.save();
      });
      expect(loggedEvents().filter(([n]) => n === 'note_to_reminder')).toEqual([]);
    });

    it('a missing or deleted note opens a plain empty Add sheet that links to nothing', async () => {
      mockNotes.getNote.mockResolvedValue(null);
      const { result } = await renderVm(undefined, 'gone');
      expect(result.current.title).toBe('');
      expect(result.current.note).toBe('');
      expect(result.current.isDirty).toBe(false);
      expect(result.current.isPrefilled).toBe(false);
      await act(async () => result.current.setTitle('Call'));
      await act(async () => result.current.selectQuickTime('in1h'));
      await act(async () => {
        await result.current.save();
      });
      expect(mockService.create.mock.calls[0][0].noteId ?? null).toBeNull();
      expect(loggedEvents().filter(([n]) => n === 'note_to_reminder')).toEqual([]);
    });

    it('a plain Add sheet does not read any note', async () => {
      const { result } = await renderVm();
      expect(result.current.isPrefilled).toBe(false);
      expect(mockNotes.getNote).not.toHaveBeenCalled();
    });
  });

  describe('analytics', () => {
    const saveNow = async (save: () => Promise<unknown>) =>
      act(async () => {
        await save();
      });
    const named = (name: string) => loggedEvents().filter(([n]) => n === name);

    it('logs the quick chip and reminder_created with enum params only', async () => {
      const { result } = await renderVm();
      await act(async () => result.current.setTitle('Call mum about the keys'));
      await act(async () => result.current.selectQuickTime('in1h'));
      await act(async () => result.current.setRepeat({ kind: 'daily' }));
      await saveNow(result.current.save);
      expect(loggedEvents()).toEqual([
        ['quick_time_chip', { chip: 'in1h' }],
        ['reminder_created', { alert_mode: 'notification', repeat_kind: 'daily', time_source: 'in1h', has_note: 0 }],
      ]);
    });

    it('maps camelCase keys to snake_case and logs note_added for a new note', async () => {
      const { result } = await renderVm();
      await act(async () => result.current.setTitle('Gym'));
      await act(async () => result.current.setNote('Bring towel'));
      await act(async () => result.current.selectQuickTime('tomorrowMorning'));
      await act(async () => result.current.onDatePickerOpened());
      await act(async () => result.current.pickDateTime(NOW + 3 * 60 * MIN));
      await act(async () => result.current.setRepeat({ kind: 'everyNDays', interval: 3 }));
      await saveNow(result.current.save);
      expect(loggedEvents()).toEqual([
        ['quick_time_chip', { chip: 'tomorrow_morning' }],
        ['date_picker_opened', undefined],
        ['reminder_created', { alert_mode: 'notification', repeat_kind: 'every_n_days', time_source: 'custom', has_note: 1 }],
        ['note_added', { sheet: 'new' }],
      ]);
    });

    it('logs nothing on a failed save', async () => {
      mockService.create.mockRejectedValueOnce(new Error('db'));
      const { result } = await renderVm();
      await act(async () => result.current.setTitle('Gym'));
      await act(async () => result.current.selectQuickTime('in30'));
      await saveNow(result.current.save);
      expect(named('reminder_created')).toEqual([]);
    });

    it('logs reminder_updated with what changed, and note_added / note_removed', async () => {
      const dueAt = new Date(2026, 11, 4, 9, 0).getTime();
      mockService.get.mockResolvedValue(
        makeReminder({ id: 'r9', title: 'Dentist', note: null, schedule: { type: 'once', dueAt } }),
      );
      const first = await renderVm('r9');
      await act(async () => first.result.current.setNote('  Bring card '));
      await saveNow(first.result.current.save);
      expect(loggedEvents()).toEqual([
        ['reminder_updated', { schedule_changed: 0, note_changed: 1, title_changed: 0 }],
        ['note_added', { sheet: 'edit' }],
      ]);

      jest.clearAllMocks();
      mockService.update.mockImplementation(async (id, d) => ({ ok: true, value: makeReminder({ ...d, id }) }));
      mockService.get.mockResolvedValue(
        makeReminder({ id: 'r9', title: 'Dentist', note: 'Bring card', schedule: { type: 'once', dueAt } }),
      );
      const second = await renderVm('r9');
      await act(async () => second.result.current.setNote('   '));
      await act(async () => second.result.current.setTitle('Dentist!'));
      await act(async () => second.result.current.selectQuickTime('in30'));
      await saveNow(second.result.current.save);
      expect(loggedEvents()).toEqual([
        ['quick_time_chip', { chip: 'in30' }],
        ['reminder_updated', { schedule_changed: 1, note_changed: 1, title_changed: 1 }],
        ['note_removed', undefined],
      ]);
    });

    it('an untouched repeat counts as schedule unchanged', async () => {
      mockService.get.mockResolvedValue(
        makeReminder({
          id: 'r2',
          schedule: { type: 'repeat', rule: { kind: 'weekly', days: [3, 1], time: { hour: 8, minute: 15 } }, startsAt: 0 },
        }),
      );
      const { result } = await renderVm('r2');
      await saveNow(result.current.save);
      expect(loggedEvents()).toEqual([['reminder_updated', { schedule_changed: 0, note_changed: 0, title_changed: 0 }]]);
    });

    it('logs sheet_cancelled when the sheet closes without saving', async () => {
      const added = await renderVm();
      await act(async () => added.result.current.setTitle('Never mind'));
      await added.unmount();
      expect(loggedEvents()).toEqual([['sheet_cancelled', { sheet: 'new' }]]);

      jest.clearAllMocks();
      mockService.get.mockResolvedValue(makeReminder({ id: 'r9', schedule: { type: 'once', dueAt: NOW + 60 * MIN } }));
      const edited = await renderVm('r9');
      await edited.unmount();
      expect(loggedEvents()).toEqual([['sheet_cancelled', { sheet: 'edit' }]]);
    });

    it('does not log sheet_cancelled after a save or for a missing reminder', async () => {
      const { result, unmount } = await renderVm();
      await act(async () => result.current.setTitle('Gym'));
      await act(async () => result.current.selectQuickTime('in30'));
      await saveNow(result.current.save);
      await unmount();
      expect(named('sheet_cancelled')).toEqual([]);

      mockService.get.mockResolvedValue(null);
      const gone = await renderHook(() => useEditReminderViewModel('gone'));
      await waitFor(() => expect(gone.result.current.status).toBe('notFound'));
      await gone.unmount();
      expect(named('sheet_cancelled')).toEqual([]);
    });
  });
});
