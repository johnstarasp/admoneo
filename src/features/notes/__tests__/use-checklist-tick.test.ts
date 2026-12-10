import { act, renderHook } from '@testing-library/react-native';

import type { ChecklistItem } from '@/domain/notes';
import { haptics } from '@/features/shared/haptics';

import { useChecklistTick } from '../use-checklist-tick';

const item = (id: string, done = false): ChecklistItem => ({ id, text: id, done });

describe('useChecklistTick', () => {
  beforeEach(() => jest.spyOn(haptics, 'success').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('toggles, and marks the ticked item so its strike-through sweeps in', async () => {
    const toggleItem = jest.fn();
    const { result } = await renderHook(() => useChecklistTick([item('a'), item('b')], toggleItem));
    await act(async () => result.current.toggle('a'));
    expect(toggleItem).toHaveBeenCalledWith('a');
    expect(result.current.tickedId).toBe('a');
    expect(result.current.pulseKey).toBe(0);
    expect(haptics.success).not.toHaveBeenCalled();
  });

  it('ticking the last open item pulses and plays the success haptic', async () => {
    const toggleItem = jest.fn();
    const { result } = await renderHook(() => useChecklistTick([item('a'), item('b', true)], toggleItem));
    await act(async () => result.current.toggle('a'));
    expect(result.current.pulseKey).toBe(1);
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });

  it('an untick neither sweeps nor pulses', async () => {
    const toggleItem = jest.fn();
    const { result } = await renderHook(() => useChecklistTick([item('a'), item('b', true)], toggleItem));
    await act(async () => result.current.toggle('b'));
    expect(toggleItem).toHaveBeenCalledWith('b');
    expect(result.current.tickedId).toBeNull();
    expect(result.current.pulseKey).toBe(0);
  });
});

describe('useChecklistTick stability', () => {
  it('keeps toggle the same while items change (typing re-renders one item only)', async () => {
    const toggleItem = jest.fn();
    const { result, rerender } = await renderHook((p: { items: ChecklistItem[] }) => useChecklistTick(p.items, toggleItem), {
      initialProps: { items: [item('a'), item('b')] },
    });
    const first = result.current.toggle;
    await rerender({ items: [{ ...item('a'), text: 'ab' }, item('b')] });
    expect(result.current.toggle).toBe(first);
  });
});
