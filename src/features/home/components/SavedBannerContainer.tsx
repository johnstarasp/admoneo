import { useEffect, useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { clearSiriSaved, getSiriSaved, subscribeSiriSaved } from '@/services/siri-saved';
import { space } from '@/theme';
import { whenLabel } from '@/widgets/widget-props';

import { ADD_BUTTON_SIZE, SAVED_BANNER_MS } from './constants';
import { SavedBanner } from './SavedBanner';

/** Shows what Siri just saved for a few seconds, above the Add button. */
export const SavedBannerContainer = () => {
  const saved = useSyncExternalStore(subscribeSiriSaved, getSiriSaved);
  const t = useT();
  const { lang, uses24h } = useLocale();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (saved === null) return;
    const timer = setTimeout(clearSiriSaved, SAVED_BANNER_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  const message =
    saved === null
      ? null
      : t('siri.saved', { title: saved.title, when: whenLabel(saved.at, Date.now(), { t, lang, uses24h }) });
  return <SavedBanner message={message} bottom={insets.bottom + space.lg + ADD_BUTTON_SIZE + space.md} />;
};
