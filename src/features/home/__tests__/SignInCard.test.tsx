import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import {
  CONSENT_ANSWER_LINES_LARGE,
  CONSENT_ANSWER_MIN_SCALE,
  CONSENT_TEXT_SCALE_CAP_LARGE,
} from '../components/constants';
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
  const answer = (label: string) => screen.getByText(label);

  it('shows the full explanation at normal text size, with No and Yes in a trailing row', async () => {
    mockFontScale = 1;
    await render(wrap(<DiagnosticsConsentCard onAnswer={jest.fn()} />));
    expect(screen.getByText(en.consent.body)).toBeTruthy();
    expect(screen.queryByText(en.consent.bodyShort)).toBeNull();
    expect(actions('consent-actions')).toMatchObject({ flexDirection: 'row', justifyContent: 'flex-end' });
    expect(answer(en.consent.yes).props.adjustsFontSizeToFit).toBeFalsy();
    expect(screen.getByText(en.consent.title).props.maxFontSizeMultiplier).toBe(TEXT_SCALE_CAPS.headline);
  });

  it('large text: a compact card - the short explanation, texts capped lower, the answers side by side', async () => {
    mockFontScale = 2;
    const onAnswer = jest.fn();
    await render(wrap(<DiagnosticsConsentCard onAnswer={onAnswer} />));
    // Still says what is shared, what never is, and where to change it.
    expect(screen.getByText(en.consent.bodyShort)).toBeTruthy();
    expect(screen.queryByText(en.consent.body)).toBeNull();
    expect(screen.getByText(en.consent.title).props.maxFontSizeMultiplier).toBe(CONSENT_TEXT_SCALE_CAP_LARGE);
    expect(screen.getByText(en.consent.bodyShort).props.maxFontSizeMultiplier).toBe(CONSENT_TEXT_SCALE_CAP_LARGE);
    expect(actions('consent-actions').flexDirection).toBe('row');
    for (const label of [en.consent.no, en.consent.yes]) {
      expect(StyleSheet.flatten(screen.getByRole('button', { name: label }).props.style).flex).toBe(1);
      expect(answer(label).props).toMatchObject({
        numberOfLines: CONSENT_ANSWER_LINES_LARGE,
        adjustsFontSizeToFit: true,
        minimumFontScale: CONSENT_ANSWER_MIN_SCALE,
        maxFontSizeMultiplier: CONSENT_TEXT_SCALE_CAP_LARGE,
      });
    }
    await fireEvent.press(screen.getByRole('button', { name: en.consent.no }));
    expect(onAnswer).toHaveBeenLastCalledWith(false);
    await fireEvent.press(screen.getByRole('button', { name: en.consent.yes }));
    expect(onAnswer).toHaveBeenLastCalledWith(true);
  });
});
