import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { HistoryRowContainer as HistoryRow } from '../components/HistoryRowContainer';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
let mockLang: 'en' | 'el' = 'en';
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: mockLang, uses24h: true }) }));

const AT = new Date(2026, 11, 3, 18, 30).getTime();
const item: HomeItem = {
  reminder: makeReminder({ title: 'Renew the car insurance before Friday' }),
  occurrence: makeOccurrence({ scheduledAt: AT, fireAt: AT, status: 'missed' }),
};
const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;
const renderRow = () => render(wrap(<HistoryRow item={item} isFirst isLast selecting={false} selected={false} onPress={jest.fn()} onLongPress={jest.fn()} />));

describe('HistoryRow', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
    mockLang = 'en';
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

  describe('a slot on another day than the row sits under (skipped or done ahead of time)', () => {
    const SKIPPED_ON = new Date(2026, 11, 5, 10, 0).getTime();
    const SLOT = new Date(2026, 11, 8, 9, 0).getTime();
    const early: HomeItem = {
      reminder: makeReminder({ title: 'Water the plants' }),
      occurrence: makeOccurrence({ scheduledAt: SLOT, fireAt: SLOT, status: 'skipped', completedAt: SKIPPED_ON }),
    };
    const renderEarly = () => render(wrap(<HistoryRow item={early} isFirst isLast selecting={false} selected={false} onPress={jest.fn()} onLongPress={jest.fn()} />));

    it('EN: shows the slot day beside the time', async () => {
      await renderEarly();
      expect(screen.getByText('Tue, Dec 8')).toBeTruthy();
      expect(screen.getByText('09:00')).toBeTruthy();
      expect(screen.getByLabelText(/^Water the plants, Tue, Dec 8 · 09:00, /)).toBeTruthy();
    });

    it('EL: formats the slot day in Greek', async () => {
      mockLang = 'el';
      await initI18n('el');
      await renderEarly();
      expect(screen.getByText(/^Τρί/)).toBeTruthy();
      expect(screen.getByText(/8 Δεκ/)).toBeTruthy();
      await initI18n('en');
    });

    it('at 2× the day joins the time under the title', async () => {
      mockFontScale = 2;
      await renderEarly();
      expect(screen.getByText(/^Tue, Dec 8 · 09:00 · /)).toBeTruthy();
    });

    it('a row on its own day shows no day', async () => {
      await renderRow();
      expect(screen.queryByText(/Dec/)).toBeNull();
    });
  });
});

describe('HistoryRow while selecting', () => {
  beforeAll(() => initI18n('en'));

  it('is a checkbox with its checked state', async () => {
    await render(wrap(<HistoryRow item={item} isFirst isLast selecting selected onPress={jest.fn()} onLongPress={jest.fn()} />));
    expect(screen.getByRole('checkbox')).toBeChecked();
  });
});
