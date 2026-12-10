import { act, renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { useSheetChoice } from '../use-sheet-choice';

describe('useSheetChoice', () => {
  afterEach(() => jest.restoreAllMocks());

  it('opens for a target and keeps showing it while it closes', async () => {
    const { result } = await renderHook(() => useSheetChoice<string>());
    expect(result.current.visible).toBe(false);
    expect(result.current.target).toBeNull();
    await act(async () => result.current.open('n1'));
    expect(result.current).toMatchObject({ visible: true, target: 'n1' });
    await act(async () => result.current.close());
    expect(result.current).toMatchObject({ visible: false, target: 'n1' });
  });

  it('a choice closes the sheet and runs once the sheet has gone, only once', async () => {
    const run = jest.fn();
    const { result } = await renderHook(() => useSheetChoice<string>());
    await act(async () => result.current.open('n1'));
    await act(async () => result.current.choose(run));
    expect(result.current.visible).toBe(false);
    expect(run).not.toHaveBeenCalled();
    await act(async () => result.current.onDismiss());
    expect(run).toHaveBeenCalledTimes(1);
    await act(async () => result.current.onDismiss());
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('a plain close runs nothing', async () => {
    const run = jest.fn();
    const { result } = await renderHook(() => useSheetChoice<string>());
    await act(async () => result.current.open('n1'));
    await act(async () => result.current.choose(run));
    await act(async () => result.current.open('n2'));
    await act(async () => result.current.close());
    await act(async () => result.current.onDismiss());
    expect(run).not.toHaveBeenCalled();
  });

  it('Android too waits until the sheet has gone (the sheet reports it once its panel is down)', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const run = jest.fn();
    const { result } = await renderHook(() => useSheetChoice<string>());
    await act(async () => result.current.open('n1'));
    await act(async () => result.current.choose(run));
    expect(result.current.visible).toBe(false);
    expect(run).not.toHaveBeenCalled();
    await act(async () => result.current.onDismiss());
    expect(run).toHaveBeenCalledTimes(1);
  });
});
