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
  labels: { stop: string; snooze: string; bothDone: string; bothSnooze: string };
  /** Reminder note shown on the Android full-screen alarm (stays on device). iOS ignores it. */
  note?: string | null;
  /** Times this occurrence was already snoozed ("snoozed N×" on Android). iOS ignores it. */
  snoozeCount?: number;
  /** Theme colours (hex) for the Android full-screen alarm. iOS ignores them. */
  colors?: AlarmColors;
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
