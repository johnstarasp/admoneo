import Storage from 'expo-sqlite/kv-store';

import type { HomeItem } from '@/domain/home';
import { buildWidgetTimeline } from '@/domain/widget-timeline';
import { widgetTimelineProps, type WidgetLocale } from '@/widgets/widget-props';

import { telemetry } from '../telemetry';
import type { NativeBridge, TimelineEntry } from './native-bridge';

const SIGNATURE_KEY = 'widgets.timelineSignature.v1';

export type WidgetSyncDeps = {
  bridge: NativeBridge;
  locale: () => WidgetLocale;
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
 * Writes the widget's timeline to the App Group, only when what it shows changed since the last write (kept across
 * launches), so WidgetKit reloads the widget only when it must. Never throws.
 */
export class WidgetSync {
  private last: string | null;

  constructor(private readonly deps: WidgetSyncDeps) {
    this.last = Storage.getItemSync(SIGNATURE_KEY);
  }

  /** Returns whether a timeline was written. */
  write(items: readonly HomeItem[]): boolean {
    const { bridge, clock, locale, buildId } = this.deps;
    if (!bridge.supported) return false;
    try {
      const entries = widgetTimelineProps(buildWidgetTimeline(items, clock()), locale());
      const signature = timelineSignature(entries, buildId);
      if (signature === this.last) return false;
      bridge.writeTimeline(entries);
      this.last = signature;
      Storage.setItemSync(SIGNATURE_KEY, signature);
      return true;
    } catch (e) {
      telemetry.captureException(e, { op: 'widgets.write' });
      return false;
    }
  }
}
