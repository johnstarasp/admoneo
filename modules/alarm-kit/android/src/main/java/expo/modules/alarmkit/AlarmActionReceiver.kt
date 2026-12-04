package expo.modules.alarmkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Done / Snooze / Stop on the ringing notification (and its swipe-away, which counts as Stop), and
 * the 5-minute auto-stop. Runs without JS; the action is queued for JS to drain.
 */
class AlarmActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action !in ACTIONS) return
    val occurrenceId = AlarmScheduler.occurrenceIdOf(intent) ?: return
    AlarmEngine.handleAction(context.applicationContext, occurrenceId, action)
  }

  private companion object {
    val ACTIONS = setOf(
      AlarmScheduler.ACTION_DONE,
      AlarmScheduler.ACTION_SNOOZE,
      AlarmScheduler.ACTION_STOP,
      AlarmScheduler.ACTION_AUTO_STOP,
    )
  }
}
