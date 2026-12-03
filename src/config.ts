// TODO(Plan 4): replace with the published GitHub Pages privacy policy URL.
export const PRIVACY_POLICY_URL = 'https://example.invalid/privacy';

/**
 * Owner smoke-test builds (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1` at build time) show test-report rows in
 * Settings → About. Read with the literal `process.env.EXPO_PUBLIC_…` name so Expo inlines it.
 */
export function isDiagnosticsSmokeBuild(): boolean {
  return process.env.EXPO_PUBLIC_DIAGNOSTICS_SMOKE === '1';
}
