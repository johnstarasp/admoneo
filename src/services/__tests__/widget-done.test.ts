import * as AlarmKit from '@modules/alarm-kit';

import { analytics } from '../analytics';
import { telemetry } from '../telemetry';
import { applyWidgetDone, widgetDoneKey } from '../widget-done';

jest.mock('@modules/alarm-kit', () => ({
  pendingWidgetDone: jest.fn(() => []),
  clearWidgetDone: jest.fn(),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);
const tap = (occurrenceId: string, at = 1_000) => ({ occurrenceId, at });

beforeEach(() => jest.clearAllMocks());

describe('applyWidgetDone', () => {
  it('marks each tapped occurrence done once, keyed by the tap, then forgets it natively', async () => {
    K.pendingWidgetDone.mockReturnValue([tap('a@1'), tap('b@2', 2_000)]);
    const markDone = jest.fn(() => Promise.resolve('done' as const));
    expect(await applyWidgetDone({ markDone })).toBe(2);
    expect(markDone.mock.calls).toEqual([
      ['a@1', { actionKey: 'widget:a@1:1000' }],
      ['b@2', { actionKey: 'widget:b@2:2000' }],
    ]);
    expect(K.clearWidgetDone.mock.calls).toEqual([[['a@1']], [['b@2']]]);
    // No ids or titles in analytics: only where it came from.
    expect(analytics.event).toHaveBeenCalledWith('reminder_done', { source: 'widget' });
  });

  it('forgets a tap already applied (a retry after a crash) without counting it again', async () => {
    K.pendingWidgetDone.mockReturnValue([tap('a@1')]);
    const markDone = jest.fn(() => Promise.resolve('duplicate' as const));
    expect(await applyWidgetDone({ markDone })).toBe(0);
    expect(K.clearWidgetDone).toHaveBeenCalledWith(['a@1']);
    expect(analytics.event).not.toHaveBeenCalled();
  });

  it('keeps a tap that failed to apply, for the next drain, and never throws', async () => {
    K.pendingWidgetDone.mockReturnValue([tap('a@1'), tap('b@2')]);
    const markDone = jest
      .fn<Promise<'done'>, [string, { actionKey?: string }]>()
      .mockRejectedValueOnce(new Error('db busy'))
      .mockResolvedValueOnce('done');
    expect(await applyWidgetDone({ markDone })).toBe(1);
    expect(K.clearWidgetDone.mock.calls).toEqual([[['b@2']]]);
    expect(telemetry.captureException).toHaveBeenCalledWith(expect.any(Error), { op: 'widget.done' });
  });

  it('has a key per tap', () => {
    expect(widgetDoneKey(tap('r1@5', 7))).toBe('widget:r1@5:7');
  });
});
