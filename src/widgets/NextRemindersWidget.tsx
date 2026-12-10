import {
  AccessoryWidgetBackground,
  Button,
  HStack,
  Image,
  Link,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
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
 * It works out what to show from the props, leaving out the reminders in `props.done` (marked done on the widget,
 * not applied by the app yet): Next up is the first of today's reminders still ahead, the count drops them, and the
 * spare rows move up. Done (iOS 17+, on rows the props mark `doneable`) is a button whose target names the
 * occurrence: its `onPress` marks it done in this entry at once, and native code (modules/alarm-kit/ios/WidgetDone)
 * cancels its notification, marks it done in the other entries and queues it for the app.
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
  // Build-time initial props only: their All clear strings are looked up in the widget's Localizable.strings (SwiftUI
  // reads a markdown-enabled Text as a localized key), so the gallery follows the iPhone's language.
  const lookUp = props.localize === true;
  // Fills a template's {{name}} slots; a function replacement, so a "$" in a title stays as written.
  const fillIn = (template: string, values: Record<string, string>) =>
    template.replace(/\{\{(\w+)\}\}/g, (slot: string, name: string) => values[name] ?? slot);

  // What is left once the reminders marked done on the widget are out.
  const done = props.done;
  const today = props.today.filter((row) => !done.includes(row.id));
  const count = props.open.filter((id) => !done.includes(id)).length;
  const countLabel = props.countLabels[count] ?? String(count);
  const next = today[0] ?? props.later;
  const url = next ? next.url : props.homeUrl;
  const onlyOverdue = today.length === 0 && count > 0;
  const tone = onlyOverdue ? c.overdue : c.tint;
  const emptyIcon = onlyOverdue ? 'exclamationmark.circle.fill' : 'checkmark.circle.fill';
  const emptyTitle = onlyOverdue ? countLabel : props.allClear;
  const emptyBody = props.later
    ? fillIn(props.nextLater, { when: props.later.time })
    : onlyOverdue
      ? props.nothingElseToday
      : props.nothingLeftToday;
  const rows = today.slice(0, 3);
  const moreCount = props.todayTotal - (props.today.length - today.length) - rows.length;

  // Done: completes the occurrence. A plain button, so the widget's own look shows and not a system bezel.
  const doneButton = (id: string, size: number, color: string) => (
    <Button
      target={`done:${id}`}
      onPress={() => ({ done: done.includes(id) ? done : [...done, id] })}
      modifiers={[buttonStyle('plain'), accessibilityLabel(props.doneLabel)]}>
      <Image systemName="circle" size={size} color={color} />
    </Button>
  );

  if (family === 'accessoryInline') {
    return (
      <Text markdownEnabled={lookUp} modifiers={[widgetURL(url), clear]}>
        {next ? fillIn(props.inline, { time: next.time, title: next.title }) : props.allClear}
      </Text>
    );
  }

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(url), clear]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0}>
          {count > 0 ? (
            <Text modifiers={[type(24, 'bold', true), monospacedDigit()]}>{String(count)}</Text>
          ) : (
            <Image systemName="checkmark" size={20} />
          )}
          <Text markdownEnabled={lookUp} modifiers={[type(10, 'semibold'), lineLimit(1)]}>
            {props.todayShort}
          </Text>
        </VStack>
      </ZStack>
    );
  }

  if (family === 'accessoryRectangular') {
    if (next) {
      return (
        <VStack alignment="leading" spacing={1} modifiers={[fill, widgetURL(url), clear]}>
          <HStack spacing={4}>
            <Image systemName="bell.fill" size={12} />
            <Text modifiers={[type(15, 'bold', true), lineLimit(1)]}>{next.time}</Text>
          </HStack>
          <Text modifiers={[type(14, 'semibold'), lineLimit(2)]}>{next.title}</Text>
        </VStack>
      );
    }
    return (
      <VStack alignment="leading" spacing={1} modifiers={[fill, widgetURL(url), clear]}>
        <HStack spacing={4}>
          <Image systemName={emptyIcon} size={13} />
          <Text markdownEnabled={lookUp} modifiers={[type(15, 'bold'), lineLimit(1)]}>
            {emptyTitle}
          </Text>
        </HStack>
        <Text markdownEnabled={lookUp} modifiers={[type(13, 'medium'), lineLimit(2)]}>
          {emptyBody}
        </Text>
      </VStack>
    );
  }

  const background = containerBackground(c.background, 'widget');
  const empty = (
    <VStack alignment="leading" spacing={2} modifiers={[fill]}>
      <Image systemName={emptyIcon} size={26} color={tone} />
      <Spacer />
      <Text markdownEnabled={lookUp} modifiers={[type(17, 'bold'), foregroundStyle(c.text), lineLimit(2)]}>
        {emptyTitle}
      </Text>
      <Text markdownEnabled={lookUp} modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(2)]}>
        {emptyBody}
      </Text>
    </VStack>
  );

  if (family === 'systemMedium') {
    if (rows.length === 0 && count === 0) {
      // All clear: a big "0 left today" would only repeat it.
      return (
        <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(url)]}>
          {empty}
        </VStack>
      );
    }
    // Rows without Done (an alarm, the countdown) keep the circle's room, so every time sits in the same column.
    const anyDone = rows.some((row) => row.doneable);
    const lines = rows.map((row) => (
      <HStack key={row.id} spacing={8}>
        {row.doneable ? (
          doneButton(row.id, 17, c.muted)
        ) : anyDone ? (
          <Spacer minLength={0} modifiers={[frame({ width: 17 })]} />
        ) : null}
        <Link destination={row.url}>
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
      </HStack>
    ));
    return (
      <HStack alignment="top" spacing={14} modifiers={[fill, background, widgetURL(url)]}>
        <VStack alignment="leading" spacing={0} modifiers={[frame({ minWidth: 78, maxWidth: 78, maxHeight: Infinity, alignment: 'topLeading' })]}>
          <Text modifiers={[type(12, 'bold'), foregroundStyle(c.tint), lineLimit(1)]}>{props.todayTitle}</Text>
          <Spacer />
          <Text modifiers={[type(40, 'bold', true), monospacedDigit(), foregroundStyle(c.text), lineLimit(1)]}>
            {String(count)}
          </Text>
          <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(2)]}>{props.countCaption}</Text>
        </VStack>
        {rows.length > 0 ? (
          <VStack alignment="leading" spacing={9} modifiers={[fill, padding({ top: 1 })]}>
            {lines}
            {moreCount > 0 ? (
              <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(1)]}>
                {fillIn(props.more, { count: String(moreCount) })}
              </Text>
            ) : null}
          </VStack>
        ) : (
          empty
        )}
      </HStack>
    );
  }

  if (today.length > 0) {
    const first = today[0];
    return (
      <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(first.url)]}>
        <HStack spacing={4}>
          <Image systemName="bell.fill" size={11} color={c.tint} />
          <Text modifiers={[type(12, 'bold'), foregroundStyle(c.tint), lineLimit(1)]}>{props.nextUpLabel}</Text>
        </HStack>
        {/* Priority last (outermost): the stack then lets the title take its lines before the spacer takes the rest. */}
        <Text modifiers={[type(15, 'bold'), foregroundStyle(c.text), lineLimit(3), padding({ top: 5 }), layoutPriority(1)]}>
          {first.title}
        </Text>
        <Text modifiers={[type(21, 'bold', true), foregroundStyle(c.tint), lineLimit(1), padding({ top: 2 })]}>
          {first.time}
        </Text>
        <Spacer minLength={4} />
        <HStack spacing={4}>
          <Text modifiers={[type(12, 'medium'), foregroundStyle(c.muted), lineLimit(1)]}>{countLabel}</Text>
          <Spacer minLength={0} />
          {first.doneable ? doneButton(first.id, 22, c.tint) : null}
        </HStack>
      </VStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={0} modifiers={[fill, background, widgetURL(url)]}>
      {empty}
    </VStack>
  );
};
