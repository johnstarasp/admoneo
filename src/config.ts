// TODO(Plan 4): replace with the published GitHub Pages privacy policy URL.
export const PRIVACY_POLICY_URL = 'https://example.invalid/privacy';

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
