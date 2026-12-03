import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { analytics, screenNameFor } from './analytics';

/**
 * Logs `screen_view` once per focus: whenever the pathname changes (including going back to a screen)
 * and when the app returns from the background, so GA4 attributes engagement time to the right screen.
 * Only the route template is sent, never ids. Mount once, in the root layout.
 */
export function useScreenTracking(): void {
  const pathname = usePathname();
  const current = useRef<string>(pathname);

  useEffect(() => {
    current.current = pathname;
    const name = screenNameFor(pathname);
    if (name !== null) analytics.screen(name);
  }, [pathname]);

  useEffect(() => {
    let wasBackground = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        wasBackground = true;
      } else if (state === 'active' && wasBackground) {
        wasBackground = false;
        const name = screenNameFor(current.current);
        if (name !== null) analytics.screen(name);
      }
    });
    return () => sub.remove();
  }, []);
}
