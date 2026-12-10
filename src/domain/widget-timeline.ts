import { addDays, buildHome, openTodayCount, type HomeItem } from './home';
import { reconcileReminder } from './occurrence-rules';
import { nextTimes } from './recurrence';
import { WIDGET_HORIZON_MS, WIDGET_MAX_ENTRIES, WIDGET_MAX_ROWS } from './widget-constants';

/** One reminder as the widget shows it. */
export type WidgetReminder = { reminderId: string; title: string; fireAt: number; repeat: boolean };

/** What the widget shows at one moment. */
export type WidgetState = {
  /** Home's Next up (any day); null when nothing is ahead. */
  next: WidgetReminder | null;
  /** Today's reminders still ahead, soonest first (Next up first when it is today); at most WIDGET_MAX_ROWS. */
  upcomingToday: WidgetReminder[];
  /** How many of today's upcoming reminders `upcomingToday` leaves out. */
  moreToday: number;
  /** Home's "left today": overdue plus still to come today; done never counts. */
  openToday: number;
};

export type WidgetTimelineEntry = { at: number; state: WidgetState };

const isLiveRepeat = ({ reminder: r }: HomeItem) =>
  r.schedule.type === 'repeat' && r.status === 'active' && r.deletedAt === null;

/**
 * The items as the database will hold them at `at` if the app does not run before then: each active repeat is
 * reconciled at `at` by the same rule the app applies (its next slot appears once the previous one is due).
 */
export const projectItems = (items: readonly HomeItem[], at: number): HomeItem[] => {
  const byReminder = new Map<string, HomeItem[]>();
  for (const item of items) {
    const list = byReminder.get(item.reminder.id);
    if (list) list.push(item);
    else byReminder.set(item.reminder.id, [item]);
  }
  const out: HomeItem[] = [];
  for (const group of byReminder.values()) {
    if (!isLiveRepeat(group[0])) {
      out.push(...group);
      continue;
    }
    const { upserts, reminder } = reconcileReminder(
      group[0].reminder,
      group.map((i) => i.occurrence),
      at,
    );
    const rows = new Map(group.map((i) => [i.occurrence.id, i.occurrence]));
    for (const o of upserts) rows.set(o.id, o);
    for (const occurrence of rows.values()) out.push({ reminder, occurrence });
  }
  return out;
};

const toWidgetReminder = ({ reminder, occurrence }: HomeItem): WidgetReminder => ({
  reminderId: reminder.id,
  title: reminder.title,
  fireAt: occurrence.fireAt,
  repeat: reminder.schedule.type === 'repeat',
});

/** The widget's state at `at`, from items already projected to `at`. Same sections and count as Home. */
export const widgetStateAt = (items: readonly HomeItem[], at: number): WidgetState => {
  const home = buildHome([...items], at);
  const tomorrow = addDays(at, 1);
  const laterToday = home.today.filter((i) => i.occurrence.status === 'pending' && i.occurrence.fireAt > at);
  const upcoming = [...(home.nextUp ? [home.nextUp] : []), ...laterToday].filter(
    (i) => i.occurrence.fireAt < tomorrow,
  );
  return {
    next: home.nextUp ? toWidgetReminder(home.nextUp) : null,
    upcomingToday: upcoming.slice(0, WIDGET_MAX_ROWS).map(toWidgetReminder),
    moreToday: Math.max(0, upcoming.length - WIDGET_MAX_ROWS),
    openToday: openTodayCount(home, at),
  };
};

/** The first moment after `at` where the widget may change: a reminder's time, a repeat's next slot, or midnight. */
const nextChangeAfter = (items: readonly HomeItem[], at: number): number => {
  let next = addDays(at, 1);
  for (const { occurrence } of items) {
    if (occurrence.status === 'pending' && occurrence.deletedAt === null && occurrence.fireAt > at) {
      next = Math.min(next, occurrence.fireAt);
    }
  }
  for (const item of items) {
    if (!isLiveRepeat(item)) continue;
    const [slot] = nextTimes(item.reminder.schedule, at, 1);
    if (slot !== undefined) next = Math.min(next, slot);
  }
  return next;
};

const sameState = (a: WidgetState, b: WidgetState) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The widget's timeline from `now`: an entry at `now`, then one at every moment its content changes (each
 * reminder's time, each repeat's next slot, each midnight), up to WIDGET_HORIZON_MS or WIDGET_MAX_ENTRIES.
 * Moments that change nothing are dropped, so the widget only re-renders when it must.
 */
export const buildWidgetTimeline = (items: readonly HomeItem[], now: number): WidgetTimelineEntry[] => {
  const entries: WidgetTimelineEntry[] = [];
  const end = now + WIDGET_HORIZON_MS;
  let at = now;
  while (entries.length < WIDGET_MAX_ENTRIES) {
    const projected = projectItems(items, at);
    const state = widgetStateAt(projected, at);
    const last = entries.at(-1);
    if (!last || !sameState(last.state, state)) entries.push({ at, state });
    const next = nextChangeAfter(projected, at);
    if (next > end) break;
    at = next;
  }
  return entries;
};
