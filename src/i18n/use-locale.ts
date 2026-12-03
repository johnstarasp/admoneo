import { useCalendars } from 'expo-localization';
import { useTranslation } from 'react-i18next';

import type { Language } from './index';

/** The active UI language and whether the device uses a 24-hour clock. */
export function useLocale(): { lang: Language; uses24h: boolean } {
  const { i18n } = useTranslation();
  const calendars = useCalendars();
  return {
    lang: i18n.language === 'el' ? 'el' : 'en',
    uses24h: calendars[0]?.uses24hourClock ?? true,
  };
}
