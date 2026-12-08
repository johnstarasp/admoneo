import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { NextUpCardContainer as NextUpCard } from '../components/NextUpCardContainer';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));

const AT = Date.now() + 3_600_000;
const item: HomeItem = {
  reminder: makeReminder({ title: 'Renew the car insurance before Friday' }),
  occurrence: makeOccurrence({ id: 'o1', scheduledAt: AT, fireAt: AT }),
};
const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;
const renderCard = () =>
  render(wrap(<NextUpCard item={item} onOpen={jest.fn()} onDone={jest.fn()} onSnooze={jest.fn()} onEdit={jest.fn()} />));
const actionsDirection = () => StyleSheet.flatten(screen.getByTestId('next-up-actions').props.style).flexDirection;

describe('NextUpCard', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('at the default size keeps the buttons in a row and the title to 2 lines', async () => {
    await renderCard();
    expect(actionsDirection()).toBe('row');
    expect(screen.getByText(item.reminder.title).props.numberOfLines).toBe(2);
  });

  it('at 2× stacks the buttons full width and lets the title wrap further', async () => {
    mockFontScale = 2;
    await renderCard();
    expect(actionsDirection()).toBe('column');
    expect(screen.getByText(item.reminder.title).props.numberOfLines).toBe(4);
    expect(screen.getByLabelText('Done')).toBeTruthy();
  });
});
