package expo.modules.alarmkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Re-registers stored alarms after a reboot, a clock or time-zone change, an app update or an
 * exact-alarm permission grant (AlarmManager forgets alarms on reboot).
 *
 * Direct boot is not supported: the store lives in credential-encrypted storage (titles and notes
 * stay protected until first unlock), so LOCKED_BOOT_COMPLETED is ignored and alarms are
 * re-registered at BOOT_COMPLETED, right after the first unlock. An alarm due before that unlock
 * is dropped as missed unless it is less than a minute late.
 *
 * Time-zone changes keep absolute times (epoch ms); JS re-plans wall-clock times at its next sync.
 */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action !in ACTIONS) return
    if (intent.action == ACTION_EXACT_ALARM_PERMISSION && !AlarmAuthorization.canScheduleExactAlarms(context)) return
    AlarmEngine.reregister(context.applicationContext)
  }

  private companion object {
    const val ACTION_EXACT_ALARM_PERMISSION = "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"
    val ACTIONS = setOf(
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      ACTION_EXACT_ALARM_PERMISSION,
    )
  }
}
