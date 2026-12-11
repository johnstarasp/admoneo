import type { Scheme } from './colors';
import { illustration } from './palette';

export type IllustrationColorRole = keyof typeof illustration;
export type IllustrationColors = Readonly<Record<IllustrationColorRole, string>>;

const ROLES = Object.keys(illustration) as IllustrationColorRole[];

const resolve = (scheme: Scheme): IllustrationColors =>
  Object.fromEntries(ROLES.map((role) => [role, illustration[role][scheme]])) as IllustrationColors;

/** Resolved once per scheme, so a memoised illustration gets the same object on every render. */
const RESOLVED: Record<Scheme, IllustrationColors> = { light: resolve('light'), dark: resolve('dark') };

/** The empty-state illustrations' colours in a scheme. */
export const illustrationColors = (scheme: Scheme): IllustrationColors => RESOLVED[scheme];
