import { act, render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { clearSiriSaved, showSiriSaved } from '@/services/siri-saved';
import { ThemeProvider } from '@/theme';

import { SavedBanner } from '../components/SavedBanner';
import { SavedBannerContainer } from '../components/SavedBannerContainer';
import { SAVED_BANNER_MS } from '../components/constants';

jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: false }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('SavedBanner', () => {
  beforeAll(() => initI18n('en'));

  it('shows the message as an alert', async () => {
    await render(
      <ThemeProvider preference="light">
        <SavedBanner message="Saved: Call mom · Tomorrow 6:00 PM" bottom={100} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Saved: Call mom · Tomorrow 6:00 PM');
  });

  it('draws nothing without a message', async () => {
    await render(
      <ThemeProvider preference="light">
        <SavedBanner message={null} bottom={100} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('SavedBannerContainer', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 14, 10, 0) }));
  afterEach(() => {
    act(() => clearSiriSaved());
    jest.useRealTimers();
  });

  it('confirms what Siri saved, then hides', async () => {
    await render(
      <ThemeProvider preference="light">
        <SavedBannerContainer />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => showSiriSaved({ title: 'Call mom', at: new Date(2026, 11, 15, 18, 0).getTime() }));
    expect(screen.getByRole('alert')).toHaveTextContent('Saved: Call mom · Tomorrow 6:00 PM');
    await act(async () => jest.advanceTimersByTime(SAVED_BANNER_MS));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
