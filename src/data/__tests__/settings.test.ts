import Storage from 'expo-sqlite/kv-store';

import { getSettings, updateSettings } from '@/data/settings';

const DEFAULTS = {
  theme: 'system',
  language: 'system',
  defaultAlertMode: 'notification',
  defaultSnoozeMinutes: 10,
  lastAlertMode: null,
  diagnosticsConsent: 'unknown',
  signInNudge: { dismissCount: 0, lastDismissedAt: null },
  notesSort: 'manual',
  notesTipDismissed: false,
  lockScreenCountdown: true,
};

beforeEach(() => {
  Storage.clear();
  updateSettings({});
});

describe('settings', () => {
  it('returns defaults when empty', () => {
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('persists patches', () => {
    updateSettings({ theme: 'dark', lastAlertMode: 'both' });
    expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark', lastAlertMode: 'both' });
  });

  it('falls back to defaults on corrupt JSON', () => {
    Storage.setItemSync('settings.v1', '{not json');
    updateSettings({});
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('falls back per-field on unknown values', () => {
    Storage.setItemSync('settings.v1', JSON.stringify({ theme: 'neon', defaultSnoozeMinutes: 7, language: 'el' }));
    updateSettings({});
    expect(getSettings()).toEqual({ ...DEFAULTS, language: 'el' });
  });

  it('defaults diagnosticsConsent to unknown (collection off) and persists a choice', () => {
    expect(getSettings().diagnosticsConsent).toBe('unknown');
    updateSettings({ diagnosticsConsent: 'granted' });
    expect(getSettings().diagnosticsConsent).toBe('granted');
    updateSettings({ diagnosticsConsent: 'denied' });
    expect(getSettings().diagnosticsConsent).toBe('denied');
  });

  it('falls back to unknown on a corrupt diagnosticsConsent', () => {
    for (const bad of ['yes', true, 1, null]) {
      Storage.setItemSync('settings.v1', JSON.stringify({ diagnosticsConsent: bad, theme: 'dark' }));
      updateSettings({});
      expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark' });
    }
  });

  it('ignores and drops a stored palette from an older version', () => {
    for (const old of ['orange', 'periwinkle', 'pink', 1, null, true]) {
      Storage.setItemSync('settings.v1', JSON.stringify({ palette: old, theme: 'dark' }));
      updateSettings({});
      expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark' });
      expect(getSettings()).not.toHaveProperty('palette');
      expect(JSON.parse(Storage.getItemSync('settings.v1') as string)).not.toHaveProperty('palette');
    }
  });

  it('keeps a valid signInNudge', () => {
    updateSettings({ signInNudge: { dismissCount: 2, lastDismissedAt: 1_700_000_000_000 } });
    expect(getSettings().signInNudge).toEqual({ dismissCount: 2, lastDismissedAt: 1_700_000_000_000 });
    Storage.setItemSync('settings.v1', JSON.stringify({ signInNudge: { dismissCount: 1, lastDismissedAt: null } }));
    updateSettings({});
    expect(getSettings().signInNudge).toEqual({ dismissCount: 1, lastDismissedAt: null });
  });

  it('defaults a malformed signInNudge', () => {
    const bad = [
      null,
      'x',
      3,
      {},
      { dismissCount: -1, lastDismissedAt: null },
      { dismissCount: 1.5, lastDismissedAt: null },
      { dismissCount: '2', lastDismissedAt: null },
      { dismissCount: 1, lastDismissedAt: 'yesterday' },
      { dismissCount: 1, lastDismissedAt: true },
      { dismissCount: 1 },
    ];
    for (const signInNudge of bad) {
      Storage.setItemSync('settings.v1', JSON.stringify({ signInNudge, theme: 'dark' }));
      updateSettings({});
      expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark' });
    }
  });

  it('persists the notes sort and the dismissed notes tip', () => {
    updateSettings({ notesSort: 'newest', notesTipDismissed: true });
    expect(getSettings()).toEqual({ ...DEFAULTS, notesSort: 'newest', notesTipDismissed: true });
    updateSettings({ notesSort: 'oldest' });
    expect(getSettings().notesSort).toBe('oldest');
  });

  it('defaults a corrupt notes sort or tip flag', () => {
    for (const [notesSort, notesTipDismissed] of [
      ['alphabetical', 'yes'],
      [1, 1],
      [null, null],
    ]) {
      Storage.setItemSync('settings.v1', JSON.stringify({ notesSort, notesTipDismissed, theme: 'dark' }));
      updateSettings({});
      expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark' });
    }
  });

  it('keeps the Lock Screen countdown switch, on by default, off only when stored as false', () => {
    updateSettings({ lockScreenCountdown: false });
    expect(getSettings().lockScreenCountdown).toBe(false);
    Storage.setItemSync('settings.v1', JSON.stringify({ lockScreenCountdown: 'no' }));
    updateSettings({});
    expect(getSettings().lockScreenCountdown).toBe(true);
  });
});
