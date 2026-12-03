/**
 * @jest-environment node
 */
import type { ExpoConfig } from 'expo/config';
import { compileModsAsync } from 'expo/config-plugins';
import fs from 'fs';
import os from 'os';
import path from 'path';

import withAlarmKit, { USAGE_EL, USAGE_EN, USAGE_KEY } from '../plugin/src';

const base: ExpoConfig = { name: 'test', slug: 'test' };

describe('alarm-kit config plugin', () => {
  it('sets the English NSAlarmKitUsageDescription in Info.plist', async () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-kit-plugin-'));
    const config = await compileModsAsync(withAlarmKit({ ...base }), {
      projectRoot,
      platforms: ['ios'],
      introspect: true,
      assertMissingModProviders: false,
    });
    expect(config.ios?.infoPlist?.[USAGE_KEY]).toBe(USAGE_EN);
  });

  it('is exported from app.plugin.js (the entry app.json uses)', () => {
    const entry: unknown = require('../app.plugin.js');
    expect(typeof entry).toBe('function');
    const config = (entry as typeof withAlarmKit)({ ...base });
    expect(config.locales?.el).toEqual({ ios: { [USAGE_KEY]: USAGE_EL } });
  });

  it('adds the Greek usage string to the el locale', () => {
    const config = withAlarmKit({ ...base });
    expect(config.locales?.el).toEqual({ ios: { [USAGE_KEY]: USAGE_EL } });
  });

  it('keeps existing el strings when merging', () => {
    const config = withAlarmKit({
      ...base,
      locales: { el: { CFBundleDisplayName: 'Υπενθυμίσεις', ios: { NSCameraUsageDescription: 'κάμερα' } } },
    });
    expect(config.locales?.el).toEqual({
      CFBundleDisplayName: 'Υπενθυμίσεις',
      ios: { NSCameraUsageDescription: 'κάμερα', [USAGE_KEY]: USAGE_EL },
    });
  });
});
