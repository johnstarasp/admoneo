import { contrastRatio } from '../contrast';
import { getColors, type ColorRole, type Scheme } from '../colors';

const ROLES: ColorRole[] = [
  'tint', 'onTint', 'background', 'card', 'cardPressed', 'text', 'textMuted', 'separator',
  'alarm', 'notification', 'repeat', 'done', 'overdue', 'heroBackground', 'onHero',
  'onHeroMuted', 'heroAction', 'chipAlarmBg', 'chipNotificationBg', 'chipRepeatBg',
  'switchThumb', 'switchTrackOff', 'searchField', 'searchPlaceholder',
];

const HEX = /^#[0-9A-F]{6}$/;

describe('getColors', () => {
  const schemes: Scheme[] = ['light', 'dark'];
  const platforms = ['ios', 'android'] as const;
  for (const scheme of schemes) {
    for (const platform of platforms) {
      for (const highContrast of [false, true]) {
        it(`defines every role for ${scheme}/${platform}/hc=${highContrast}`, () => {
          const c = getColors(scheme, { platform, highContrast });
          for (const role of ROLES) {
            expect(c[role]).toMatch(HEX);
          }
        });
      }
    }
  }

  describe('periwinkle', () => {
    const opts = { highContrast: false } as const;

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

  it('keeps the search placeholder and magnifier readable on the search field (>=4.5:1), light and dark', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const platform of ['ios', 'android'] as const) {
        for (const highContrast of [false, true]) {
          const c = getColors(scheme, { platform, highContrast });
          expect(contrastRatio(c.searchPlaceholder, c.searchField)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('in dark mode makes the search placeholder brighter than other muted text, and the field a solid lifted surface', () => {
    for (const platform of ['ios', 'android'] as const) {
      const c = getColors('dark', { platform, highContrast: false });
      expect(contrastRatio(c.searchPlaceholder, c.searchField)).toBeGreaterThan(contrastRatio(c.textMuted, c.searchField));
      expect(c.searchField).toBe(c.cardPressed);
    }
  });

  it('keeps the switch thumb distinguishable from the off track (>=3:1)', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const c = getColors(scheme, { platform: 'android', highContrast: false });
      expect(contrastRatio(c.switchThumb, c.switchTrackOff)).toBeGreaterThanOrEqual(3);
    }
  });
});
