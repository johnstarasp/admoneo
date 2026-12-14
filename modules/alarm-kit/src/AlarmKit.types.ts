export type AlarmAuthorization = 'unsupported' | 'notDetermined' | 'authorized' | 'denied';

export type NativeAlarm = {
  /** Our id, e.g. "r1@1733990400000". */
  occurrenceId: string;
  reminderId: string;
  /** Epoch ms. */
  fireAt: number;
  /** Reminder title (shown on the alarm; stays on device). */
  title: string;
  mode: 'alarm' | 'both';
  snoozeMinutes: number;
  labels: AlarmLabels;
  /** Reminder note shown on the Android full-screen alarm (stays on device). iOS ignores it. */
  note?: string | null;
  /** Times this occurrence was already snoozed ("snoozed N×" on Android). iOS ignores it. */
  snoozeCount?: number;
  /** Theme colours (hex) for the Android full-screen alarm. iOS ignores them. */
  colors?: AlarmColors;
  /**
   * Dark-mode colours for the Android full-screen alarm, used while the system is in night mode
   * (send both when the app follows the system theme). Falls back to `colors`. iOS ignores them.
   */
  colorsDark?: AlarmColors;
  /**
   * BCP 47 locale of the app's language (e.g. "el-GR") for the Android full-screen alarm's clock and
   * uppercase heading. Falls back to the system locale. iOS ignores it.
   */
  locale?: string;
};

export type AlarmLabels = {
  stop: string;
  snooze: string;
  bothDone: string;
  bothSnooze: string;
  /** Android full-screen alarm: heading above the title ("Reminder"). English fallback if absent. */
  reminder?: string;
  /** Android full-screen alarm: Done button. Falls back to `bothDone`. */
  done?: string;
  /** Android full-screen alarm: Snooze button, `%d` = minutes ("Snooze %d min"). Falls back to `snooze`. */
  snoozeFor?: string;
  /** Android full-screen alarm: `%d` = times snoozed ("snoozed %d×"); shown when > 0. English fallback. */
  snoozedCount?: string;
};

/** Android only: the alarm notification channel's name/description in the user's language. */
export type AlarmSyncOptions = { channelName?: string; channelDescription?: string };

export type AlarmColors = { background: string; onBackground: string; tint: string; onTint: string };

export type AlarmAction = {
  key: string;
  occurrenceId: string;
  /** 'done' is Android only (the full-screen alarm and its notification have a Done button). */
  action: 'snooze' | 'stop' | 'done';
  at: number;
};

/** The alarm ringing right now (AlarmKit `.alerting`), from its stored record. */
export type AlertingAlarm = {
  occurrenceId: string;
  reminderId: string;
  /** Epoch ms the ring was scheduled for (moves with each snooze). */
  fireAt: number;
};

export type AlarmKitModuleEvents = {
  onAlarmAction: (action: AlarmAction) => void;
};

/** What a Siri / Shortcuts action that opens the app asked for. */
export type SiriRequestKind = 'addReminder' | 'newNote' | 'openNotes';

/**
 * A Siri / Shortcuts action (iOS) that opened the app and left its request for JS. `text`: what the user said for
 * Add reminder. `at`: epoch ms of the request.
 */
export type SiriRequest = {
  id: string;
  kind: SiriRequestKind;
  text?: string;
  at: number;
};

/** A Done tapped on the Next reminders widget (iOS) that the app has not applied yet. `at`: epoch ms of the tap. */
export type WidgetDoneTap = {
  occurrenceId: string;
  at: number;
};
