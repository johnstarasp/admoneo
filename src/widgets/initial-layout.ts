// app.json's `initialLayout` for the Next reminders widget: at build time expo-widgets bundles this file (with
// `expo-widgets` stubbed) and embeds the layout and INITIAL_WIDGET_PROPS in the widget extension, so a widget added
// before the app has ever run, and its gallery preview, show All clear instead of an empty background.
// Build-time only: the app never imports this file (in the app, registering at module load could crash the launch).
import { registerNextRemindersWidget } from './next-reminders';

registerNextRemindersWidget();
