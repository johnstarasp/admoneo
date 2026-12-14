import { router, usePathname } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorFallback } from '@/components/ErrorFallback';
import { NoteCategoryRepository } from '@/data/note-category-repository';
import { NoteRepository } from '@/data/note-repository';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import { DB_NAME, migrate } from '@/data/db/migrations';
import { createSerialQueue } from '@/data/db/serial-queue';

import { drainAlarmActions, registerAlarmActions } from './alarm-actions';
import {
  alarmOpenNavigation,
  occurrenceStillPending,
  openFromAlarm,
  recentlyOpenedFromAlarm,
  type AlarmOpenTarget,
} from './alarm-open';
import { analytics } from './analytics';
import type { AlertScheduler } from './alert-scheduler';
import { createAuthService, type AuthService, type DeleteResult } from './auth/auth-service';
import { createCompositeScheduler } from './composite-scheduler';
import { NoteService } from './note-service';
import { registerNotificationResponses } from './notification-responses';
import { createNotificationScheduler } from './notification-scheduler';
import { ReminderService } from './reminder-service';
import { setAppService } from './service-registry';
import { handleSiriRequests } from './siri-handler';
import { createFirestoreRemoteStore } from './sync/firestore-remote-store';
import { SyncEngine } from './sync/sync-engine';
import { deleteAccountSafely, startSyncLifecycle } from './sync/sync-lifecycle';
import { telemetry } from './telemetry';
import { applyWidgetDone } from './widget-done';
import { nativeBridge } from './widgets/native-bridge';
import { startWidgetRuntime, type WidgetRuntime } from './widgets/widget-runtime';

export type Services = {
  service: ReminderService;
  notes: NoteService;
  scheduler: AlertScheduler;
  auth: AuthService;
  sync: SyncEngine;
  /** Deletes the account and its backup; local reminders stay on the device. */
  deleteAccount: () => Promise<DeleteResult>;
  /** The Lock Screen countdown (iOS Live Activity); `supported` is false elsewhere. */
  countdown: CountdownActions;
};

export type CountdownActions = {
  supported: boolean;
  start: (reminderId: string) => Promise<boolean>;
  stop: () => Promise<void>;
};

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used within an AppServicesProvider');
  return services;
}

/** Opens the alarm's reminder without stacking a second copy or leaving an open add/edit form. */
function openAlarmReminder(pathname: string, target: AlarmOpenTarget): void {
  const nav = alarmOpenNavigation(pathname, target);
  if (nav.kind === 'setParams') router.setParams(nav.params);
  else if (nav.kind === 'push') router.push(nav.href);
}

