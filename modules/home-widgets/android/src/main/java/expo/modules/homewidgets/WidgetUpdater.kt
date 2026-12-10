package expo.modules.homewidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Draws every Admoneo widget and plans the next draw.
 *
 * Android has no widget timeline: something must redraw the widget when the shown reminder's time passes, even with
 * the app closed. The snapshot already holds every moment the widget changes, so one alarm is set for the next of
 * them (then the next, and so on). It is a non-waking (RTC) alarm: it never wakes a sleeping phone; if the phone is
 * asleep at that moment, Android delivers it as soon as the phone wakes, before anyone can look at the home screen.
 * Exact when the app may use exact alarms (it declares USE_EXACT_ALARM for its reminders), else a short window.
 * No alarm at all while no widget is on the home screen.
 */
internal object WidgetUpdater {
  const val ACTION_REFRESH = "expo.modules.homewidgets.action.REFRESH"

  /** Without exact alarms (Android 12L and lower, user-revoked): how late Android may deliver the redraw. */
  private const val INEXACT_WINDOW_MS = 60_000L

  private val providers = listOf(NextReminderWidgetProvider::class.java, TodayWidgetProvider::class.java)

  /** Redraws every widget (all providers) and plans the next redraw. */
  fun updateAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val ids = providers.flatMap { manager.getAppWidgetIds(ComponentName(context, it)).toList() }
    update(context, manager, ids.toIntArray())
  }

  /** Redraws [ids] and plans the next redraw for all widgets. */
  fun update(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val now = System.currentTimeMillis()
    val snapshot = WidgetStore.snapshot(context)
    val content = widgetContent(
      snapshot,
      now,
      context.getString(R.string.hw_setup_title),
      context.getString(R.string.hw_setup_body),
    )
    for (id in ids) {
      manager.updateAppWidget(id, WidgetRenderer.views(context, content, manager.getAppWidgetOptions(id)))
    }
    plan(context, snapshot?.nextChangeAfter(now))
  }

  /** Sets the one redraw alarm for [at], or cancels it (no change ahead, or no widget left). */
  private fun plan(context: Context, at: Long?) {
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    val intent = refreshIntent(context)
    if (at == null || !hasWidgets(context)) {
      alarms.cancel(intent)
      return
    }
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
    try {
      if (exact) alarms.setExact(AlarmManager.RTC, at, intent)
      else alarms.setWindow(AlarmManager.RTC, at, INEXACT_WINDOW_MS, intent)
    } catch (_: SecurityException) {
      alarms.setWindow(AlarmManager.RTC, at, INEXACT_WINDOW_MS, intent)
    }
  }

  fun hasWidgets(context: Context): Boolean {
    val manager = AppWidgetManager.getInstance(context)
    return providers.any { manager.getAppWidgetIds(ComponentName(context, it)).isNotEmpty() }
  }

  private fun refreshIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, WidgetRefreshReceiver::class.java).setAction(ACTION_REFRESH),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
