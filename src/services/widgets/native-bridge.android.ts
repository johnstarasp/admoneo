import { getHomeWidgetsModule } from '@modules/home-widgets';

import { telemetry } from '../telemetry';
import { noCountdowns, type NativeBridge } from './native-bridge';

export type { NativeBridge, TimelineEntry } from './native-bridge';

const native = getHomeWidgetsModule();

/**
 * Android: the home screen widgets of modules/home-widgets (no Live Activities). The snapshot goes over as one JSON
 * string; the native side stores it, redraws the widgets and plans their next redraw. A binary without the module
 * (Expo Go, an older build) has no widgets.
 */
export const nativeBridge: NativeBridge = {
  widgets: native ? 'snapshot' : 'none',
  writeTimeline: () => undefined,
  writeSnapshot: (snapshot) => {
    native?.setSnapshot(JSON.stringify(snapshot)).catch((e: unknown) => {
      telemetry.captureException(e, { op: 'widgets.snapshot' });
    });
  },
  ...noCountdowns,
};
