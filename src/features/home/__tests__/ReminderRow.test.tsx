import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { ReminderRow } from '../components/ReminderRow';

jest.mock('expo-localization', () => ({
  ...jest.requireActual<object>('expo-localization'),
  useCalendars: () => [{ uses24hourClock: true }],
}));

// The gesture itself is native; render the row content without the swipe container.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { forwardRef } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Swipeable = forwardRef<unknown, { children?: React.ReactNode }>(function Swipeable({ children }, _ref) {
    return <View>{children}</View>;
  });
  return { __esModule: true, default: Swipeable, SwipeDirection: { LEFT: 'left', RIGHT: 'right' } };
});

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

describe('ReminderRow', () => {
  beforeAll(() => initI18n('en'));

  it('renders the title and the snooze count', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isFirst isLast {...handlers()} />));
    expect(screen.getByText('Pick up package')).toBeTruthy();
    expect(screen.getByText(/snoozed 2×/)).toBeTruthy();
  });

  it('has an accessibility label with the title and time', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isFirst isLast {...handlers()} />));
    const row = screen.getByLabelText(/Pick up package/);
    expect(row.props.accessibilityLabel).toContain('18:30');
  });

  it('exposes done and snooze as accessibility actions', async () => {
    const h = handlers();
    await render(wrap(<ReminderRow item={makeItem()} isOverdue={false} showDay={false} isFirst isLast {...h} />));
    const row = screen.getByLabelText(/Pick up package/);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'markDone' } });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'snooze' } });
    expect(h.onDone).toHaveBeenCalledWith('r1@1');
    expect(h.onSnooze).toHaveBeenCalledWith('r1@1');
  });

  it('marks an overdue row in its accessibility label', async () => {
    await render(wrap(<ReminderRow item={makeItem()} isOverdue showDay={false} isFirst isLast {...handlers()} />));
    expect(screen.getByLabelText(/Pick up package/).props.accessibilityLabel).toMatch(/overdue/i);
  });
});
