import { addReminderFromText, type SiriAddDeps } from '../siri-add-reminder';

// Monday 14 Dec 2026, 10:00 local.
const NOW = new Date(2026, 11, 14, 10, 0).getTime();

const deps = (over: Partial<SiriAddDeps> = {}): SiriAddDeps => ({
  now: () => NOW,
  clock: () => NOW,
  lang: 'en',
  uses24h: false,
  notificationPermission: async () => 'granted',
  alarmAuthorization: () => 'authorized',
  preferredAlertMode: () => 'notification',
  snoozeMinutes: () => 10,
  create: jest.fn(async (d) => ({ ok: true as const, value: { id: 'r1', ...d } as never })),
  ...over,
});

describe('addReminderFromText', () => {
  it('saves "Call mom tomorrow at 6" as a one-off tomorrow at 6 PM', async () => {
    const d = deps();
    const result = await addReminderFromText('Call mom tomorrow at 6', d);
    const at = new Date(2026, 11, 15, 18, 0).getTime();
    expect(result).toEqual({ outcome: 'saved', title: 'Call mom', at });
    expect(d.create).toHaveBeenCalledWith({
      title: 'Call mom',
      note: null,
      alertMode: 'notification',
      schedule: { type: 'once', dueAt: at },
      snoozeMinutes: 10,
    });
  });

  it('saves a Greek monthly repeat', async () => {
    const d = deps({ lang: 'el', uses24h: true });
    const result = await addReminderFromText('Πλήρωσε ρεύμα κάθε μήνα στις 5', d);
    expect(result).toMatchObject({ outcome: 'saved', title: 'Πλήρωσε ρεύμα' });
    const draft = jest.mocked(d.create).mock.calls[0]![0];
    expect(draft.schedule).toMatchObject({ type: 'repeat', rule: { kind: 'monthly' } });
  });

  it('opens the sheet when no time was understood', async () => {
    const d = deps();
    await expect(addReminderFromText('Buy milk', d)).resolves.toEqual({ outcome: 'needsSheet' });
    expect(d.create).not.toHaveBeenCalled();
  });

  it('opens the sheet when only a time was said (no title left)', async () => {
    await expect(addReminderFromText('tomorrow at 6', deps())).resolves.toEqual({ outcome: 'needsSheet' });
  });

  it('opens the sheet while notifications were never asked for (the sheet asks)', async () => {
    const d = deps({ notificationPermission: async () => 'undetermined' });
    await expect(addReminderFromText('Call mom tomorrow at 6', d)).resolves.toEqual({ outcome: 'needsSheet' });
  });

  it('opens the sheet while alarms were never asked for and the user prefers them', async () => {
    const d = deps({ preferredAlertMode: () => 'both', alarmAuthorization: () => 'notDetermined' });
    await expect(addReminderFromText('Call mom tomorrow at 6', d)).resolves.toEqual({ outcome: 'needsSheet' });
  });

  it('falls back to a notification when alarms are denied or unsupported', async () => {
    const d = deps({ preferredAlertMode: () => 'alarm', alarmAuthorization: () => 'unsupported' });
    await addReminderFromText('Call mom tomorrow at 6', d);
    expect(jest.mocked(d.create).mock.calls[0]![0].alertMode).toBe('notification');
  });

  it('opens the sheet when the time said has passed by the time the app handles it', async () => {
    // Said at 10:00 ("in 5 minutes" = 10:05), handled at 10:07.
    const d = deps({ clock: () => NOW + 7 * 60_000 });
    await expect(addReminderFromText('Stretch in 5 minutes', d)).resolves.toEqual({ outcome: 'needsSheet' });
  });

  it('opens the sheet when saving fails', async () => {
    const d = deps({ create: jest.fn(async () => ({ ok: false as const, error: 'emptyTitle' as const })) });
    await expect(addReminderFromText('Call mom tomorrow at 6', d)).resolves.toEqual({ outcome: 'needsSheet' });
  });
});
