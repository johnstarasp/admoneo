import { addDays, buildHome, openTodayCount, type HomeItem } from './home';
import { reconcileReminder } from './occurrence-rules';
import { nextTimes } from './recurrence';
import { WIDGET_HORIZON_MS, WIDGET_MAX_ENTRIES, WIDGET_MAX_ROWS, WIDGET_SPARE_ROWS } from './widget-constants';

/**
 * One reminder as the widget shows it. `occurrenceId` is what Done on the widget completes; `alarm`: it alerts with an
 * alarm (Alarm or Both), which only the app can silence.
 */
export type WidgetReminder = {
  reminderId: string;
  occurrenceId: string;
  title: string;
  fireAt: number;
  repeat: boolean;
  alarm: boolean;
};

/** What the widget shows at one moment. */
export type WidgetState = {
  /** Home's Next up (any day); null when nothing is ahead. */
  next: WidgetReminder | null;
  /**
   * Today's reminders still ahead, soonest first (Next up first when it is today); at most WIDGET_MAX_ROWS plus
   * WIDGET_SPARE_ROWS.
   */
  upcomingToday: WidgetReminder[];
  /** How many of today's upcoming reminders `upcomingToday` leaves out. */
  moreToday: number;
  /** Home's "left today": overdue plus still to come today; done never counts. */
  openToday: number;
  /** The occurrences `openToday` counts, so a reminder marked done on the widget can be taken off the count. */
  openIds: string[];
  /** The first reminder after today: what the widget names once today has nothing left. */
  later: WidgetReminder | null;
};

export type WidgetTimelineEntry = { at: number; state: WidgetState };

const isLiveRepeat = ({ reminder: r }: HomeItem) =>
  r.schedule.type === 'repeat' && r.status === 'active' && r.deletedAt === null;

type Group = { items: HomeItem[]; repeat: boolean; cache: Map<number, HomeItem[]> };

/**
 * Projects the items to any moment: what the database will hold then if the app does not run before it. Each active
 * repeat is reconciled at that moment by the same rule the app applies (its next slot appears once the previous one
 * is due); other reminders never change by themselves. Reconciling only depends on which of the schedule's slots have
 * come, so a repeat's result is reused until its next slot (the walk asks for many nearby moments).
 */
export const createProjector = (items: readonly HomeItem[]): ((at: number) => HomeItem[]) => {
  const byReminder = new Map<string, HomeItem[]>();
  for (const item of items) {
    const list = byReminder.get(item.reminder.id);
    if (list) list.push(item);
    else byReminder.set(item.reminder.id, [item]);
  }
  const groups: Group[] = [...byReminder.values()].map((group) => ({
    items: group,
    repeat: isLiveRepeat(group[0]),
    cache: new Map(),
  }));
  const project = (group: Group, at: number): HomeItem[] => {
    const reminder = group.items[0].reminder;
    const key = nextTimes(reminder.schedule, at, 1)[0] ?? Infinity;
    const cached = group.cache.get(key);
    if (cached) return cached;
    const result = reconcileReminder(
      reminder,
      group.items.map((i) => i.occurrence),
      at,
    );
    const rows = new Map(group.items.map((i) => [i.occurrence.id, i.occurrence]));
    for (const o of result.upserts) rows.set(o.id, o);
    const projected = [...rows.values()].map((occurrence) => ({ reminder: result.reminder, occurrence }));
    group.cache.set(key, projected);
    return projected;
  };
  return (at) => groups.flatMap((group) => (group.repeat ? project(group, at) : group.items));
};

/** The items projected to `at` (see createProjector). */
export const projectItems = (items: readonly HomeItem[], at: number): HomeItem[] => createProjector(items)(at);

const toWidgetReminder = ({ reminder, occurrence }: HomeItem): WidgetReminder => ({
  reminderId: reminder.id,
  occurrenceId: occurrence.id,
  title: reminder.title,
  fireAt: occurrence.fireAt,
  repeat: reminder.schedule.type === 'repeat',
  alarm: reminder.alertMode !== 'notification',
});

/** The widget's state at `at`, from items already projected to `at`. Same sections and count as Home. */
export const widgetStateAt = (items: readonly HomeItem[], at: number): WidgetState => {
  const home = buildHome([...items], at);
  const tomorrow = addDays(at, 1);
  const laterToday = home.today.filter((i) => i.occurrence.status === 'pending' && i.occurrence.fireAt > at);
  const upcoming = [...(home.nextUp ? [home.nextUp] : []), ...laterToday].filter(
    (i) => i.occurrence.fireAt < tomorrow,
  );
  const listed = WIDGET_MAX_ROWS + WIDGET_SPARE_ROWS;
  const nextUpToday = home.nextUp !== null && home.nextUp.occurrence.fireAt < tomorrow;
  // The same occurrences openTodayCount counts.
  const openIds = [
    ...(nextUpToday && home.nextUp ? [home.nextUp] : []),
    ...home.today.filter((i) => i.occurrence.status !== 'done'),
  ].map((i) => i.occurrence.id);
  const later = home.nextUp && !nextUpToday ? home.nextUp : (home.tomorrow[0] ?? home.later[0] ?? null);
  return {
    next: home.nextUp ? toWidgetReminder(home.nextUp) : null,
    upcomingToday: upcoming.slice(0, listed).map(toWidgetReminder),
    moreToday: Math.max(0, upcoming.length - listed),
    openToday: openTodayCount(home, at),
    openIds,
    later: later ? toWidgetReminder(later) : null,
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

/** A timeline and the moment its last entry stops being true (the first change it does not cover). */
export type WidgetTimelinePlan = { entries: WidgetTimelineEntry[]; validUntil: number };

/**
 * The widget's timeline from `now`: an entry at `now`, then one at every moment its content changes (each
 * reminder's time, each repeat's next slot, each midnight), up to WIDGET_HORIZON_MS or WIDGET_MAX_ENTRIES.
 * Moments that change nothing are dropped, so the widget only re-renders when it must.
 *
 * `validUntil` is the first moment the entries do not cover: past it the last entry may show a reminder whose time
 * has gone (Android has no WidgetKit to stop at the end of a timeline, so it shows a "open the app" state instead).
 */
export const planWidgetTimeline = (items: readonly HomeItem[], now: number): WidgetTimelinePlan => {
  const entries: WidgetTimelineEntry[] = [];
  const end = now + WIDGET_HORIZON_MS;
  const projectAt = createProjector(items);
  let at = now;
  for (;;) {
    const projected = projectAt(at);
    const state = widgetStateAt(projected, at);
    const last = entries.at(-1);
    if (!last || !sameState(last.state, state)) entries.push({ at, state });
    const next = nextChangeAfter(projected, at);
    // Past the horizon, or out of entries: `next` is the first change left out.
    if (next > end || entries.length >= WIDGET_MAX_ENTRIES) return { entries, validUntil: next };
    at = next;
  }
};

/** The timeline's entries (see planWidgetTimeline). */
export const buildWidgetTimeline = (items: readonly HomeItem[], now: number): WidgetTimelineEntry[] =>
  planWidgetTimeline(items, now).entries;
