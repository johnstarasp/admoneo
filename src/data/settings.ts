import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { LanguagePreference } from '@/i18n';
import type { AlertMode, SnoozeMinutes } from '@/domain/types';
import type { ThemePreference } from '@/theme';
import { PALETTE_NAMES, type PaletteName } from '@/theme/palette';


/** GDPR opt-in for anonymous crash reports + usage analytics; 'unknown' (never asked) means off. */
export type DiagnosticsConsent = 'unknown' | 'granted' | 'denied';

/** Home's sign-in card: how often it was dismissed, and when last (ms). */
export type SignInNudgeState = { dismissCount: number; lastDismissedAt: number | null };

export type Settings = {
  theme: ThemePreference;
  /** Accent colour palette; periwinkle is the default. */
  palette: PaletteName;
  language: LanguagePreference;
  defaultAlertMode: AlertMode;
  defaultSnoozeMinutes: SnoozeMinutes;
  lastAlertMode: AlertMode | null;
  diagnosticsConsent: DiagnosticsConsent;
  signInNudge: SignInNudgeState;
};

const KEY = 'settings.v1';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  palette: 'periwinkle',
  language: 'system',
  defaultAlertMode: 'alarm',
  defaultSnoozeMinutes: 10,
  lastAlertMode: null,
  diagnosticsConsent: 'unknown',
  signInNudge: { dismissCount: 0, lastDismissedAt: null },
};

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];
const LANGUAGES: readonly LanguagePreference[] = ['system', 'en', 'el'];
const ALERT_MODES: readonly AlertMode[] = ['alarm', 'notification', 'both'];
const SNOOZES: readonly SnoozeMinutes[] = [5, 10, 15, 30];
const CONSENTS: readonly DiagnosticsConsent[] = ['unknown', 'granted', 'denied'];

function pick<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}

function parseSignInNudge(value: unknown): SignInNudgeState {
  if (typeof value !== 'object' || value === null) return DEFAULT_SETTINGS.signInNudge;
  const { dismissCount, lastDismissedAt } = value as Record<string, unknown>;
  const countOk = typeof dismissCount === 'number' && Number.isInteger(dismissCount) && dismissCount >= 0;
  const atOk = lastDismissedAt === null || (typeof lastDismissedAt === 'number' && Number.isFinite(lastDismissedAt));
  return countOk && atOk ? { dismissCount, lastDismissedAt } : DEFAULT_SETTINGS.signInNudge;
}

function parse(raw: string | null): Settings {
  if (raw === null) return DEFAULT_SETTINGS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_SETTINGS; // corrupt store -> defaults
  }
  if (typeof data !== 'object' || data === null) return DEFAULT_SETTINGS;
  const d = data as Record<string, unknown>;
  const d0 = DEFAULT_SETTINGS;
  return {
    theme: pick(THEMES, d.theme, d0.theme),
    palette: pick(PALETTE_NAMES, d.palette, d0.palette),
    language: pick(LANGUAGES, d.language, d0.language),
    defaultAlertMode: pick(ALERT_MODES, d.defaultAlertMode, d0.defaultAlertMode),
    defaultSnoozeMinutes: pick(SNOOZES, d.defaultSnoozeMinutes, d0.defaultSnoozeMinutes),
    lastAlertMode: d.lastAlertMode === null ? null : pick<AlertMode | null>(ALERT_MODES, d.lastAlertMode, null),
    diagnosticsConsent: pick(CONSENTS, d.diagnosticsConsent, d0.diagnosticsConsent),
    signInNudge: parseSignInNudge(d.signInNudge),
  };
}

let cache: Settings | null = null;

export function getSettings(): Settings {
  if (cache === null) cache = parse(Storage.getItemSync(KEY));
  return cache;
}

export function updateSettings(patch: Partial<Settings>): void {
  // Re-read storage so external/corrupt changes are normalised before merging.
  const next = { ...parse(Storage.getItemSync(KEY)), ...patch };
  Storage.setItemSync(KEY, JSON.stringify(next));
  cache = parse(JSON.stringify(next));
  emit();
}

const listeners = new Set<() => void>();
function emit(): void {
  for (const l of [...listeners]) l();
}
function subscribeSettings(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}