function ServicesBoundary({ children, onReady }: { children: ReactNode; onReady?: () => void }) {
  const db = useSQLiteContext();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const widgetRuntime = useRef<WidgetRuntime | null>(null);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const services = useMemo<Services>(() => {
    // Notifications plus native alarms (iOS 26+; falls back to notifications elsewhere).
    const scheduler = createCompositeScheduler(createNotificationScheduler());
    // One write queue for the connection: reminder and note writes (and sync's) never interleave a transaction.
    const queue = createSerialQueue();
    const service = new ReminderService({
      db,
      reminders: new ReminderRepository(db),
      occurrences: new OccurrenceRepository(db),
      scheduler,
      clock: Date.now,
      queue,
    });
    const notes = new NoteService({
      db,
      queue,
      notes: new NoteRepository(db),
      categories: new NoteCategoryRepository(db),
      unlinkNote: (noteId) => service.unlinkNote(noteId),
      clock: Date.now,
    });
    const auth = createAuthService();
    const remote = createFirestoreRemoteStore();
    const sync = new SyncEngine({
      service,
      notes,
      repo: new SyncRepository(db),
      remote,
      clock: Date.now,
      currentUid: auth.uid,
      onFailed: () => analytics.event('sync_failed'),
    });
    const countdown: CountdownActions = {
      supported: nativeBridge.countdowns,
      start: (reminderId) => widgetRuntime.current?.startCountdown(reminderId) ?? Promise.resolve(false),
      stop: () => widgetRuntime.current?.stopCountdown() ?? Promise.resolve(),
    };
    return {
      service,
      notes,
      scheduler,
      auth,
      sync,
      deleteAccount: () => deleteAccountSafely({ auth, engine: sync, remote }),
      countdown,
    };
  }, [db]);

  // Widgets and the Lock Screen countdown follow the reminders (iOS; a no-op elsewhere). Its first write waits
  // until after launch.
  useEffect(() => {
    const runtime = startWidgetRuntime({ service: services.service });
    widgetRuntime.current = runtime;
    return () => {
      runtime.dispose();
      widgetRuntime.current = null;
    };
  }, [services]);

  useEffect(() => {
    const { service, notes, auth, sync } = services;
    setAppService(service); // a background task in this runtime reuses it instead of a second connection
    // Native alarm actions (Snooze/Stop tapped while the app was killed) are counted before the
    // first plan is applied, and again before each foreground refresh. drainAlarmActions never throws.
    // Then, on a cold start or a resume from the background, if the app was opened from a ringing /
    // just-stopped alarm, land on that occurrence with Done ready (spec §7.1). openFromAlarm never
    // throws and navigates once per ring.
    // Done taps on the widget first: like the alarm actions, they must reach the database before anything is
    // scheduled again. applyWidgetDone never throws.
    const drain = () => applyWidgetDone(service).then(() => drainAlarmActions(service));
    const navigate = (target: AlarmOpenTarget) => openAlarmReminder(pathnameRef.current, target);
    const isPending = (target: AlarmOpenTarget) => occurrenceStillPending(service, target);
    // Then the Siri / Shortcuts requests that opened the app (iOS): a spoken reminder is saved, or the screen asked
    // for opens. On every return to the foreground (Siri can open the app without it going to the background), after
    // the drain. handleSiriRequests never throws.
    const drainThenOpen = (open: boolean) =>
      drain()
        .then(() => (open ? openFromAlarm(navigate, isPending) : null))
        .then(() => handleSiriRequests(service, () => pathnameRef.current));
    // Every background -> active, after its drain: the sync lifecycle's resume signal.
    const resumeListeners = new Set<() => void>();
    const appState = {
      onResume(listener: () => void) {
        resumeListeners.add(listener);
        return () => void resumeListeners.delete(listener);
      },
    };
    let disposed = false;
    let stopSync: (() => void) | null = null;
    notes.seedDefaults().catch((e: unknown) => telemetry.captureException(e, { op: 'notes.seed' }));
    drainThenOpen(true)
      .then(() => service.refresh())
      .catch((e: unknown) => telemetry.captureException(e, { op: 'app.refresh' }))
      // Sync starts after the first drain + refresh and never blocks them (or anything else).
      .then(() => {
        if (!disposed) stopSync = startSyncLifecycle({ engine: sync, auth, appState });
      });
    const openFromNotification = (id: string) => {
      // Racing an alarm open that just showed this reminder (a "Both" follow-up): don't stack it twice.
      if (!recentlyOpenedFromAlarm(id, Date.now())) router.push(`/reminder/${id}`);
    };
    const unsubscribe = registerNotificationResponses(service, openFromNotification, ({ resumed }) =>
      drainThenOpen(resumed).then(() => {
        if (resumed) for (const l of [...resumeListeners]) l();
      }),
    );
    const unsubscribeAlarms = registerAlarmActions(service);
    return () => {
      disposed = true;
      stopSync?.();
      unsubscribe();
      unsubscribeAlarms();
      setAppService(null);
    };
  }, [services]);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

/** Opens the database, builds the service once, and signals `onReady` when the DB is usable or has failed. */
export function AppServicesProvider({ children, onReady }: { children: ReactNode; onReady?: () => void }) {
  const handleError = (e: unknown) => {
    telemetry.captureException(e, { op: 'app.init' });
    onReady?.(); // release the splash so the fallback is visible
  };
  return (
    <ErrorBoundary onError={handleError} fallback={(retry) => <ErrorFallback onRetry={retry} />}>
      {/* Not useSuspense: its module-level promise cache keeps a rejected init, so a remount could never retry. */}
      <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
        <ServicesBoundary onReady={onReady}>{children}</ServicesBoundary>
      </SQLiteProvider>
    </ErrorBoundary>
  );
}
