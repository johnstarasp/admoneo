package expo.modules.homewidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/**
 * Both Admoneo widgets draw the same content; they differ only in their default size in the widget picker (see
 * res/xml). Android sends an update when a widget is added, after a reboot and after an app update: each draws from
 * the stored snapshot and re-plans the next redraw (alarms do not survive a reboot or an update).
 */
abstract class ReminderWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    WidgetUpdater.update(context, manager, ids)
  }

  /** Resized: before Android 12 the layout is picked here by width (12+ picks it itself, from both layouts). */
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    WidgetUpdater.update(context, manager, intArrayOf(id))
  }

  /** The last widget of this kind is gone: stop the redraw alarm if no widget is left at all. */
  override fun onDisabled(context: Context) {
    WidgetUpdater.updateAll(context)
  }
}

/** "Next reminder": 2×2 by default. */
class NextReminderWidgetProvider : ReminderWidgetProvider()

/** "Today": 4×2 by default, listing today's next three. */
class TodayWidgetProvider : ReminderWidgetProvider()
