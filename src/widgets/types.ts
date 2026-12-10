/**
 * Props of the widget and the Lock Screen countdown. Their layouts run in the widget extension's own JS runtime,
 * which sees nothing but these props, so every colour and every visible string travels in them.
 *
 * No `null` values: expo-widgets hands props to native as `[String: Any]`, which cannot hold a null (the call
 * throws). An absent value is a missing key (optional field) instead.
 */

/** One colour scheme of the app's look, as the widget extension needs it. */
export type WidgetPalette = {
  background: string;
  text: string;
  muted: string;
  tint: string;
  overdue: string;
  /** Fully transparent (Lock Screen widgets draw no background of their own). */
  clear: string;
};

/** A reminder line: its title, its time ("09:00", or "Tomorrow 09:00" when not today) and the link that opens it. */
export type WidgetRow = { title: string; time: string; url: string };

export type NextRemindersProps = {
  light: WidgetPalette;
  dark: WidgetPalette;
  /** Where a tap on the widget goes: Next up's reminder, or Home. */
  url: string;
  /** Home's Next up, any day; absent when nothing is ahead. */
  next?: WidgetRow;
  /** Next up is today: the Small widget shows it; otherwise the empty state (with `emptyBody` naming it). */
  nextToday: boolean;
  /** Up to 3 of today's upcoming reminders, soonest first (Medium). */
  rows: WidgetRow[];
  /** "+2 more" when today has more than `rows`; absent otherwise. */
  more?: string;
  /** Width of the Medium rows' time column (wider for "12:00 PM" than for "12:00"). */
  timeWidth: number;
  /** Left today (overdue plus still to come), as on Home. */
  count: number;
  /** "3 left today". */
  countLabel: string;
  /** "left today", under the Medium widget's big number. */
  countCaption: string;
  /** "today", under the circular Lock Screen count. */
  todayShort: string;
  /** "Today", the Medium widget's heading. */
  todayTitle: string;
  /** "Next up". */
  nextUpLabel: string;
  /** "09:00 · Call mom" or "All clear": the inline Lock Screen line. */
  inline: string;
  /** Empty state (nothing upcoming today): "All clear", or "2 left today" when only overdue ones remain. */
  emptyTitle: string;
  /** "Next: Tomorrow · 09:00", "Nothing left today" or "Nothing else coming up today". */
  emptyBody: string;
  /** The empty state's symbol and its colour: a check in tint, or an exclamation mark in the overdue red. */
  emptyIcon: 'checkmark.circle.fill' | 'exclamationmark.circle.fill';
  emptyTone: 'tint' | 'overdue';
  /**
   * Only in the build-time initial props (English): the All clear strings are keys the widget looks up in its own
   * Localizable.strings, so the gallery preview and a widget added before the app ever ran follow the iPhone's
   * language. The app's props arrive translated and never set it (a lookup would ignore the app's own language).
   */
  localize?: true;
};

export type CountdownProps = {
  /** The Dynamic Island's colours (it is always black). */
  dark: WidgetPalette;
  /** The Lock Screen banner's accent: the system draws its background, light or dark, so one tint readable on both. */
  accent: string;
  title: string;
  /** When the countdown started and when it reaches zero (ms since epoch). */
  startedAt: number;
  fireAt: number;
  /** "at 09:30". */
  at: string;
  /** "in", before the running timer ("in 14:17"), so it does not read as a clock time. */
  inLabel: string;
  /** "Reminder": the small heading. */
  overline: string;
  /** "It's time", shown once the reminder's time has come. */
  due: string;
};

/**
 * Android home screen widgets: one state of the widget, from `at` until the next entry's `at`. The native widget
 * (modules/home-widgets) shows the last entry whose `at` has come, so it is right whenever Android draws it, even
 * with the app closed. Plain JSON (it travels as a string), so no `null` values either.
 */
export type AndroidWidgetEntry = {
  at: number;
  /** Where a tap on the widget goes: Next up's reminder, or the app. */
  url: string;
  /** Home's Next up, any day; absent when nothing is ahead. */
  next?: WidgetRow;
  /** Next up is today: the small layout shows it; otherwise the empty state (with `emptyBody` naming it). */
  nextToday: boolean;
  /** Up to 3 of today's upcoming reminders, soonest first (the wide layout). */
  rows: WidgetRow[];
  /** "+2 more"; absent otherwise. */
  more?: string;
  /** "3 left today" (overdue plus still to come, as on Home). */
  countLabel: string;
  emptyTitle: string;
  emptyBody: string;
  /** The empty state's mark: a check in the accent colour, or an exclamation mark in the overdue red. */
  emptyTone: 'tint' | 'overdue';
};

/** Everything the Android widgets show until the app writes again. */
export type AndroidWidgetSnapshot = {
  /** Format version, for the native reader. */
  v: number;
  entries: AndroidWidgetEntry[];
  /** Past this moment the entries may be out of date: the widget asks to open the app instead. */
  validUntil: number;
  /** Labels in the app's language (the widget picker's own texts follow the system language instead). */
  nextUpLabel: string;
  todayTitle: string;
  staleTitle: string;
  staleBody: string;
};
