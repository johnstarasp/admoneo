/** Launch animation variants under evaluation (prototype): A logo reveal, B hand-off to header, C quiet fade. */
export type LaunchVariant = 'A' | 'B' | 'C';

export const DEFAULT_LAUNCH_VARIANT: LaunchVariant = 'C';

export function parseLaunchVariant(value: string | undefined): LaunchVariant {
  const v = value?.trim().toUpperCase();
  return v === 'A' || v === 'B' || v === 'C' ? v : DEFAULT_LAUNCH_VARIANT;
}

/** Build-time selection; the literal `process.env.EXPO_PUBLIC_…` read lets Expo inline it. */
export function getLaunchVariant(): LaunchVariant {
  return parseLaunchVariant(process.env.EXPO_PUBLIC_LAUNCH_VARIANT);
}
