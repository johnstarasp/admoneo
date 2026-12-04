import type { Language } from '@/i18n';

/** The public site (GitHub Pages, built from site/): English at the root, Greek under el/. */
export const SITE_BASE_URL = 'https://johnstarasp.github.io/admoneo/';
export const PRIVACY_POLICY_URL = `${SITE_BASE_URL}privacy/`;
export const DELETE_ACCOUNT_URL = `${SITE_BASE_URL}delete-account/`;

/** The privacy policy in the app's language. */
export function privacyPolicyUrl(lang: Language): string {
  return lang === 'el' ? `${SITE_BASE_URL}el/privacy/` : PRIVACY_POLICY_URL;
}

/**
 * Google sign-in's web OAuth client (`client_type: 3` in google-services.json): Firebase verifies Google
 * ID tokens minted for it. A public client id, not a secret.
 */
export const GOOGLE_WEB_CLIENT_ID = '131807257690-h1qrvb0u5aqmd83ha9jiobsej04684nu.apps.googleusercontent.com';

/**
 * Owner smoke-test builds (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1` at build time) show test-report rows in
 * Settings → About. Read with the literal `process.env.EXPO_PUBLIC_…` name so Expo inlines it.
 */
export function isDiagnosticsSmokeBuild(): boolean {
  return process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE === '1';
}
