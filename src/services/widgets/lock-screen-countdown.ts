import {
  countdownKey,
  decideCountdown,
  manualCountdownTarget,
  pruneDismissed,
  withDismissed,
  withoutDismissed,
  type CountdownTarget,
  type CountdownTrigger,
  type RunningCountdown,
} from '@/domain/live-activity';
import type { HomeItem } from '@/domain/home';
import { countdownProps, reminderUrl, type WidgetLocale } from '@/widgets/widget-props';

import { analytics } from '../analytics';
import { telemetry } from '../telemetry';
import { getCountdownState, setCountdownState } from './countdown-store';
import type { NativeBridge } from './native-bridge';

export type LockScreenCountdownDeps = {
  bridge: NativeBridge;
  locale: () => WidgetLocale;
  clock: () => number;
  autoEnabled: () => boolean;
};

/**
 * Applies the Lock Screen countdown rules (domain/live-activity) to the one Live Activity iOS shows. Never throws:
 * a refused start (Live Activities off, app already in the background) is expected and ignored; other failures are
 * reported. Calls run one at a time.
 */
export class LockScreenCountdown {
  private tail: Promise<void> = Promise.resolve();

  constructor(private readonly deps: LockScreenCountdownDeps) {}

  /** Re-checks the running countdown against `items` after `trigger`. */
  evaluate(trigger: CountdownTrigger, items: readonly HomeItem[]): Promise<void> {
    return this.serial(() => this.apply(trigger, items));
  }

  /** "Countdown on Lock Screen": counts down to the reminder's next occurrence, replacing any other. */
  startFor(reminderId: string, items: readonly HomeItem[]): Promise<boolean> {
    return this.serial(async () => {
      if (!this.deps.bridge.countdowns) return false;
      const target = manualCountdownTarget(items, reminderId, this.deps.clock());
      if (!target) return false;
      await this.endCurrent();
      const started = this.start(target, 'manual');
      // Asked for again by hand: a dismissal of this moment no longer holds.
      if (started) {
        const { dismissed } = getCountdownState();
        setCountdownState({ dismissed: withoutDismissed(dismissed, countdownKey(target), this.deps.clock()) });
      }
      return started;
    });
  }

  /**
   * "Stop countdown": ends it and remembers this moment as dismissed, so it does not come back by itself (leaving the
   * app, launch, sync) — only a snooze, the next occurrence of a repeat, or "Countdown on Lock Screen" starts again.
   */
  stop(): Promise<void> {
    return this.serial(async () => {
      const { current } = getCountdownState();
      if (current) this.dismiss(current);
      await this.endCurrent();
    });
  }

  /** The time the running countdown reaches 0:00, if one runs: the app ends it then if it is still running. */
  endsAt(): number | null {
    return getCountdownState().current?.fireAt ?? null;
  }

  private async apply(trigger: CountdownTrigger, items: readonly HomeItem[]): Promise<void> {
    const { bridge, clock, autoEnabled } = this.deps;
    if (!bridge.countdowns) return;
    this.syncWithSystem();
    const now = clock();
    const state = getCountdownState();
    const dismissed = pruneDismissed(state.dismissed, now);
    if (dismissed.length !== state.dismissed.length) setCountdownState({ dismissed });
    const { current } = state;
    const decision = decideCountdown({ current, items, now, autoEnabled: autoEnabled(), trigger, dismissed });
    if (decision.end) await this.endCurrent();
    if (decision.retitle !== null && current) await this.retitle(current, decision.retitle);
    if (decision.start) this.start(decision.start, 'auto');
  }

  /**
   * The stored countdown is gone from iOS (swiped away, or ended by the system): remember that moment so it is not
   * started again by itself. Any other countdown of ours iOS still shows is a stray (one at a time): end it.
   */
  private syncWithSystem(): void {
    const { bridge } = this.deps;
    const { current } = getCountdownState();
    let ids: string[];
    try {
      ids = bridge.runningCountdownIds();
    } catch (e) {
      telemetry.captureException(e, { op: 'countdown.instances' });
      return;
    }
    if (current && !ids.includes(current.activityId)) {
      this.dismiss(current);
      setCountdownState({ current: null });
    }
    for (const id of ids) {
      if (id !== getCountdownState().current?.activityId) this.endQuietly(id);
    }
  }

  private dismiss(target: CountdownTarget): void {
    const { dismissed } = getCountdownState();
    setCountdownState({ dismissed: withDismissed(dismissed, countdownKey(target), this.deps.clock()) });
  }

  private start(target: CountdownTarget, origin: RunningCountdown['origin']): boolean {
    const { bridge, clock, locale } = this.deps;
    try {
      const props = countdownProps(target, clock(), locale());
      const activityId = bridge.startCountdown(props, reminderUrl(target.reminderId), new Date(target.fireAt));
      setCountdownState({ current: { ...target, activityId, origin } });
      analytics.event('live_activity_started', { origin });
      return true;
    } catch {
      // Expected when Live Activities are off or the app is already in the background.
      return false;
    }
  }

  private async retitle(current: RunningCountdown, title: string): Promise<void> {
    const { bridge, clock, locale } = this.deps;
    try {
      const props = countdownProps({ title, fireAt: current.fireAt }, clock(), locale());
      await bridge.updateCountdown(current.activityId, props, new Date(current.fireAt));
      setCountdownState({ current: { ...current, title } });
    } catch (e) {
      telemetry.captureException(e, { op: 'countdown.update' });
    }
  }

  private async endCurrent(): Promise<void> {
    const { current } = getCountdownState();
    if (!current) return;
    setCountdownState({ current: null });
    await this.endQuietly(current.activityId);
  }

  private async endQuietly(id: string): Promise<void> {
    try {
      await this.deps.bridge.endCountdown(id);
    } catch (e) {
      telemetry.captureException(e, { op: 'countdown.end' });
    }
  }

  private serial<T>(op: () => Promise<T>): Promise<T> {
    const run = this.tail.then(op);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
