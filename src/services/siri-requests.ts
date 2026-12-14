import * as AlarmKit from '@modules/alarm-kit';
import type { SiriRequest } from '@modules/alarm-kit';

import type { SiriAddResult } from './siri-add-reminder';
import { telemetry } from './telemetry';

/** Where a Siri request takes the user. `saved`: the reminder Siri just added (Home confirms it). */
export type SiriRoute =
  | { to: 'home'; saved: { title: string; at: number } }
  | { to: 'newReminder'; text: string }
  | { to: 'newNote' }
  | { to: 'notes' };

export type SiriRequestDeps = {
  route: (r: SiriRoute) => void;
  addReminder: (text: string) => Promise<SiriAddResult>;
};

/** Requests handled in this run: native delivery is at-least-once until JS clears them. */
const handled = new Set<string>();

/** Tests only. */
export const resetHandledSiriRequests = () => handled.clear();

const routeFor = async (req: SiriRequest, deps: SiriRequestDeps): Promise<SiriRoute> => {
  switch (req.kind) {
    case 'newNote':
      return { to: 'newNote' };
    case 'openNotes':
      return { to: 'notes' };
    case 'addReminder': {
      const text = req.text?.trim() ?? '';
      if (text === '') return { to: 'newReminder', text: '' };
      const result = await deps.addReminder(text);
      return result.outcome === 'saved'
        ? { to: 'home', saved: { title: result.title, at: result.at } }
        : { to: 'newReminder', text };
    }
  }
};

/**
 * Handles the Siri / Shortcuts requests that opened the app (iOS), oldest first: each Add reminder is saved when it
 * can be, and only the newest request moves the screen. A request is cleared natively once handled; one whose save
 * throws stays queued for the next return to the app. Never throws.
 */
export const applySiriRequests = async (deps: SiriRequestDeps): Promise<void> => {
  const requests = AlarmKit.pendingSiriRequests().filter((r) => !handled.has(r.id));
  let last: SiriRoute | null = null;
  const done: string[] = [];
  for (const req of requests) {
    try {
      last = await routeFor(req, deps);
      handled.add(req.id);
      done.push(req.id);
    } catch (e) {
      telemetry.captureException(e, { op: 'siri.request' });
    }
  }
  if (done.length > 0) AlarmKit.clearSiriRequests(done);
  if (last) deps.route(last);
};
