import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { DiagnosticsConsentCard } from '../components/DiagnosticsConsentCard';
import { SignInCard } from '../components/SignInCard';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => ({ lang: 'en', uses24h: true }) }));

const BODY = 'Sign in to keep your reminders and notes safe if you lose or change your phone.';
const actions = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;

describe('SignInCard text size', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    mockFontScale = 1;
  });

  it('shows the explanation at normal text size', async () => {
    await render(wrap(<SignInCard onSignIn={jest.fn()} onDismiss={jest.fn()} />));
    expect(screen.getByText('Back up your reminders')).toBeTruthy();
    expect(screen.getByText(BODY)).toBeTruthy();
  });

  it('hides the explanation at large text but keeps title, Sign in and close pressable', async () => {
    mockFontScale = 2;
    const onSignIn = jest.fn();
    const onDismiss = jest.fn();
    await render(wrap(<SignInCard onSignIn={onSignIn} onDismiss={onDismiss} />));
    expect(screen.queryByText(BODY)).toBeNull();
    expect(screen.getByText('Back up your reminders')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Sign in'));
    await fireEvent.press(screen.getByLabelText('Not now'));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('SignInCard actions placement', () => {
  beforeAll(() => initI18n('en'));
  it('keeps Sign in at the trailing edge at normal text size', async () => {
    mockFontScale = 1;
    await render(wrap(<SignInCard onSignIn={jest.fn()} onDismiss={jest.fn()} />));
    expect(actions('sign-in-actions').justifyContent).toBe('flex-end');
  });
  it('moves Sign in to the leading edge at large text, clear of the + button', async () => {
    mockFontScale = 2;
    await render(wrap(<SignInCard onSignIn={jest.fn()} onDismiss={jest.fn()} />));
    expect(actions('sign-in-actions').justifyContent).toBe('flex-start');
  });
});

describe('DiagnosticsConsentCard text size', () => {
  beforeAll(() => initI18n('en'));
  it('keeps its explanation at large text', async () => {
    mockFontScale = 2;
    await render(wrap(<DiagnosticsConsentCard onAnswer={jest.fn()} />));
    expect(screen.getByText(/Share anonymous usage/)).toBeTruthy();
  });

  it('keeps No and Yes in a trailing row at normal text size', async () => {
    mockFontScale = 1;
    await render(wrap(<DiagnosticsConsentCard onAnswer={jest.fn()} />));
    expect(actions('consent-actions')).toMatchObject({ flexDirection: 'row', justifyContent: 'flex-end' });
  });
  it('stacks No and Yes at the leading edge at large text, clear of the + button', async () => {
    mockFontScale = 2;
    await render(wrap(<DiagnosticsConsentCard onAnswer={jest.fn()} />));
    expect(actions('consent-actions')).toMatchObject({ flexDirection: 'column', alignItems: 'flex-start' });
  });
});
