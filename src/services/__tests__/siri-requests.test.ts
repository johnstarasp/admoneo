import * as AlarmKit from '@modules/alarm-kit';

import { SIRI_REQUEST_FRESH_MS } from '../constants';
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
    pending.mockReturnValueOnce([{ id: 'a', kind: 'newNote', at: Date.now() }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledWith({ to: 'newNote' });
    expect(clear).toHaveBeenCalledWith(['a']);

    pending.mockReturnValueOnce([{ id: 'b', kind: 'openNotes', at: Date.now() + 1 }]);
    await applySiriRequests(d);
    expect(d.route).toHaveBeenLastCalledWith({ to: 'notes' });
  });

  it('shows Home with what was saved', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: Date.now() }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).toHaveBeenCalledWith('Call mom tomorrow at 6', expect.any(Number));
    expect(d.route).toHaveBeenCalledWith({ to: 'home', saved: { title: 'Call mom', at: 99 } });
  });

  it('opens New reminder filled in when it could not save', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Buy milk', at: Date.now() }]);
    const d = deps({ addReminder: jest.fn(async () => ({ outcome: 'needsSheet' as const })) });
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledWith({ to: 'newReminder', text: 'Buy milk' });
  });

  it('opens an empty New reminder when Siri passed no text', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', at: Date.now() }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).not.toHaveBeenCalled();
    expect(d.route).toHaveBeenCalledWith({ to: 'newReminder', text: '' });
  });

  it('handles a request once even if native hands it over again', async () => {
    const req = { id: 'a', kind: 'newNote' as const, at: Date.now() };
    pending.mockReturnValueOnce([req]).mockReturnValueOnce([req]);
    const d = deps();
    await applySiriRequests(d);
    await applySiriRequests(d);
    expect(d.route).toHaveBeenCalledTimes(1);
  });

  it('routes only the newest request, saving the older reminders it can', async () => {
    pending.mockReturnValueOnce([
      { id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: Date.now() },
      { id: 'b', kind: 'openNotes', at: Date.now() + 1 },
    ]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).toHaveBeenCalledTimes(1);
    expect(d.route).toHaveBeenCalledTimes(1);
    expect(d.route).toHaveBeenCalledWith({ to: 'notes' });
    expect(clear).toHaveBeenCalledWith(['a', 'b']);
  });

  it('saves once when two activations handle the same request at the same time', async () => {
    const req = { id: 'a', kind: 'addReminder' as const, text: 'Call mom tomorrow at 6', at: Date.now() };
    pending.mockReturnValue([req]);
    let release: () => void = () => undefined;
    const addReminder = jest.fn(
      () => new Promise<{ outcome: 'saved'; title: string; at: number }>((r) => (release = () => r({ outcome: 'saved', title: 'Call mom', at: 99 }))),
    );
    const d = deps({ addReminder });
    const first = applySiriRequests(d);
    const second = applySiriRequests(d);
    release();
    await Promise.all([first, second]);
    expect(addReminder).toHaveBeenCalledTimes(1);
    pending.mockReset();
    pending.mockReturnValue([]);
  });

  it('reads the text against the time it was said', async () => {
    const at = Date.now() - 60_000;
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).toHaveBeenCalledWith('Call mom tomorrow at 6', at);
  });

  it('opens a request that waited too long filled in, instead of saving it', async () => {
    const at = Date.now() - SIRI_REQUEST_FRESH_MS - 1;
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.addReminder).not.toHaveBeenCalled();
    expect(d.route).toHaveBeenCalledWith({ to: 'newReminder', text: 'Call mom tomorrow at 6' });
  });

  it('drops an old New note or Open notes instead of moving the screen later', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'openNotes', at: Date.now() - SIRI_REQUEST_FRESH_MS - 1 }]);
    const d = deps();
    await applySiriRequests(d);
    expect(d.route).not.toHaveBeenCalled();
    expect(clear).toHaveBeenCalledWith(['a']);
  });

  it('keeps a request queued when saving throws, and reports it', async () => {
    pending.mockReturnValueOnce([{ id: 'a', kind: 'addReminder', text: 'Call mom tomorrow at 6', at: Date.now() }]);
    const d = deps({ addReminder: jest.fn(async () => Promise.reject(new Error('db'))) });
    await applySiriRequests(d);
    expect(clear).not.toHaveBeenCalled();
    expect(d.route).not.toHaveBeenCalled();
    expect(telemetry.captureException).toHaveBeenCalled();
  });
});
