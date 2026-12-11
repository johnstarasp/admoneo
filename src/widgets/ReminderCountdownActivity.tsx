import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import type { LiveActivityEnvironment, LiveActivityLayout } from 'expo-widgets';

import type { CountdownProps } from './types';

type ShapeStyle = Parameters<typeof foregroundStyle>[0];

/**
 * The Lock Screen countdown (a Live Activity): the Lock Screen / banner view every iPhone shows (on iPhone SE the
 * only one), plus the Dynamic Island's compact, minimal and expanded views.
 *
 * The countdown is SwiftUI's timer text: it counts down by itself, with no updates from the app. Once the reminder's
 * time has come (the activity's stale date), it reads "It's time" instead.
 *
 * `'widget'`: runs in the widget extension's own JS runtime; see NextRemindersWidget for what that allows.
 */
export const ReminderCountdownActivity = (
  props: CountdownProps,
  environment: LiveActivityEnvironment,
): LiveActivityLayout => {
  'widget';
  // The Lock Screen banner keeps the system's own background, which follows light and dark by itself (expo-widgets
  // does not report the Lock Screen's colour scheme), with system text colours and an accent readable on both.
  const primary = { type: 'hierarchical', style: 'primary' } as const;
  const secondary = { type: 'hierarchical', style: 'secondary' } as const;
  // The Dynamic Island is always black: it always uses the dark colours.
  const island = props.dark;
  const due = environment.isStale === true || Date.now() >= props.fireAt;
  const range = { lower: new Date(props.startedAt), upper: new Date(props.fireAt) };
  // An hour or more away the timer reads H:MM:SS (or HH:MM:SS), three digits wider than MM:SS: it gets a smaller
  // size and more room, and may shrink further rather than be cut ("21:57:…"). Literals, not module constants:
  // this function runs on its own in the widget extension.
  const hours = props.fireAt - Date.now() >= 3_600_000;
  // Words in the app's Manrope (installed in the extension by plugins/with-widget-fonts.js, by PostScript name); times
  // and counts in SF Rounded with monospaced digits, which keep their width as they change. Literals: this function
  // runs on its own in the widget extension.
  const type = (size: number, weight: 'medium' | 'semibold' | 'bold', rounded?: boolean) =>
    rounded
      ? font({ size, weight, design: 'rounded' })
      : font({ family: { regular: 'Manrope-Regular', medium: 'Manrope-Medium', semibold: 'Manrope-SemiBold', bold: 'Manrope-Bold', heavy: 'Manrope-ExtraBold' }[weight], size });
  // The running timer is one Text with a small "in" before it ("in 14:17"), so it cannot be read as a clock time.
  // One Text (SwiftUI concatenation), not two views: the timer's view reserves room for its widest value, which would
  // leave a gap between the word and the digits.
  const timer = (size: number, color: string, inColor: ShapeStyle, inSize: number, maxWidth: number) =>
    due ? (
      <Text modifiers={[type(size, 'bold', true), foregroundStyle(color), lineLimit(1)]}>{props.due}</Text>
    ) : (
      <Text
        modifiers={[
          multilineTextAlignment('trailing'),
          lineLimit(1),
          minimumScaleFactor(0.6),
          frame({ maxWidth, alignment: 'trailing' }),
        ]}>
        <Text modifiers={[type(inSize, 'semibold', true), foregroundStyle(inColor)]}>{`${props.inLabel} `}</Text>
        <Text
          timerInterval={range}
          countsDown
          modifiers={[type(size, 'bold', true), monospacedDigit(), foregroundStyle(color)]}
        />
      </Text>
    );
  // The compact island has no room for the word: the bare timer.
  const compactTimer = (size: number, color: string, maxWidth: number) =>
    due ? (
      <Text modifiers={[type(size, 'bold', true), foregroundStyle(color), lineLimit(1)]}>{props.due}</Text>
    ) : (
      <Text
        timerInterval={range}
        countsDown
        modifiers={[
          type(size, 'bold', true),
          monospacedDigit(),
          foregroundStyle(color),
          multilineTextAlignment('trailing'),
          lineLimit(1),
          minimumScaleFactor(0.6),
          frame({ maxWidth, alignment: 'trailing' }),
        ]}
      />
    );
  const bell = (color: string, size: number) => <Image systemName="bell.fill" size={size} color={color} />;

  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ horizontal: 18, vertical: 16 })]}>
        <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <HStack spacing={5}>
            {bell(props.accent, 12)}
            <Text modifiers={[type(12, 'bold'), foregroundStyle(props.accent), lineLimit(1)]}>
              {props.overline}
            </Text>
          </HStack>
          <Text modifiers={[type(17, 'semibold'), foregroundStyle(primary), lineLimit(2)]}>{props.title}</Text>
        </VStack>
        <VStack alignment="trailing" spacing={2}>
          {hours ? timer(26, props.accent, secondary, 15, 170) : timer(30, props.accent, secondary, 17, 150)}
          <Text modifiers={[type(13, 'medium'), foregroundStyle(secondary), lineLimit(1)]}>{props.at}</Text>
        </VStack>
      </HStack>
    ),
    compactLeading: bell(island.tint, 14),
    compactTrailing: hours ? compactTimer(14, island.tint, 72) : compactTimer(15, island.tint, 56),
    minimal: bell(island.tint, 13),
    expandedLeading: (
      <HStack spacing={6} modifiers={[padding({ leading: 6, top: 4 })]}>
        {bell(island.tint, 16)}
        <Text modifiers={[type(13, 'bold'), foregroundStyle(island.tint), lineLimit(1)]}>
          {props.overline}
        </Text>
      </HStack>
    ),
    expandedTrailing: (
      <VStack alignment="trailing" spacing={0} modifiers={[padding({ trailing: 6, top: 2 })]}>
        {hours ? timer(22, island.tint, island.muted, 14, 160) : timer(24, island.tint, island.muted, 15, 140)}
      </VStack>
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), padding({ horizontal: 6, bottom: 4 })]}>
        <Text modifiers={[type(17, 'semibold'), foregroundStyle(island.text), lineLimit(2)]}>{props.title}</Text>
        <Text modifiers={[type(13, 'medium'), foregroundStyle(island.muted), lineLimit(1)]}>{props.at}</Text>
      </VStack>
    ),
  };
};
