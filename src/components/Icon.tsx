import { Platform, Text as RNText } from 'react-native';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useTheme, type ColorRole } from '@/theme';

type IconSpec = { symbol: SFSymbol; glyph: string };

const ICONS = {
  alarm: { symbol: 'alarm.fill', glyph: '⏰' },
  bell: { symbol: 'bell.fill', glyph: '🔔' },
  repeat: { symbol: 'repeat', glyph: '↻' },
  clock: { symbol: 'clock', glyph: '◷' },
  gear: { symbol: 'gearshape.fill', glyph: '⚙' },
  plus: { symbol: 'plus', glyph: '+' },
  check: { symbol: 'checkmark', glyph: '✓' },
  trash: { symbol: 'trash', glyph: '🗑' },
  snooze: { symbol: 'moon.zzz.fill', glyph: '☾' },
  'chevron-right': { symbol: 'chevron.right', glyph: '›' },
  search: { symbol: 'magnifyingglass', glyph: '⌕' },
  calendar: { symbol: 'calendar', glyph: '📅' },
  minus: { symbol: 'minus', glyph: '−' },
} satisfies Record<string, IconSpec>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = 'text' }: { name: IconName; size?: number; color?: ColorRole }) {
  const { colors } = useTheme();
  const spec = ICONS[name];
  if (Platform.OS === 'ios') {
    return <SymbolView name={spec.symbol} size={size} tintColor={colors[color]} />;
  }
  return (
    <RNText
      accessible={false}
      style={{ fontSize: size, lineHeight: size * 1.1, color: colors[color], textAlign: 'center', width: size * 1.2 }}>
      {spec.glyph}
    </RNText>
  );
}
