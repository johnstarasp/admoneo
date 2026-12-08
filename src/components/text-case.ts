import type { Language } from '@/i18n';

/**
 * Locale-aware uppercase for the overline variant. Greek capitals carry no tonos (acute), but keep
 * the dialytika (ΐ → Ϊ), which `toLocaleUpperCase('el')` alone gets inconsistent across engines.
 */
export function uppercase(text: string, lang: Language): string {
  const upper = text.toLocaleUpperCase(lang);
  if (lang !== 'el') return upper;
  return upper
    .normalize('NFD')
    .replace(/\u0301/g, '')
    .normalize('NFC');
}
