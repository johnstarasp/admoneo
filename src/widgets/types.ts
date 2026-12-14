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

/**
 * A reminder line: the occurrence it stands for (what Done completes), its title, its time ("09:00", or
 * "Tomorrow 09:00" when not today), the link that opens it, whether the widget may offer Done for it, and when it fires
 * (epoch ms; Siri leaves out a line whose time has passed when the app has not written a newer timeline).
 */
export type WidgetRow = { id: string; title: string; time: string; url: string; doneable: boolean; at: number };

/**
 * The widget's data and words for one timeline entry. The layout works out what to show from them, leaving out the
 * reminders in `done`: a reminder marked done on the widget leaves every entry at once, before the app has run again
 * (the app then marks it done in its database and writes a new timeline).
 */
/**
 * Siri's answers, as templates the native side fills in: `{{title}}`, `{{time}}` (a row's time) and `{{left}}` (the
 * "N left today" label).
 */
export type SiriWords = {
  next: string;
  nextLater: string;
  allClear: string;
  doneOk: string;
  doneNeedsApp: string;
  empty: string;
};

export type NextRemindersProps = {
  light: WidgetPalette;
  dark: WidgetPalette;
  /** Home, where a tap goes when no reminder is ahead. */
  homeUrl: string;
  /** Today's reminders still ahead, soonest first: Next up, then the Medium rows; spares stand in for done ones. */
  today: WidgetRow[];
  /** How many reminders are still ahead today, `today` included. */
  todayTotal: number;
  /** The first reminder after today, named once today has nothing left; absent when there is none. */
  later?: WidgetRow;
  /** The occurrences counted in "left today" (overdue plus still to come today, as on Home). */
  open: string[];
  /** Occurrences marked done on the widget that the app has not applied yet. */
  done: string[];
  /** Width of the Medium rows' time column (wider for "12:00 PM" than for "12:00"). */
  timeWidth: number;
  /** "N left today" for every N from 0 to `open.length` (plural forms worked out by the app). */
  countLabels: string[];
  /** "left today", under the Medium widget's big number. */
  countCaption: string;
  /** "today", under the circular Lock Screen count. */
  todayShort: string;
  /** "TODAY", the Medium widget's heading. */
  todayTitle: string;
  /** "NEXT UP". */
  nextUpLabel: string;
  /** "All clear". */
  allClear: string;
  /** "Nothing left today". */
  nothingLeftToday: string;
  /** "Nothing else coming up today" (only overdue ones are left). */
  nothingElseToday: string;
  /** Templates: "Next: {{when}}", "+{{count}} more", and the inline Lock Screen line "{{time}} · {{title}}". */
  nextLater: string;
  more: string;
  inline: string;
  /** "Done": the Done button's accessibility label. */
  doneLabel: string;
  /** What Siri says for "What's next" and "Mark next done" (read natively, see modules/alarm-kit/ios/Siri). */
  siri: SiriWords;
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
/** A reminder line on the Android widgets (no Done there): its title, its time and the link that opens it. */
export type AndroidWidgetRow = Pick<WidgetRow, 'title' | 'time' | 'url'>;

export type AndroidWidgetEntry = {
  at: number;
  /** Where a tap on the widget goes: Next up's reminder, or the app. */
  url: string;
  /** Home's Next up, any day; absent when nothing is ahead. */
  next?: AndroidWidgetRow;
  /** Next up is today: the small layout shows it; otherwise the empty state (with `emptyBody` naming it). */
  nextToday: boolean;
  /** Up to 3 of today's upcoming reminders, soonest first (the wide layout). */
  rows: AndroidWidgetRow[];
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
