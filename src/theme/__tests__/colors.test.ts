import { getColors, type ColorRole, type Scheme } from '../colors';

const ROLES: ColorRole[] = [
  'tint', 'onTint', 'background', 'card', 'cardPressed', 'text', 'textMuted', 'separator',
  'alarm', 'notification', 'repeat', 'done', 'overdue', 'heroBackground', 'onHero',
  'onHeroMuted', 'heroAction', 'chipAlarmBg', 'chipNotificationBg', 'chipRepeatBg',
];

describe('getColors', () => {
  const schemes: Scheme[] = ['light', 'dark'];
  const platforms = ['ios', 'android'] as const;
  for (const scheme of schemes) {
    for (const platform of platforms) {
      for (const highContrast of [false, true]) {
        it(`defines every role for ${scheme}/${platform}/hc=${highContrast}`, () => {
          const c = getColors(scheme, { platform, highContrast });
          for (const role of ROLES) {
            expect(typeof c[role]).toBe('string');
            expect(c[role].length).toBeGreaterThan(0);
          }
        });
      }
    }
  }

  it('uses systemOrange as tint', () => {
    expect(getColors('light', { platform: 'ios', highContrast: false }).tint).toBe('#FF9500');
    expect(getColors('dark', { platform: 'ios', highContrast: false }).tint).toBe('#FF9F0A');
  });

  it('uses platform dark backgrounds', () => {
    expect(getColors('dark', { platform: 'android', highContrast: false }).background).toBe('#121212');
    expect(getColors('dark', { platform: 'ios', highContrast: false }).background).toBe('#000000');
  });

  it('uses dark ink on tint and a text-safe red for overdue', () => {
    const c = getColors('light', { platform: 'ios', highContrast: false });
    expect(c.onTint).toBe('#1C1C1E');
    expect(c.overdue).toBe('#D70015');
    expect(c.heroBackground).toBe(c.tint);
  });
});
