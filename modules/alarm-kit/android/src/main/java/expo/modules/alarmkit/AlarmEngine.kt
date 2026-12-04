package expo.modules.alarmkit

import android.content.Context
import android.util.Log

/**
 * Every alarm mutation (JS `sync` / `stop`, a fire, Done / Snooze / Stop / auto-stop, boot) runs
 * here, one at a time under one lock: the module calls in on its async queue, the receivers on the
 * main thread. Each operation is short and synchronous (store commit, AlarmManager and
 * NotificationManager calls), so a plain lock is enough.
 *
 * Mirrors the iOS `AlarmCoordinator`.
 */
internal object AlarmEngine {
  private const val LOG_TAG = "AlarmKit"

  /** Set by the module while JS is loaded; receives every queued action (`onAlarmAction`). */
  @Volatile var actionListener: ((StoredAction) -> Unit)? = null

  private val lock = Any()

  private fun now() = System.currentTimeMillis()

  // JS

  /**
   * Makes the registered alarms equal [desired]. Every alarm is tried; throws the first failure
   * afterwards (type only, never user text) so JS can fall back to notifications for the missing ones.
   */
  fun sync(context: Context, desired: List<StoredAlarm>, channel: AlarmChannelStrings?): Unit = synchronized(lock) {
    // `isSupported()` is false below API 26; JS never sends alarms there.
    if (android.os.Build.VERSION.SDK_INT < AlarmAuthorization.MIN_SDK) return@synchronized
    AlarmNotifications.ensureChannel(context, channel)
    val store = AlarmStore.get(context)
    val records = store.records()
    val ringing = AlarmNotifications.ringingOccurrenceIds(context)
    val state = AlarmPlanner.State(
      records = records,
      now = now(),
      pendingActionIds = store.pendingActionOccurrenceIds(),
      pendingSnoozeIds = store.pendingSnoozeOccurrenceIds(),
      ringingIds = ringing,
      registeredIds = records.keys.filterTo(HashSet()) { AlarmScheduler.isRegistered(context, it) },
    )
    val plan = AlarmPlanner.decide(state, desired)
    for (id in plan.remove) silence(context, id)
    var firstError: Exception? = null
    for (alarm in plan.schedule) {
      // A changed alarm that is ringing now (e.g. moved to a later time) stops ringing first.
      if (alarm.occurrenceId in ringing) silenceUi(context, alarm.occurrenceId)
      try {
        AlarmScheduler.schedule(context, alarm.occurrenceId, alarm.fireAt)
        store.put(alarm)
      } catch (e: Exception) {
        AlarmScheduler.cancel(context, alarm.occurrenceId)
        store.remove(alarm.occurrenceId)
        if (firstError == null) firstError = e
      }
    }
    firstError?.let { throw AlarmScheduleException(it.javaClass.simpleName) }
  }

  /** JS-initiated silence (Done / Skip / Delete in the app ...): no action queued, no follow-up. */
  fun stop(context: Context, occurrenceIds: List<String>): Unit = synchronized(lock) {
    for (id in occurrenceIds) silence(context, id)
  }

  fun scheduledOccurrenceIds(context: Context): List<String> = synchronized(lock) {
    AlarmStore.get(context).records().keys.sorted()
  }

  // receivers

  /** The alarm time arrived: ring. */
  fun fire(context: Context, occurrenceId: String): Unit = synchronized(lock) {
    val record = AlarmStore.get(context).record(occurrenceId)
    // Removed meanwhile, or moved later by a sync while this broadcast was in flight: the new
    // alarm (same PendingIntent) is registered and rings at its own time, so leave it alone.
    if (record == null || !AlarmPlanner.shouldRing(record, now())) return@synchronized
    // Delivered: drop the PendingIntent so "registered" means "still to come".
    AlarmScheduler.cancel(context, occurrenceId)
    AlarmNotifications.postRinging(context, record)
    AlarmScheduler.scheduleAutoStop(context, occurrenceId, now())
    // An alarm screen already open (another occurrence) switches to this newer one.
    AlarmActivity.showIfOpen(occurrenceId)
  }

