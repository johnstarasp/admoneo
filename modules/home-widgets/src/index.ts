import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class HomeWidgetsModule extends NativeModule {
  /**
   * Stores the widgets' snapshot (JSON of `AndroidWidgetSnapshot`), redraws every Admoneo widget on the home screen
   * and plans the next redraw at the snapshot's next change. Does nothing more when the snapshot is unchanged.
   */
  setSnapshot(json: string): Promise<void>;
}

let loaded = false;
let cached: HomeWidgetsModule | null = null;

/**
 * The Android home screen widgets' native module, looked up on first use. Null where the binary has none (iOS, web,
 * Expo Go, a build from before the module), so callers fall back to doing nothing.
 */
export const getHomeWidgetsModule = (): HomeWidgetsModule | null => {
  if (!loaded) {
    loaded = true;
    try {
      cached = requireOptionalNativeModule<HomeWidgetsModule>('HomeWidgets');
    } catch {
      cached = null;
    }
  }
  return cached;
};
