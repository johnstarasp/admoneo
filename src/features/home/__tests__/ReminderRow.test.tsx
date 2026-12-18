import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import * as Reanimated from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { HomeItem } from '@/domain/home';
import { COMPLETE_COMMIT_MS } from '@/components/delight/constants';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { ReminderRowContainer as ReminderRow } from '../components/ReminderRowContainer';

jest.mock('expo-localization', () => ({
  ...jest.requireActual<object>('expo-localization'),
  useCalendars: () => [{ uses24hourClock: true }],
}));

// The gesture itself is native; render the row content and the right actions, plus stand-ins for a
// completed swipe to the right and for opening the right actions with a swipe to the left.
const mockSwipeReset = jest.fn();
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Swipeable = forwardRef<
    unknown,
    {
      children?: React.ReactNode;
      renderRightActions?: () => React.ReactNode;
      onSwipeableWillOpen?: (direction: string) => void;
      onSwipeableOpen?: (direction: string) => void;
    }
  >(function Swipeable(
    { children, renderRightActions, onSwipeableWillOpen, onSwipeableOpen },
    ref,
  ) {
    useImperativeHandle(ref, () => ({ reset: mockSwipeReset, close: jest.fn() }));
    return (
      <View>
        {children}
        {renderRightActions?.()}
        <Pressable testID="swipe-right" onPress={() => onSwipeableWillOpen?.('right')} />
        <Pressable testID="swipe-left" onPress={() => onSwipeableOpen?.('left')} />
      </View>
    );
  });
  return { __esModule: true, default: Swipeable, SwipeDirection: { LEFT: 'left', RIGHT: 'right' } };
});

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const FIRE_AT = new Date(2026, 11, 3, 18, 30).getTime();

function wrap(children: ReactNode) {
  return (
    <GestureHandlerRootView>
      <ThemeProvider preference="light">{children}</ThemeProvider>
    </GestureHandlerRootView>
  );
}

function makeItem(partial: Partial<HomeItem['occurrence']> = {}): HomeItem {
  return {
    reminder: makeReminder({ title: 'Pick up package', schedule: { type: 'once', dueAt: FIRE_AT } }),
    occurrence: makeOccurrence({ id: 'r1@1', scheduledAt: FIRE_AT, fireAt: FIRE_AT, snoozeCount: 2, ...partial }),
  };
}

const handlers = () => ({ onPress: jest.fn(), onDone: jest.fn(), onSnooze: jest.fn(), onDelete: jest.fn() });

const makeSharedValue = Reanimated.useSharedValue;

