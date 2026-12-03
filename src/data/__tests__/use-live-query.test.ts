import { act, renderHook, waitFor } from '@testing-library/react-native';

import { notifyChanged } from '../changes';
import { useLiveQuery } from '../use-live-query';

jest.mock('@/services/telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

describe('useLiveQuery', () => {
  it('exposes a failed load as error, and clears it on the next successful load', async () => {
    const load = jest.fn<Promise<number>, []>().mockRejectedValueOnce(new Error('db')).mockResolvedValue(7);
    const { result } = await renderHook(() => useLiveQuery(load));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.data).toBeUndefined();
    await act(async () => {
      notifyChanged();
    });
    await waitFor(() => expect(result.current.data).toBe(7));
    expect(result.current.error).toBeNull();
  });
});
