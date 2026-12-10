import {
  AccessoryWidgetBackground,
  HStack,
  Image,
  Link,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import type { WidgetEnvironment } from 'expo-widgets';

import type { NextRemindersProps } from './types';

/**
 * The "Next reminders" widget: Small, Medium and the three Lock Screen sizes.
 *
 * `'widget'`: Babel turns this function into source text that the widget extension runs on its own. It may use only
 * `@expo/ui/swift-ui` views and modifiers and its arguments — nothing else from this file or the app (no hooks, no
 * module constants), which is why the helpers below live inside it and every colour and string comes in `props`.
 */
export const NextRemindersWidget = (props: NextRemindersProps, environment: WidgetEnvironment) => {
  'widget';
  const c = environment.colorScheme === 'dark' ? props.dark : props.light;
  const family = environment.widgetFamily ?? 'systemSmall';
  const clear = containerBackground(c.clear, 'widget');
  const fill = frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' });
  // Words in the app's Manrope (installed in the extension by plugins/with-widget-fonts.js, by PostScript name); times
  // and counts in SF Rounded with monospaced digits, which keep their width as they change. Literals: this function
  // runs on its own in the widget extension.
  const type = (size: number, weight: 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy', rounded?: boolean) =>
    rounded
      ? font({ size, weight, design: 'rounded' })
      : font({ family: { regular: 'Manrope-Regular', medium: 'Manrope-Medium', semibold: 'Manrope-SemiBold', bold: 'Manrope-Bold', heavy: 'Manrope-ExtraBold' }[weight], size });
  const tone = props.emptyTone === 'overdue' ? c.overdue : c.tint;
  // Build-time initial props only: their All clear strings are looked up in the widget's Localizable.strings (SwiftUI
  // reads a markdown-enabled Text as a localized key), so the gallery follows the iPhone's language.
  const lookUp = props.localize === true;

  if (family === 'accessoryInline') {
    return <Text markdownEnabled={lookUp} modifiers={[widgetURL(props.url), clear]}>{props.inline}</Text>;
  }

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(props.url), clear]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0}>
          {props.count > 0 ? (
            <Text modifiers={[type(24, 'bold', true), monospacedDigit()]}>{String(props.count)}</Text>
          ) : (
            <Image systemName="checkmark" size={20} />
          )}
          <Text markdownEnabled={lookUp} modifiers={[type(10, 'semibold'), lineLimit(1)]}>{props.todayShort}</Text>
        </VStack>
      </ZStack>
    );
  }

  if (family === 'accessoryRectangular') {
    if (props.next) {
      return (
        <VStack alignment="leading" spacing={1} modifiers={[fill, widgetURL(props.url), clear]}>
          <HStack spacing={4}>
            <Image systemName="bell.fill" size={12} />
            <Text modifiers={[type(15, 'bold', true), lineLimit(1)]}>{props.next.time}</Text>
          </HStack>
          <Text modifiers={[type(14, 'medium'), lineLimit(2)]}>{props.next.title}</Text>
        </VStack>
      );
    }
    return (
      <VStack alignment="leading" spacing={1} modifiers={[fill, widgetURL(props.url), clear]}>
        <HStack spacing={4}>
          <Image systemName={props.emptyIcon} size={13} />
          <Text markdownEnabled={lookUp} modifiers={[type(15, 'bold', true), lineLimit(1)]}>{props.emptyTitle}</Text>
        </HStack>
        <Text markdownEnabled={lookUp} modifiers={[type(13, 'regular'), lineLimit(2)]}>{props.emptyBody}</Text>
      </VStack>
    );
  }

  const background = containerBackground(c.background, 'widget');
  const empty = (
    <VStack alignment="leading" spacing={2} modifiers={[fill]}>
      <Image systemName={props.emptyIcon} size={26} color={tone} />
      <Spacer />
      <Text markdownEnabled={lookUp} modifiers={[type(17, 'bold', true), foregroundStyle(c.text), lineLimit(2)]}>{props.emptyTitle}</Text>
      <Text markdownEnabled={lookUp} modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(2)]}>{props.emptyBody}</Text>
    </VStack>
  );

  if (family === 'systemMedium') {
    if (props.rows.length === 0 && props.count === 0) {
      // All clear: a big "0 left today" would only repeat it.
      return (
        <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(props.url)]}>
          {empty}
        </VStack>
      );
    }
    const rows = props.rows.map((row) => (
      <Link key={row.url} destination={row.url}>
        <HStack spacing={8}>
          <Text
            modifiers={[
              type(13, 'bold', true),
              monospacedDigit(),
              foregroundStyle(c.tint),
              lineLimit(1),
              minimumScaleFactor(0.8),
              frame({ width: props.timeWidth, alignment: 'leading' }),
            ]}>
            {row.time}
          </Text>
          <Text modifiers={[type(14, 'semibold'), foregroundStyle(c.text), lineLimit(1)]}>{row.title}</Text>
          <Spacer minLength={0} />
        </HStack>
      </Link>
    ));
    return (
      <HStack alignment="top" spacing={14} modifiers={[fill, background, widgetURL(props.url)]}>
        <VStack alignment="leading" spacing={0} modifiers={[frame({ minWidth: 78, maxWidth: 78, maxHeight: Infinity, alignment: 'topLeading' })]}>
          <Text modifiers={[type(12, 'bold'), foregroundStyle(c.tint), lineLimit(1)]}>
            {props.todayTitle}
          </Text>
          <Spacer />
          <Text modifiers={[type(40, 'bold', true), monospacedDigit(), foregroundStyle(c.text), lineLimit(1)]}>
            {String(props.count)}
          </Text>
          <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(2)]}>{props.countCaption}</Text>
        </VStack>
        {props.rows.length > 0 ? (
          <VStack alignment="leading" spacing={9} modifiers={[fill, padding({ top: 1 })]}>
            {rows}
            {props.more ? (
              <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(1)]}>{props.more}</Text>
            ) : null}
          </VStack>
        ) : (
          empty
        )}
      </HStack>
    );
  }

  if (props.next && props.nextToday) {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(props.url)]}>
        <HStack spacing={4}>
          <Image systemName="bell.fill" size={11} color={c.tint} />
          <Text modifiers={[type(12, 'bold'), foregroundStyle(c.tint), lineLimit(1)]}>
            {props.nextUpLabel}
          </Text>
        </HStack>
        <Text modifiers={[type(15, 'bold'), foregroundStyle(c.text), lineLimit(3), padding({ top: 5 })]}>
          {props.next.title}
        </Text>
        <Text modifiers={[type(21, 'bold', true), foregroundStyle(c.tint), lineLimit(1), padding({ top: 2 })]}>
          {props.next.time}
        </Text>
        <Spacer minLength={4} />
        <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(1)]}>{props.countLabel}</Text>
      </VStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(props.url)]}>
      {empty}
    </VStack>
  );
};
