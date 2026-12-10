import { renderHook } from '@testing-library/react-native';

import { useSwipeGroup } from '../use-swipe-group';

const row = () => ({ close: jest.fn(), openLeft: jest.fn(), openRight: jest.fn(), reset: jest.fn() });

describe('useSwipeGroup', () => {
  it('keeps one row open: opening another closes the first', async () => {
    const { result } = await renderHook(() => useSwipeGroup());
    const a = row();
    const b = row();
    result.current.willOpen(a);
    expect(a.close).not.toHaveBeenCalled();
    result.current.willOpen(b);
    expect(a.close).toHaveBeenCalledTimes(1);
    expect(b.close).not.toHaveBeenCalled();
  });

  it('closes the open row on scroll, once', async () => {
    const { result } = await renderHook(() => useSwipeGroup());
    const a = row();
    result.current.willOpen(a);
    result.current.closeOpen();
    result.current.closeOpen();
    expect(a.close).toHaveBeenCalledTimes(1);
  });

  it('forgets a row that closed by itself', async () => {
    const { result } = await renderHook(() => useSwipeGroup());
    const a = row();
    result.current.willOpen(a);
    result.current.closed(a);
    result.current.closeOpen();
    expect(a.close).not.toHaveBeenCalled();
  });

  it('reopening the same row does not close it', async () => {
    const { result } = await renderHook(() => useSwipeGroup());
    const a = row();
    result.current.willOpen(a);
    result.current.willOpen(a);
    expect(a.close).not.toHaveBeenCalled();
  });

  it('keeps one identity across renders', async () => {
    const { result, rerender } = await renderHook(() => useSwipeGroup());
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
  });
});
