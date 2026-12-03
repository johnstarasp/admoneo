import Storage from 'expo-sqlite/kv-store';

import { getSettings, updateSettings } from '@/data/settings';

const DEFAULTS = {
  theme: 'system',
  palette: 'periwinkle',
  language: 'system',
  defaultAlertMode: 'alarm',
  defaultSnoozeMinutes: 10,
  lastAlertMode: null,
  diagnosticsConsent: 'unknown',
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

  it('defaults the palette to periwinkle, persists orange and falls back on a corrupt value', () => {
    expect(getSettings().palette).toBe('periwinkle');
    updateSettings({ palette: 'orange' });
    expect(getSettings().palette).toBe('orange');
    for (const bad of ['pink', 1, null, true]) {
      Storage.setItemSync('settings.v1', JSON.stringify({ palette: bad, theme: 'dark' }));
      updateSettings({});
      expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'dark' });
    }
  });
});
