/** Raw colour values. The only place hex literals live (besides colors.ts). */
export const palette = {
  white: '#FFFFFF',
  black: '#000000',
  ink: '#1C1C1E',
  inkSoft: '#3A3A3C',

  tint: { light: '#FF9500', dark: '#FF9F0A' },
  alarm: { light: '#FF3B30', dark: '#FF453A' },
  /** Text-safe red for overdue times (systemRed fails 4.5:1 on white). */
  overdue: { light: '#D70015', dark: '#FF453A' },
  notification: { light: '#007AFF', dark: '#0A84FF' },
  repeat: { light: '#AF52DE', dark: '#BF5AF2' },
  done: { light: '#34C759', dark: '#30D158' },
  /** Secondary buttons on the hero card: the tint blended ~38% toward white. */
  heroAction: { light: '#FFBD61', dark: '#FFC467' },

  /** Switch off-state track; >=3:1 against the white thumb (WCAG 1.4.11). */
  switchTrackOff: { light: '#8E8E93', dark: '#636366' },

  background: {
    light: '#F2F2F7',
    iosDark: '#000000',
    androidDark: '#121212',
  },
  card: {
    light: '#FFFFFF',
    iosDark: '#1C1C1E',
    androidDark: '#1E1E1E',
  },
  cardPressed: {
    light: '#E5E5EA',
    iosDark: '#2C2C2E',
    androidDark: '#2A2A2A',
  },

  textMuted: {
    light: '#6C6C70',
    lightHighContrast: '#48484A',
    dark: '#AEAEB2',
    darkHighContrast: '#D1D1D6',
  },
  separator: {
    light: '#C6C6C8',
    lightHighContrast: '#8E8E93',
    dark: '#38383A',
    darkHighContrast: '#636366',
  },

  chip: {
    alarmLight: '#FFE5E3',
    alarmDark: '#3D1B19',
    notificationLight: '#DCEBFF',
    notificationDark: '#13283F',
    repeatLight: '#F1E3FA',
    repeatDark: '#2D1B3A',
  },
} as const;
