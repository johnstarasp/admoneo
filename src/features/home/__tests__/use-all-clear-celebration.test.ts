import { act, renderHook } from '@testing-library/react-native';

import { ALL_CLEAR_WINDOW_MS } from '../components/constants';
import { useAllClearCelebration } from '../use-all-clear-celebration';

type Props = { openToday: number; isFocused: boolean };
const renderCelebration = (props: Props) =>
  renderHook((p: Props) => useAllClearCelebration(p.openToday, p.isFocused), { initialProps: props });

describe('useAllClearCelebration', () => {
  let now = 1_000_000;
  beforeEach(() => jest.spyOn(Date, 'now').mockImplementation(() => now));
  afterEach(() => jest.restoreAllMocks());

  it('celebrates when a Done on Home clears the last open reminder of today, once', async () => {
    const { result, rerender } = await renderCelebration({ openToday: 1, isFocused: true });
    expect(result.current.runKey).toBe(0);
    await act(async () => result.current.noteDone());
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(1);
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(1);
  });

  it('never on opening the app with nothing left', async () => {
    const { result, rerender } = await renderCelebration({ openToday: 0, isFocused: true });
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(0);
  });

  it('not when the count drops without a Done (delete, a new day) or long after one', async () => {
    const { result, rerender } = await renderCelebration({ openToday: 1, isFocused: true });
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(0);
    await rerender({ openToday: 1, isFocused: true });
    await act(async () => result.current.noteDone());
    now += ALL_CLEAR_WINDOW_MS + 1;
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(0);
  });

  it('not while Home is not focused', async () => {
    const { result, rerender } = await renderCelebration({ openToday: 1, isFocused: false });
    await act(async () => result.current.noteDone());
    await rerender({ openToday: 0, isFocused: false });
    expect(result.current.runKey).toBe(0);
  });

  it('again on the next transition to clear', async () => {
    const { result, rerender } = await renderCelebration({ openToday: 1, isFocused: true });
    await act(async () => result.current.noteDone());
    await rerender({ openToday: 0, isFocused: true });
    await rerender({ openToday: 1, isFocused: true });
    await act(async () => result.current.noteDone());
    await rerender({ openToday: 0, isFocused: true });
    expect(result.current.runKey).toBe(2);
  });
});
