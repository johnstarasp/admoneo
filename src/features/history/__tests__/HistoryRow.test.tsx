import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HistoryRow } from '../components/HistoryRow';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));

const AT = new Date(2026, 11, 3, 18, 30).getTime();
const item: HomeItem = {
  reminder: makeReminder({ title: 'Renew the car insurance before Friday' }),
  occurrence: makeOccurrence({ scheduledAt: AT, fireAt: AT, status: 'missed' }),
};
const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;
const renderRow = () => render(wrap(<HistoryRow item={item} isFirst isLast onPress={jest.fn()} />));

describe('HistoryRow', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('at the default size gives the title 2 lines (as on Home, a long title is not cut on a small phone) and the time on the right', async () => {
    await renderRow();
    expect(screen.getByText(item.reminder.title).props.numberOfLines).toBe(2);
    expect(screen.getByText('18:30')).toBeTruthy(); // its own text, beside the title column
  });

  it('at 2× gives the title 3 lines and moves the time under it', async () => {
    mockFontScale = 2;
    await renderRow();
    expect(screen.getByText(item.reminder.title).props.numberOfLines).toBe(3);
    expect(screen.queryByText('18:30')).toBeNull();
    expect(screen.getByText(/^18:30 · /)).toBeTruthy();
  });

  it('keeps the full accessibility label at any size', async () => {
    mockFontScale = 2;
    await renderRow();
    expect(screen.getByLabelText(`${item.reminder.title}, 18:30, Missed`)).toBeTruthy();
  });
});
