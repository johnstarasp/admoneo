package expo.modules.homewidgets

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Redraws the widgets when the shown state changes (our own alarm, see [WidgetUpdater]) and when the clock jumps
 * (time or time zone set by hand or by the network), where the planned moment may now be past or far off. The
 * system broadcasts are protected, so the receiver is not exported. Returns at once when no widget is placed.
 */
class WidgetRefreshReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      WidgetUpdater.ACTION_REFRESH,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      Intent.ACTION_LOCALE_CHANGED,
      -> if (WidgetUpdater.hasWidgets(context)) WidgetUpdater.updateAll(context)
    }
  }
}
