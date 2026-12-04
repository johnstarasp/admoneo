package expo.modules.alarmkit

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/**
 * AlarmManager registration and the PendingIntents of one occurrence. Every PendingIntent of an
 * occurrence uses its deterministic request code ([AlarmIds.requestCode]) plus a data URI naming
 * the occurrence, so re-scheduling replaces (never duplicates) and two occurrences never collide.
 */
internal object AlarmScheduler {
  const val ACTION_FIRE = "expo.modules.alarmkit.action.FIRE"
  const val ACTION_DONE = "expo.modules.alarmkit.action.DONE"
  const val ACTION_SNOOZE = "expo.modules.alarmkit.action.SNOOZE"
  const val ACTION_STOP = "expo.modules.alarmkit.action.STOP"
  const val ACTION_AUTO_STOP = "expo.modules.alarmkit.action.AUTO_STOP"
  const val EXTRA_OCCURRENCE_ID = "expo.modules.alarmkit.extra.OCCURRENCE_ID"

  /** A ringing alarm stops itself (like Stop) after this long. */
  const val AUTO_STOP_MS = 5 * 60_000L

  private fun alarmManager(context: Context): AlarmManager =
    context.getSystemService(AlarmManager::class.java)

  private fun dataUri(occurrenceId: String): Uri =
    Uri.Builder().scheme("reminderapp-alarm").authority("occurrence").appendPath(occurrenceId).build()

  private fun receiverIntent(context: Context, cls: Class<*>, action: String, occurrenceId: String): Intent =
    Intent(context, cls)
      .setAction(action)
      .setData(dataUri(occurrenceId))
      .putExtra(EXTRA_OCCURRENCE_ID, occurrenceId)

  fun occurrenceIdOf(intent: Intent): String? =
    intent.getStringExtra(EXTRA_OCCURRENCE_ID)?.takeIf { it.isNotEmpty() }

  private fun firePendingIntent(context: Context, occurrenceId: String, noCreate: Boolean = false): PendingIntent? =
    PendingIntent.getBroadcast(
      context,
      AlarmIds.requestCode(occurrenceId),
      receiverIntent(context, AlarmReceiver::class.java, ACTION_FIRE, occurrenceId),
      PendingIntent.FLAG_IMMUTABLE or if (noCreate) PendingIntent.FLAG_NO_CREATE else PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /** Done / Snooze / Stop / auto-stop, handled by [AlarmActionReceiver] even when the app is killed. */
  fun actionPendingIntent(context: Context, occurrenceId: String, action: String, noCreate: Boolean = false): PendingIntent? =
    PendingIntent.getBroadcast(
      context,
      AlarmIds.requestCode(occurrenceId),
      receiverIntent(context, AlarmActionReceiver::class.java, action, occurrenceId),
      PendingIntent.FLAG_IMMUTABLE or if (noCreate) PendingIntent.FLAG_NO_CREATE else PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /** The full-screen alarm for one occurrence. */
  fun activityPendingIntent(context: Context, occurrenceId: String): PendingIntent =
    PendingIntent.getActivity(
      context,
      AlarmIds.requestCode(occurrenceId),
      Intent(context, AlarmActivity::class.java)
        .setData(dataUri(occurrenceId))
        .putExtra(EXTRA_OCCURRENCE_ID, occurrenceId)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /** AlarmClockInfo's "show" intent (tapping the alarm clock icon / next-alarm text): opens the app. */
  private fun showPendingIntent(context: Context): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /**
   * `setAlarmClock`: exact, fires in Doze, and shows in the status bar like a clock app's alarm.
   * Throws SecurityException when exact alarms are not allowed (API 31–32 without the grant).
   */
  fun schedule(context: Context, occurrenceId: String, fireAt: Long) {
    val fire = firePendingIntent(context, occurrenceId)!!
    val info = AlarmManager.AlarmClockInfo(fireAt, showPendingIntent(context) ?: fire)
    alarmManager(context).setAlarmClock(info, fire)
  }

  /** Whether the occurrence's fire PendingIntent still exists (cleared on fire, cancel and force-stop). */
  fun isRegistered(context: Context, occurrenceId: String): Boolean =
    firePendingIntent(context, occurrenceId, noCreate = true) != null

  fun cancel(context: Context, occurrenceId: String) {
    firePendingIntent(context, occurrenceId, noCreate = true)?.let {
      alarmManager(context).cancel(it)
      it.cancel()
    }
  }

  fun scheduleAutoStop(context: Context, occurrenceId: String, now: Long) {
    val pi = actionPendingIntent(context, occurrenceId, ACTION_AUTO_STOP)!!
    val am = alarmManager(context)
    // Exact even in Doze. Exact alarms are allowed whenever an alarm could ring at all.
    try {
      am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, now + AUTO_STOP_MS, pi)
    } catch (_: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, now + AUTO_STOP_MS, pi)
    }
  }

  fun cancelAutoStop(context: Context, occurrenceId: String) {
    actionPendingIntent(context, occurrenceId, ACTION_AUTO_STOP, noCreate = true)?.let {
      alarmManager(context).cancel(it)
      it.cancel()
    }
  }
}
