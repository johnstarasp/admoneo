import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type TextLayoutEvent } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { HEADER_MARK_FADE, HEADER_MARK_SIZE } from '@/components/launch/geometry';
import {
  NO_RECT,
  registerHeaderMarkMeasure,
  setHeaderMarkRect,
  useHeaderMarkRevealed,
} from '@/components/launch/launch-store';
import { LogoTile } from '@/components/launch/LogoTile';
import { Pressable } from '@/components/Pressable';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { space, useTheme } from '@/theme';
import { scaledSize, TEXT_SCALE_CAPS, useTextScale } from '@/theme/useTextScale';

const BUTTON_SIZE = 44;
/** The round buttons grow less than their icon (Icon): enough to keep a margin around it. */
const BUTTON_SCALE_CAP = 1.4;

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors, shadows } = useTheme();
  const { fontScale } = useTextScale();
  const d = scaledSize(BUTTON_SIZE, fontScale, BUTTON_SCALE_CAP);
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={[styles.button, { width: d, height: d, borderRadius: d / 2, backgroundColor: colors.card }, shadows.card]}>
      <Icon name={icon} size={22} color="text" />
    </Pressable>
  );
}

/**
 * The app's brand mark beside the title. The launch animation's tile lands exactly here, so it reports
 * its window position and stays invisible until the tile has landed. Decorative: the title already says
 * "Reminders", so it is hidden from VoiceOver / TalkBack.
 */
function HeaderMark({ size }: { size: number }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const revealed = useHeaderMarkRevealed();
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => setHeaderMarkRect({ x, y, width, height }));
  }, []);
  useEffect(() => {
    registerHeaderMarkMeasure(measure);
    return () => {
      registerHeaderMarkMeasure(null);
      setHeaderMarkRect(NO_RECT); // no stale landing target once Home is gone
    };
  }, [measure]);
  // Fades in under the landed launch tile rather than popping (already shown after the first launch).
  const opacity = useSharedValue(revealed ? 1 : 0);
  useEffect(() => {
    if (revealed) opacity.set(withTiming(1, { duration: HEADER_MARK_FADE }));
  }, [revealed, opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      ref={ref}
      testID="header-brand-mark"
      onLayout={measure}
      style={[{ width: size, height: size }, fadeStyle]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LogoTile size={size} idPrefix="headerMark" />
    </Animated.View>
  );
}

/**
 * Before the title's first text layout: the lift that centres the mark on the full-size English title
 * (Manrope ExtraBold 34/41: cap centre 2.25 pt above the line-box centre = 0.08 × the 28 pt mark).
 */
export const MARK_CAP_LIFT = 0.08;

type LineMetrics = { y: number; ascender: number; capHeight: number };

/**
 * How far to move the mark (negative = up) so its centre sits on the centre of the title's capitals.
 * Row centering puts it on the middle of the line box, but the capitals sit higher than that (the box
 * keeps room for descenders), and when a long title (Greek «Υπενθυμίσεις») is shrunk to fit, its smaller
 * capitals sit lower in the same box. So this uses the laid-out line, not fixed font numbers.
 */
export function markLift(line: LineMetrics, boxHeight: number): number {
  const capCentre = line.y + line.ascender - line.capHeight / 2;
  return capCentre - boxHeight / 2;
}

/** The large title grows with Dynamic Type only up to this factor; it then shrinks to fit (long Greek word). */
const TITLE_MAX_SCALE = TEXT_SCALE_CAPS.largeTitle;
/** From this text scale the buttons get their own row so the title (and mark) can use the full width. */
const STACK_AT_SCALE = 1.35;

/** Brand mark + large title + "Thu, Dec 3 · 4 today", with History and Settings buttons. */
export const HomeHeader = memo(function HomeHeader({
  subtitle,
  onHistory,
  onSettings,
}: {
  subtitle: string;
  onHistory: () => void;
  onSettings: () => void;
}) {
  const t = useT();
  const { fontScale } = useTextScale();
  const stacked = fontScale >= STACK_AT_SCALE;
  // The mark tracks the title's size (capped like the title) so it never looks lost beside it.
  const markSize = scaledSize(HEADER_MARK_SIZE, fontScale, TITLE_MAX_SCALE);
  const [line, setLine] = useState<LineMetrics | null>(null);
  const [titleHeight, setTitleHeight] = useState(0);
  const onTitleTextLayout = useCallback((e: TextLayoutEvent) => {
    const first = e.nativeEvent.lines[0];
    if (first && first.capHeight > 0) setLine({ y: first.y, ascender: first.ascender, capHeight: first.capHeight });
  }, []);
  const onTitleLayout = useCallback((e: LayoutChangeEvent) => setTitleHeight(e.nativeEvent.layout.height), []);
  const lift = line && titleHeight > 0 ? markLift(line, titleHeight) : -markSize * MARK_CAP_LIFT;
  return (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <View style={styles.titles}>
        <View style={styles.titleRow}>
          <View style={{ top: lift }}>
            <HeaderMark size={markSize} />
          </View>
          <Text
            variant="largeTitle"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TITLE_MAX_SCALE}
            onTextLayout={onTitleTextLayout}
            onLayout={onTitleLayout}
            style={styles.title}
          >
            {t('home.title')}
          </Text>
        </View>
        <Text variant="body" color="textMuted">
          {subtitle}
        </Text>
      </View>
      <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
        <HeaderButton icon="clock" label={t('a11y.openHistory')} onPress={onHistory} />
        <HeaderButton icon="gear" label={t('a11y.openSettings')} onPress={onSettings} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingTop: space.sm },
  rowStacked: { flexDirection: 'column-reverse', alignItems: 'stretch', gap: space.sm },
  titles: { flex: 1, paddingHorizontal: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  buttonsStacked: { alignSelf: 'flex-end' },
  button: { alignItems: 'center', justifyContent: 'center' },
});
