package expo.modules.alarmkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** AlarmManager delivers an occurrence's alarm here (`setAlarmClock`), even with the app killed. */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != AlarmScheduler.ACTION_FIRE) return
    val occurrenceId = AlarmScheduler.occurrenceIdOf(intent) ?: return
    AlarmEngine.fire(context.applicationContext, occurrenceId)
  }
}
