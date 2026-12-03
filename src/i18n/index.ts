import { changeLanguage, use as registerPlugin } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import el from './locales/el.json';

export type LanguagePreference = 'system' | 'en' | 'el';
export type Language = 'en' | 'el';

export function resolveLanguage(
  pref: LanguagePreference,
  deviceLanguageCode: string | null,
): Language {
  if (pref === 'en' || pref === 'el') return pref;
  return deviceLanguageCode === 'el' ? 'el' : 'en';
}

function resolveFromDevice(pref: LanguagePreference): Language {
  return resolveLanguage(pref, getLocales()[0]?.languageCode ?? null);
}

export function initI18n(pref: LanguagePreference): void {
  void registerPlugin(initReactI18next).init({
    resources: { en: { translation: en }, el: { translation: el } },
    lng: resolveFromDevice(pref),
    fallbackLng: 'en',
    initAsync: false,
    interpolation: { escapeValue: false },
  });
}

export function setLanguage(pref: LanguagePreference): void {
  void changeLanguage(resolveFromDevice(pref));
}

export function useT() {
  return useTranslation().t;
}
