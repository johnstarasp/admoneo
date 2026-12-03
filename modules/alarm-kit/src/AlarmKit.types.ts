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
};

export type AlarmAction = {
  key: string;
  occurrenceId: string;
  action: 'snooze' | 'stop';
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
