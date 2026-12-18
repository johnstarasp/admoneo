/**
 * Test-side allowlist of every analytics event and its params, kept independent of the facade's types
 * so a new free-text param fails tests. jest.setup.ts spies on the facade in every test and fails the
 * test when any call carries a param outside these sets (no titles, notes, queries or ids).
 */
type Allowed = readonly string[] | 'flag' | 'number';

const SOURCES = ['hero', 'swipe', 'row', 'detail', 'notification', 'alarm', 'widget'] as const;

const EVENTS: Record<string, Record<string, Allowed>> = {
  reminder_created: {
    alert_mode: ['alarm', 'notification', 'both'],
    repeat_kind: ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'every_n_days'],
    time_source: ['in30', 'in1h', 'tonight', 'tomorrow_evening', 'tomorrow_morning', 'custom'],
    has_note: 'flag',
  },
  reminder_updated: { schedule_changed: 'flag', note_changed: 'flag', title_changed: 'flag' },
  note_added: { sheet: ['new', 'edit'] },
  note_removed: {},
  reminder_done: { source: SOURCES },
  reminder_snoozed: { source: SOURCES },
  occurrence_skipped: {},
  reminder_deleted: { repeat: 'flag' },
  repeat_stopped: {},
  history_filter: { filter: ['all', 'done', 'missed'] },
  history_search: { query_length_bucket: ['1-3', '4-10', '11+'], result_count_bucket: ['0', '1-5', '6+'] },
  sheet_cancelled: { sheet: ['new', 'edit'] },
  quick_time_chip: { chip: ['in30', 'in1h', 'tonight', 'tomorrow_evening', 'tomorrow_morning'] },
  date_picker_opened: {},
  setting_changed: {
    setting: ['theme', 'palette', 'language', 'default_alert_mode', 'default_snooze', 'diagnostics', 'lock_screen_countdown'],
    value: ['system', 'light', 'dark', 'periwinkle', 'orange', 'en', 'el', 'alarm', 'notification', 'both', 'granted', 'denied', 'on', 'off', 5, 10, 15, 30].map(
      String,
    ),
  },
  notification_permission: { result: ['granted', 'denied'] },
  alarm_permission: { result: ['authorized', 'denied'] },
  sign_in: { provider: ['apple', 'google'], result: ['signedIn', 'cancelled', 'failed'] },
  sign_out: {},
  account_deleted: { result: ['deleted', 'cancelled', 'failed'] },
  sync_failed: {},
  note_created: { kind: ['text', 'checklist'] },
  note_pinned: {},
  note_archived: {},
  notes_reordered: {},
  category_created: {},
  note_to_reminder: {},
  live_activity_started: { origin: ['manual', 'auto'] },
  bulk_action: {
    screen: ['history', 'home', 'notes'],
    action: ['done', 'snooze', 'delete', 'pin', 'unpin'],
    count: ['1', '2-5', '6-20', '21+'],
  },
  bulk_undo: { screen: ['history', 'home', 'notes'], action: ['done', 'snooze', 'delete', 'pin', 'unpin'] },
};

export const SCREEN_NAMES: readonly string[] = [
  'home',
  'notes',
  'history',
  'settings',
  'reminder_new',
  'reminder_detail',
  'reminder_edit',
  'note',
  'categories',
];

function allowed(rule: Allowed, value: unknown): boolean {
  if (rule === 'flag') return value === 0 || value === 1;
  if (rule === 'number') return typeof value === 'number' && Number.isFinite(value);
  return (typeof value === 'string' || typeof value === 'number') && rule.includes(String(value));
}

/** Every param of one call that is not allowed, as `event.param=value`; empty when the call is clean. */
export function findForbiddenParams(name: string, params: unknown): string[] {
  const spec = EVENTS[name];
  if (spec === undefined) return [`${name} (unknown event)`];
  if (params === undefined) return [];
  if (typeof params !== 'object' || params === null) return [`${name} (params not an object)`];
  return Object.entries(params as Record<string, unknown>)
    .filter(([key, value]) => {
      const rule = spec[key];
      return rule === undefined || !allowed(rule, value);
    })
    .map(([key, value]) => `${name}.${key}=${String(value)}`);
}

export function findForbiddenScreen(name: unknown): string[] {
  return typeof name === 'string' && SCREEN_NAMES.includes(name) ? [] : [`screen ${String(name)}`];
}

/** The `[name, params]` of every analytics.event call in this test (the facade is spied in jest.setup.ts). */
export function loggedEvents(): [string, unknown][] {
  const { analytics } = require('@/services/analytics') as typeof import('@/services/analytics');
  return (analytics.event as unknown as jest.Mock).mock.calls.map((c: unknown[]) => [String(c[0]), c[1]]);
}
