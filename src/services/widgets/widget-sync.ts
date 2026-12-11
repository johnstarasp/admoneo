import Storage from 'expo-sqlite/kv-store';

import type { HomeItem } from '@/domain/home';
import { planWidgetTimeline } from '@/domain/widget-timeline';
import { androidWidgetSnapshot } from '@/widgets/android-widget-props';
import type { AndroidWidgetSnapshot } from '@/widgets/types';
import { widgetTimelineProps, type WidgetExtras, type WidgetLocale } from '@/widgets/widget-props';

import { telemetry } from '../telemetry';
import type { NativeBridge, TimelineEntry } from './native-bridge';

const SIGNATURE_KEY = 'widgets.timelineSignature.v1';

export type WidgetSyncDeps = {
  bridge: NativeBridge;
  locale: () => WidgetLocale;
  /** iOS, read at each write: what the widget's Done buttons depend on (see WidgetExtras). */
  extras: () => WidgetExtras;
  clock: () => number;
  /** Changes with each app build, so a new build always hands WidgetKit its new layout once. */
  buildId: string;
};

/**
 * What a timeline shows, without the time it was built: the first entry's date is "now", which never matches, but
 * an unchanged timeline built a minute later shows exactly the same.
 */
export const timelineSignature = (entries: readonly TimelineEntry[], buildId: string): string =>
  hash(JSON.stringify([buildId, entries.map((e, i) => [i === 0 ? 0 : e.date.getTime(), e.props])]));

/** The same for the Android snapshot (its first entry is "now" too). */
export const snapshotSignature = (snapshot: AndroidWidgetSnapshot, buildId: string): string =>
  hash(JSON.stringify([buildId, { ...snapshot, entries: snapshot.entries.map((e, i) => ({ ...e, at: i === 0 ? 0 : e.at })) }]));

/** Two 32-bit FNV-1a hashes (different seeds): a short key to compare and store, instead of the whole timeline. */
const hash = (text: string): string => {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x01000193 + 0x100);
  }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${text.length}`;
};

/**
 * Writes the widget's timeline (iOS: to the App Group; Android: as the home-widgets snapshot), only when what it
 * shows changed since the last write (kept across launches), so the widget is redrawn only when it must. Never throws.
 */
export class WidgetSync {
  private last: string | null;

  constructor(private readonly deps: WidgetSyncDeps) {
    this.last = Storage.getItemSync(SIGNATURE_KEY);
  }

  /** Returns whether a timeline was written. */
  write(items: readonly HomeItem[]): boolean {
    const { bridge, clock, locale, extras, buildId } = this.deps;
    if (bridge.widgets === 'none') return false;
    try {
      const plan = planWidgetTimeline(items, clock());
      let signature: string;
      let commit: () => void;
      if (bridge.widgets === 'snapshot') {
        const snapshot = androidWidgetSnapshot(plan, locale());
        signature = snapshotSignature(snapshot, buildId);
        commit = () => bridge.writeSnapshot(snapshot);
      } else {
        const entries = widgetTimelineProps(plan.entries, locale(), extras());
        signature = timelineSignature(entries, buildId);
        commit = () => bridge.writeTimeline(entries);
      }
      if (signature === this.last) return false;
      commit();
      this.last = signature;
      Storage.setItemSync(SIGNATURE_KEY, signature);
      return true;
    } catch (e) {
      telemetry.captureException(e, { op: 'widgets.write' });
      return false;
    }
  }
}
