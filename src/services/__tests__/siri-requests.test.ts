import * as AlarmKit from '@modules/alarm-kit';

import { applySiriRequests, resetHandledSiriRequests, type SiriRequestDeps } from '../siri-requests';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({ pendingSiriRequests: jest.fn(() => []), clearSiriRequests: jest.fn() }));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const pending = jest.mocked(AlarmKit.pendingSiriRequests);
const clear = jest.mocked(AlarmKit.clearSiriRequests);

const deps = (over: Partial<SiriRequestDeps> = {}): SiriRequestDeps => ({
  route: jest.fn(),
  addReminder: jest.fn(async () => ({ outcome: 'saved' as const, title: 'Call mom', at: 99 })),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  resetHandledSiriRequests();
});

describe('applySiriRequests', () => {
  it('opens a new note, and Notes', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'newNote', at: 1 }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledWith({ to: 'newNote' });
    expect(clear).toHaveBeenCalledWith(['a']);

    pending.mockReturnValueOnce([{ id: 'b', kind: 'openNotes', at: 2 }]);
    await applySiriRequests(d);
    expect(d.route).toHaveBeenLastCalledWith({ to: 'notes' });
  });

  it('shows Home with what was saved', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: 1 }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).toHaveBeenCalledWith('Call mom tomorrow at 6');
    expect(d.route).toHaveBeenCalledWith({ to: 'home', saved: { title: 'Call mom', at: 99 } });
  });

  it('opens New reminder filled in when it could not save', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Buy milk', at: 1 }]);
    const d = deps({ addReminder: jest.fn(async () => ({ outcome: 'needsSheet' as const })) });
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledWith({ to: 'newReminder', text: 'Buy milk' });
  });

  it('opens an empty New reminder when Siri passed no text', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', at: 1 }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).not.toHaveBeenCalled();
    expect(d.route).toHaveBeenCalledWith({ to: 'newReminder', text: '' });
  });

  it('handles a request once even if native hands it over again', async () => {
    const req = { id: 'a', kind: 'newNote' as const, at: 1 };
    pending.mockReturnValueOnce([req]).mockReturnValueOnce([req]);
    const d = deps();
    await applySiriRequests(d);
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledTimes(1);
  });

  it('routes only the newest request, saving the older reminders it can', async () => {
    pending.mockReturnValueOnce([
      { id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: 1 },
      { id: 'b', kind: 'openNotes', at: 2 },
    ]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).toHaveBeenCalledTimes(1);
    expect(d.route).toHaveBeenCalledTimes(1);
    expect(d.route).toHaveBeenCalledWith({ to: 'notes' });
    expect(clear).toHaveBeenCalledWith(['a', 'b']);
  });

  it('keeps a request queued when saving throws, and reports it', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: 1 }]);
    const d = deps({ addReminder: jest.fn(async () => Promise.reject(new Error('db'))) });
    await applySiriRequests(d);
    expect(clear).not.toHaveBeenCalled();
    expect(d.route).not.toHaveBeenCalled();
    expect(telemetry.captureException).toHaveBeenCalled();
  });
});
