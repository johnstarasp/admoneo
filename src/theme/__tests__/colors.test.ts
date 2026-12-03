import { contrastRatio } from '../contrast';
import { getColors, type ColorRole, type Scheme } from '../colors';
import { PALETTE_NAMES, palettes } from '../palette';

const ROLES: ColorRole[] = [
  'tint', 'onTint', 'background', 'card', 'cardPressed', 'text', 'textMuted', 'separator',
  'alarm', 'notification', 'repeat', 'done', 'overdue', 'heroBackground', 'onHero',
  'onHeroMuted', 'heroAction', 'chipAlarmBg', 'chipNotificationBg', 'chipRepeatBg',
  'switchThumb', 'switchTrackOff',
];

const HEX = /^#[0-9A-F]{6}$/;

describe('getColors', () => {
  const schemes: Scheme[] = ['light', 'dark'];
  const platforms = ['ios', 'android'] as const;
  for (const palette of PALETTE_NAMES) {
    for (const scheme of schemes) {
      for (const platform of platforms) {
        for (const highContrast of [false, true]) {
          it(`defines every role for ${palette}/${scheme}/${platform}/hc=${highContrast}`, () => {
            const c = getColors(scheme, { platform, highContrast, palette });
            for (const role of ROLES) {
              expect(c[role]).toMatch(HEX);
            }
          });
        }
      }
    }
  }

  it('lists every palette', () => {
    expect([...PALETTE_NAMES].sort()).toEqual(Object.keys(palettes).sort());
  });

  describe('orange', () => {
    const opts = { highContrast: false, palette: 'orange' } as const;

    it('uses systemOrange as tint', () => {
      expect(getColors('light', { ...opts, platform: 'ios' }).tint).toBe('#FF9500');
      expect(getColors('dark', { ...opts, platform: 'ios' }).tint).toBe('#FF9F0A');
    });

    it('uses platform dark backgrounds', () => {
      expect(getColors('dark', { ...opts, platform: 'android' }).background).toBe('#121212');
      expect(getColors('dark', { ...opts, platform: 'ios' }).background).toBe('#000000');
    });

    it('uses dark ink on tint and a text-safe red for overdue', () => {
      const c = getColors('light', { ...opts, platform: 'ios' });
      expect(c.onTint).toBe('#1C1C1E');
      expect(c.overdue).toBe('#D70015');
      expect(c.heroBackground).toBe(c.tint);
    });
  });

  describe('periwinkle', () => {
    const opts = { highContrast: false, palette: 'periwinkle' } as const;

    it('uses the approved light values', () => {
      expect(getColors('light', { ...opts, platform: 'ios' })).toMatchObject({
        tint: '#8E5BB8',
        onTint: '#FFFFFF',
        heroBackground: '#CCCCFF',
        onHero: '#1C1C1E',
        onHeroMuted: '#3A3A3C',
        heroAction: '#E6E6FF',
        background: '#F5F5FF',
        card: '#FFFFFF',
        cardPressed: '#E6E6FF',
        notification: '#5B4E9E',
        chipNotificationBg: '#E6E6FF',
        repeat: '#8E5BB8',
        chipRepeatBg: '#EFE3F7',
        done: '#6A5ACD',
      });
    });

    it('uses the approved dark values on both platforms', () => {
      for (const platform of ['ios', 'android'] as const) {
        expect(getColors('dark', { ...opts, platform })).toMatchObject({
          tint: '#B4AEF5',
          onTint: '#1C1C1E',
          heroBackground: '#34306A',
          onHero: '#E6E6FF',
          onHeroMuted: '#C9C6F2',
          heroAction: '#48438A',
          background: '#0F0E17',
          card: '#1D1B29',
          cardPressed: '#2A2740',
          notification: '#A9A4F0',
          chipNotificationBg: '#2A2750',
          repeat: '#D2B0E6',
          chipRepeatBg: '#36264A',
          done: '#9D97F0',
        });
      }
    });
  });

  it('keeps the switch thumb distinguishable from the off track (>=3:1)', () => {
    for (const palette of PALETTE_NAMES) {
      for (const scheme of ['light', 'dark'] as const) {
        const c = getColors(scheme, { platform: 'android', highContrast: false, palette });
        expect(contrastRatio(c.switchThumb, c.switchTrackOff)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