describe('ReminderRow', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    // Reanimated's mock makes a new shared value each render; the real one is stable (the Done timing relies on it).
    jest
      .spyOn(Reanimated, 'useSharedValue')
      .mockImplementation(((init: unknown) => useState(() => makeSharedValue(init))[0]) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('draws the check on a tap on the circle, then reports Done within ~300 ms, once', async () => {
    jest.useFakeTimers();
    const h = handlers();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...h} />));
    const row = screen.getByLabelText(/Pick up package/);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'markDone' } });
    expect(screen.getByTestId('reminder-row-check-draw', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'markDone' } });
    expect(h.onDone).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(h.onDone).toHaveBeenCalledTimes(1);
    expect(h.onDone).toHaveBeenCalledWith('r1@1', 'row');
  });

  it('with Reduce Motion reports Done at once, with no drawing', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    const h = handlers();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...h} />));
    await fireEvent(screen.getByLabelText(/Pick up package/), 'accessibilityAction', {
      nativeEvent: { actionName: 'markDone' },
    });
    expect(h.onDone).toHaveBeenCalledWith('r1@1', 'row');
    expect(screen.queryByTestId('reminder-row-check-draw', { includeHiddenElements: true })).toBeNull();
  });

  it('renders the title and the snooze count', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));
    expect(screen.getByText('Pick up package')).toBeTruthy();
    expect(screen.getByText(/snoozed 2×/)).toBeTruthy();
  });

  it('has an accessibility label with the title and time', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));
    const row = screen.getByLabelText(/Pick up package/);
    expect(row.props.accessibilityLabel).toContain('18:30');
  });

  it('exposes done and snooze as accessibility actions', async () => {
    jest.useFakeTimers();
    const h = handlers();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...h} />));
    const row = screen.getByLabelText(/Pick up package/);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'markDone' } });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'snooze' } });
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(h.onDone).toHaveBeenCalledWith('r1@1', 'row');
    expect(h.onSnooze).toHaveBeenCalledWith('r1@1', 'row');
  });

  it('tells where done / snooze came from: swipe or row', async () => {
    jest.useFakeTimers();
    const h = handlers();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...h} />));
    await fireEvent.press(screen.getByTestId('swipe-right'));
    await fireEvent.press(screen.getByTestId('swipe-left'));
    await fireEvent.press(screen.getByLabelText('Snooze'));
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(h.onDone).toHaveBeenCalledWith('r1@1', 'swipe');
    expect(h.onSnooze).toHaveBeenCalledWith('r1@1', 'swipe');
  });

  it('keeps Snooze / Delete out of the accessibility tree until the swipe opens them', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));
    // Closed: they sit behind the row, where a tap would open the row instead.
    expect(screen.queryByLabelText('Snooze')).toBeNull();
    expect(screen.queryByLabelText('Delete')).toBeNull();
    await fireEvent.press(screen.getByTestId('swipe-left'));
    expect(screen.getByLabelText('Snooze')).toBeTruthy();
    expect(screen.getByLabelText('Delete')).toBeTruthy();
  });

  it('gives only the open row\'s Snooze / Delete an id (UI tests on Android also see the closed rows\' ones)', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));
    expect(screen.queryByTestId('reminder-row-snooze-open', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('reminder-row-delete-open', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(screen.getByTestId('swipe-left'));
    expect(screen.getByTestId('reminder-row-snooze-open')).toBe(screen.getByLabelText('Snooze'));
    expect(screen.getByTestId('reminder-row-delete-open')).toBe(screen.getByLabelText('Delete'));
  });

  it('does not reset a freshly mounted row: it starts closed', async () => {
    mockSwipeReset.mockClear();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));
    expect(mockSwipeReset).not.toHaveBeenCalled();
  });

  it('closes a recycled row before it is drawn with another occurrence, so it never shows open for a frame', async () => {
    const resetsBeforeDraw: number[] = [];
    const FrameProbe = ({ id }: { id: string }) => {
      useLayoutEffect(() => {
        resetsBeforeDraw.push(mockSwipeReset.mock.calls.length);
      }, [id]);
      return null;
    };
    const row = (id: string) =>
      wrap(
        <>
          <ReminderRow item={makeItem({ id })} isOverdue={false} showDay={false} isLast {...handlers()} />
          <FrameProbe id={id} />
        </>,
      );
    const { rerender } = await render(row('r1@1'));
    const before = mockSwipeReset.mock.calls.length;
    resetsBeforeDraw.length = 0;
    await rerender(row('r1@2'));
    expect(resetsBeforeDraw).toEqual([before + 1]);
  });

  it('marks an overdue row in its accessibility label', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue showDay={false} isLast {...handlers()} />));
    expect(screen.getByLabelText(/Pick up package/).props.accessibilityLabel).toMatch(/overdue/i);
  });

  it('keeps a done row readable: title, meta and a completed label', async () => {
    await render(
      wrap(<ReminderRow item={makeItem({ status: 'done' })} isOverdue={false} showDay={false} isLast {...handlers()} />),
    );
    expect(screen.getByText('Pick up package')).toBeTruthy();
    expect(screen.getByText(/done/)).toBeTruthy();
    const label = screen.getByLabelText(/Pick up package/).props.accessibilityLabel as string;
    expect(label).toMatch(/completed/i);
  });

  describe('large text', () => {
    afterEach(() => {
      mockFontScale = 1;
    });
    const renderRow = () =>
      render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast {...handlers()} />));

    it('at the default size keeps the badges beside the text and the title to 2 lines', async () => {
      await renderRow();
      expect(screen.getByText('Pick up package').props.numberOfLines).toBe(2);
      expect(within(screen.getByTestId('reminder-row-text')).queryByTestId('reminder-row-badges')).toBeNull();
      expect(screen.getByTestId('reminder-row-badges')).toBeTruthy();
      expect(screen.getByText(/snoozed 2×/).props.numberOfLines).toBe(1);
    });

    it('at the default size lets a meta line that carries the day wrap to 2 lines, so the repeat is not cut', async () => {
      await render(wrap(<ReminderRow item={makeItem()} isOverdue showDay isLast {...handlers()} />));
      expect(screen.getByText(/snoozed 2×/).props.numberOfLines).toBe(2);
    });

    it('at 2× gives the title 3 lines and moves time and badges under it', async () => {
      mockFontScale = 2;
      await renderRow();
      expect(screen.getByText('Pick up package').props.numberOfLines).toBe(3);
      const text = screen.getByTestId('reminder-row-text');
      expect(within(text).getByTestId('reminder-row-badges')).toBeTruthy();
      expect(screen.getByText(/snoozed 2×/).props.numberOfLines).toBeUndefined();
    });
  });
});

describe('ReminderRow while selecting', () => {
  beforeAll(() => initI18n('en'));

  it('is a checkbox, a tap selects instead of opening, and the swipe actions are gone', async () => {
    jest.useFakeTimers();
    const h = handlers();
    const onLongPress = jest.fn();
    await render(
      wrap(
        <ReminderRow item={makeItem()} isOverdue={false} showDay={false} isLast selecting selected onLongPress={onLongPress} {...h} />,
      ),
    );
    const row = screen.getByRole('checkbox', { name: /Pick up package/ });
    expect(row).toBeChecked();
    await fireEvent.press(row);
    expect(h.onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('reminder-row-actions', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(screen.getByTestId('swipe-right'));
    await act(async () => jest.advanceTimersByTime(COMPLETE_COMMIT_MS));
    expect(h.onDone).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