  /** Done / Snooze / Stop from the notification or the full-screen alarm, and auto-stop. */
  fun handleAction(context: Context, occurrenceId: String, action: String): Unit = synchronized(lock) {
    val store = AlarmStore.get(context)
    val now = now()
    val record = store.record(occurrenceId)
    // Only an alarm that rang counts: a repeated tap, a late auto-stop or a stale screen of an
    // already handled (or since re-snoozed) alarm does nothing.
    val ringing = occurrenceId in AlarmNotifications.ringingOccurrenceIds(context)
    if (record == null || (!ringing && record.fireAt > now)) {
      AlarmActivity.finishFor(listOf(occurrenceId))
      return@synchronized
    }
    val at = now // whole ms, as on iOS
    when (action) {
      AlarmScheduler.ACTION_DONE -> {
        silence(context, occurrenceId)
        queue(context, StoredAction.of(occurrenceId, "done", at))
      }
      AlarmScheduler.ACTION_SNOOZE -> {
        silenceUi(context, occurrenceId)
        // Queue first: the re-ring below must never happen without JS counting the snooze.
        queue(context, StoredAction.of(occurrenceId, "snooze", at))
        // Same base as the queued action, so JS's own snooze time lines up with it (and its next
        // sync, carrying the same time and count, is a no-op).
        val snoozed = record.copy(
          fireAt = at + maxOf(1, record.snoozeMinutes) * 60_000L,
          snoozeCount = record.snoozeCount + 1,
        )
        try {
          AlarmScheduler.schedule(context, occurrenceId, snoozed.fireAt)
          store.put(snoozed)
        } catch (e: Exception) {
          // The queued snooze makes JS move the occurrence; its next sync schedules it again.
          Log.w(LOG_TAG, "snooze reschedule failed: ${e.javaClass.simpleName}")
          AlarmScheduler.cancel(context, occurrenceId)
          store.remove(occurrenceId)
        }
      }
      AlarmScheduler.ACTION_STOP, AlarmScheduler.ACTION_AUTO_STOP -> {
        silence(context, occurrenceId)
        queue(context, StoredAction.of(occurrenceId, "stop", at))
        if (record.mode == "both") {
          // runCatching also covers a binary without expo-notifications (compileOnly dependency).
          runCatching { AlarmNotifications.postBothFollowUp(context, record, now) }
            .onFailure { Log.w(LOG_TAG, "follow-up notification failed: ${it.javaClass.simpleName}") }
        }
      }
    }
  }

  /** Reboot, clock / time-zone change, app update, exact-alarm permission granted. */
  fun reregister(context: Context): Unit = synchronized(lock) {
    val store = AlarmStore.get(context)
    val plan = AlarmPlanner.boot(store.records(), now(), AlarmNotifications.ringingOccurrenceIds(context))
    for (id in plan.remove) silence(context, id)
    for (alarm in plan.schedule) {
      try {
        AlarmScheduler.schedule(context, alarm.occurrenceId, alarm.fireAt)
        store.put(alarm)
      } catch (e: Exception) {
        // Exact alarms not allowed: JS's next sync falls back to notifications for these.
        Log.w(LOG_TAG, "re-register failed: ${e.javaClass.simpleName}")
        store.remove(alarm.occurrenceId)
      }
    }
  }

  // helpers (lock held)

  /** Stops the sound and closes the alarm screen; the alarm itself and its record stay. */
  private fun silenceUi(context: Context, occurrenceId: String) {
    AlarmNotifications.cancelRinging(context, occurrenceId)
    AlarmScheduler.cancelAutoStop(context, occurrenceId)
    AlarmActivity.finishFor(listOf(occurrenceId))
  }

  /** Cancels everything of the occurrence and drops its record. */
  private fun silence(context: Context, occurrenceId: String) {
    silenceUi(context, occurrenceId)
    AlarmScheduler.cancel(context, occurrenceId)
    AlarmStore.get(context).remove(occurrenceId)
  }

  private fun queue(context: Context, action: StoredAction) {
    AlarmStore.get(context).enqueue(action)
    runCatching { actionListener?.invoke(action) }
  }
}

/** Thrown to JS as a rejected `sync`. The message carries an exception type only, never user text. */
internal class AlarmScheduleException(type: String) :
  expo.modules.kotlin.exception.CodedException("ERR_ALARM_SCHEDULE", "Could not schedule an alarm: $type", null)
