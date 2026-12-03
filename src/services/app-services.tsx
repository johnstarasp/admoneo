import { router } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorFallback } from '@/components/ErrorFallback';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { DB_NAME, migrate } from '@/data/db/migrations';

import type { AlertScheduler } from './alert-scheduler';
import { registerNotificationResponses } from './notification-responses';
import { createNotificationScheduler } from './notification-scheduler';
import { ReminderService } from './reminder-service';
import { setAppService } from './service-registry';
import { telemetry } from './telemetry';

export type Services = { service: ReminderService; scheduler: AlertScheduler };

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used within an AppServicesProvider');
  return services;
}

function ServicesBoundary({ children, onReady }: { children: ReactNode; onReady?: () => void }) {
  const db = useSQLiteContext();
  const services = useMemo<Services>(() => {
    const scheduler = createNotificationScheduler();
    const service = new ReminderService({
      db,
      reminders: new ReminderRepository(db),
      occurrences: new OccurrenceRepository(db),
      scheduler,
      clock: Date.now,
    });
    return { service, scheduler };
  }, [db]);

  useEffect(() => {
    const { service } = services;
    setAppService(service); // a background task in this runtime reuses it instead of a second connection
    service.refresh().catch((e: unknown) => telemetry.captureException(e, { op: 'app.refresh' }));
    const unsubscribe = registerNotificationResponses(service, (id) => router.push(`/reminder/${id}`));
    return () => {
      unsubscribe();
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
