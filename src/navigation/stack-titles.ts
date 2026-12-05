import type { TFunction } from 'i18next';

/** Route names of the root stack (files under src/app). */
export type StackRouteName =
  | 'index'
  | 'history'
  | 'settings'
  | 'reminder/new'
  | 'reminder/[id]/index'
  | 'reminder/[id]/edit';

const TITLE_KEYS: Record<StackRouteName, string> = {
  index: 'home.title',
  history: 'screens.history',
  settings: 'screens.settings',
  'reminder/new': 'screens.newReminder',
  'reminder/[id]/index': 'screens.reminder',
  'reminder/[id]/edit': 'screens.editReminder',
};

/** The localized header title of a stack route, or undefined for a route the stack does not know. */
export function screenTitle(routeName: string, t: TFunction): string | undefined {
  const key = (TITLE_KEYS as Record<string, string | undefined>)[routeName];
  return key ? t(key) : undefined;
}

/** The shape of a (possibly nested) navigation state that this module reads. */
export type NavState = { routes: readonly { key?: string; name: string; state?: Partial<NavState> }[] };

/** The routes of the navigator, anywhere in the tree, that holds `routeKey`. */
function siblingRoutes(state: Partial<NavState> | undefined, routeKey: string | undefined): NavState['routes'] | undefined {
  const routes = state?.routes;
  if (!routes || routeKey == null) return undefined;
  if (routes.some((r) => r.key === routeKey)) return routes;
  for (const r of routes) {
    const found = siblingRoutes(r.state, routeKey);
    if (found) return found;
  }
  return undefined;
}

/**
 * The back button title of a route: the localized title of the route below it, or undefined at the bottom.
 *
 * It must be passed explicitly (headerBackTitle). Otherwise iOS reads the title stored on the screen below,
 * and react-native-screens only re-applies header options to the visible screen, so after a language change
 * the back button kept the old language until the user went back.
 */
export function backTitle(state: Partial<NavState> | undefined, routeKey: string | undefined, t: TFunction): string | undefined {
  const routes = siblingRoutes(state, routeKey) ?? [];
  const index = routes.findIndex((r) => r.key === routeKey);
  const below = index > 0 ? routes[index - 1] : undefined;
  return below ? screenTitle(below.name, t) : undefined;
}
