import { renderHook } from '@testing-library/react-native';

import { DRAG_HANDLE_STRIP_WIDTH } from '../constants';
import { useHandleDragPan } from '../use-handle-drag-pan';

type PanConfig = { config: { hitSlop: unknown } };

describe('useHandleDragPan', () => {
  it('is a pan that only starts in the handle strip along the right edge', async () => {
    const { result } = await renderHook(() => useHandleDragPan());
    expect((result.current as unknown as PanConfig).config.hitSlop).toEqual({ right: 0, width: DRAG_HANDLE_STRIP_WIDTH });
  });

  it('keeps the same gesture across renders, and gives each list its own', async () => {
    const a = await renderHook(() => useHandleDragPan());
    const first = a.result.current;
    await a.rerender({});
    expect(a.result.current).toBe(first);
    const b = await renderHook(() => useHandleDragPan());
    expect(b.result.current).not.toBe(first);
  });
});
