import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, BackHandler } from 'react-native';

import { haptics } from '@/features/shared/haptics';
import { useSelection } from '@/features/shared/selection/use-selection';
import { initI18n } from '@/i18n';

jest.mock('@/features/shared/haptics', () => ({ haptics: { light: jest.fn(), success: jest.fn() } }));

beforeAll(() => initI18n('en'));

const render = (ids: readonly string[]) =>
  renderHook(({ visible }: { visible: readonly string[] }) => useSelection(visible), { initialProps: { visible: ids } });

describe('useSelection', () => {
  it('start(id) enters with that id selected and plays a light tick', async () => {
    const { result } = await render(['a', 'b']);
    expect(result.current.active).toBe(false);
    await act(async () => result.current.start('a'));
    expect(result.current.active).toBe(true);
    expect(result.current.count).toBe(1);
    expect(result.current.selected.has('a')).toBe(true);
    expect(haptics.light).toHaveBeenCalled();
  });

  it('toggle adds and removes', async () => {
    const { result } = await render(['a', 'b']);
    await act(async () => result.current.start());
    await act(async () => result.current.toggle('b'));
    expect(result.current.count).toBe(1);
    await act(async () => result.current.toggle('b'));
    expect(result.current.count).toBe(0);
    expect(result.current.active).toBe(true);
  });

  it('setMany selects and clears a group; allSelected follows the visible ids', async () => {
    const { result } = await render(['a', 'b', 'c']);
    await act(async () => result.current.start());
    await act(async () => result.current.setMany(['a', 'b'], true));
    expect(result.current.allSelected).toBe(false);
    await act(async () => result.current.setMany(['c'], true));
    expect(result.current.allSelected).toBe(true);
    await act(async () => result.current.setMany(['a', 'c'], false));
    expect([...result.current.selected]).toEqual(['b']);
  });

  it('allSelected is false when nothing is visible', async () => {
    const { result } = await render([]);
    await act(async () => result.current.start());
    expect(result.current.allSelected).toBe(false);
  });

  it('drops ids that leave the list', async () => {
    const { result, rerender } = await render(['a', 'b']);
    await act(async () => result.current.start('a'));
    await act(async () => result.current.toggle('b'));
    await rerender({ visible: ['b'] });
    expect(result.current.count).toBe(1);
    expect(result.current.selected.has('a')).toBe(false);
  });

  it('exit clears and leaves the mode', async () => {
    const { result } = await render(['a']);
    await act(async () => result.current.start('a'));
    await act(async () => result.current.exit());
    expect(result.current.active).toBe(false);
    expect(result.current.count).toBe(0);
  });

  it('announces the count when it changes while active', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const { result } = await render(['a', 'b']);
    await act(async () => result.current.start('a'));
    await act(async () => result.current.toggle('b'));
    expect(announce).toHaveBeenLastCalledWith('2 selected');
  });

  it('the app going to the background ends selection', async () => {
    const spy = jest.spyOn(AppState, 'addEventListener');
    const { result } = await render(['a']);
    await act(async () => result.current.start('a'));
    const listener = spy.mock.calls[spy.mock.calls.length - 1][1] as (s: string) => void;
    await act(async () => listener('background'));
    expect(result.current.active).toBe(false);
  });

  it('Android back ends selection and is consumed', async () => {
    const spy = jest.spyOn(BackHandler, 'addEventListener');
    const { result } = await render(['a']);
    await act(async () => result.current.start('a'));
    const handler = spy.mock.calls[spy.mock.calls.length - 1][1] as () => boolean;
    let consumed = false;
    await act(async () => {
      consumed = handler();
    });
    expect(consumed).toBe(true);
    expect(result.current.active).toBe(false);
  });
});
