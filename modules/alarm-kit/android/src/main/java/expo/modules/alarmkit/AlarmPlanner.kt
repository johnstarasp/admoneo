package expo.modules.alarmkit

/**
 * What `sync` and the boot receiver should do, decided without touching Android (JVM unit tested).
 * Mirrors the guards of the iOS `AlarmCoordinator.performSync`.
 *
 * Android invariant kept by [AlarmEngine]: a record exists exactly while its alarm is registered
 * with AlarmManager or ringing, and `record.fireAt` is the time AlarmManager will deliver it (for a
 * near-due alarm that is now + 1 s, not the JS value).
 */
object AlarmPlanner {
  /** How late a never-scheduled alarm may arrive and still ring (iOS: same). */
  const val NEAR_DUE_GRACE_MS = 60_000L

  /** Earliest we schedule relative to now. */
  const val MIN_LEAD_MS = 1_000L

  /** How early a fire broadcast may arrive for its record's time and still ring. */
  const val FIRE_TOLERANCE_MS = 2_000L

  /**
   * Whether a delivered fire broadcast should ring. False when the record is gone or a sync moved
   * it later while the old broadcast was in flight (its new alarm is registered and will ring).
   */
  fun shouldRing(record: StoredAlarm?, now: Long): Boolean =
    record != null && record.fireAt <= now + FIRE_TOLERANCE_MS

  data class State(
    val records: Map<String, StoredAlarm>,
    /** Epoch ms. */
    val now: Long,
    /** Occurrences with any undrained native action (snooze/stop/done). */
    val pendingActionIds: Set<String>,
    /** Occurrences with an undrained native snooze. */
    val pendingSnoozeIds: Set<String>,
    /** Occurrences whose alarm notification is showing (ringing) now. */
    val ringingIds: Set<String>,
    /** Occurrences whose fire PendingIntent still exists (registered with AlarmManager). */
    val registeredIds: Set<String>,
  )

  /**
   * [remove]: cancel the alarm (and anything showing for it) and drop its record.
   * [schedule]: (re)register at `fireAt` on the occurrence's deterministic request code, replacing
   * whatever was there, and store exactly that record.
   */
  data class Plan(val remove: List<String>, val schedule: List<StoredAlarm>)

  fun decide(state: State, desired: List<StoredAlarm>): Plan {
    val now = state.now
    val wanted = LinkedHashMap<String, StoredAlarm>()
    for (alarm in desired) wanted[alarm.occurrenceId] = alarm // last duplicate wins

    val remove = ArrayList<String>()
    // 1. What JS no longer wants (Done, deleted, mode changed to notification, ...).
    for (id in state.records.keys) {
      if (wanted.containsKey(id)) continue
      // Ringing now: an overdue occurrence drops out of the JS plan the moment it fires, so
      // removing it would silence the alarm at once. The user's Done/Snooze/Stop ends it.
      if (id in state.ringingIds) continue
      // Snoozed natively and JS has not drained the snooze yet: its plan still has the old (past)
      // time and so omits the occurrence. Keep the re-ring until JS has seen the snooze.
      if (id in state.pendingSnoozeIds) continue
      // Due now: JS plans hold future times only, so a sync right after a near-due reschedule (or
      // between AlarmManager delivery and the notification showing) omits an alarm that must still
      // ring. Explicit Done / Skip / Delete in the app go through stop() instead.
      val record = state.records.getValue(id)
      val registered = id in state.registeredIds
      if (registered && record.fireAt <= now + MIN_LEAD_MS) continue
      if (!registered && record.fireAt <= now && now - record.fireAt < NEAR_DUE_GRACE_MS) continue
      remove.add(id)
    }

    // 2. New or changed alarms, on the same request code (edit replaces, never duplicates).
    val schedule = ArrayList<StoredAlarm>()
    for (alarm in wanted.values.sortedBy { it.fireAt }) {
      val id = alarm.occurrenceId
      val record = state.records[id]
      val ringing = id in state.ringingIds
      val registered = record != null && id in state.registeredIds
      if (alarm.fireAt <= now) {
        // The JS plan only holds future times, but it may have been built a moment before this
        // runs. A just-missed alarm with nothing live for it still rings (now + 1 s).
        val live = ringing || (registered && record!!.fireAt > now)
        if (live) continue
        val stale = now - alarm.fireAt >= NEAR_DUE_GRACE_MS
        // The user already pressed Done/Snooze/Stop natively and JS has not drained it: the plan
        // is stale, and rescheduling would re-ring an alarm the user just handled.
        if (stale || id in state.pendingActionIds) {
          if (record != null) remove.add(id)
          continue
        }
        schedule.add(alarm.copy(fireAt = now + MIN_LEAD_MS))
      } else {
        if (record == alarm && registered && !ringing) continue
        schedule.add(alarm)
      }
    }
    return Plan(remove, schedule)
  }

  /**
   * After a reboot, a clock / time-zone change, an app update or an exact-alarm permission grant:
   * re-register every stored alarm. Future ones keep their time, ones less than
   * [NEAR_DUE_GRACE_MS] late ring now + 1 s, older ones are dropped as missed. Ringing ones are
   * left alone (only possible on a clock change).
   */
  fun boot(records: Map<String, StoredAlarm>, now: Long, ringingIds: Set<String>): Plan {
    val remove = ArrayList<String>()
    val schedule = ArrayList<StoredAlarm>()
    for (record in records.values.sortedBy { it.fireAt }) {
      when {
        record.occurrenceId in ringingIds -> Unit
        record.fireAt > now -> schedule.add(record)
        now - record.fireAt < NEAR_DUE_GRACE_MS -> schedule.add(record.copy(fireAt = now + MIN_LEAD_MS))
        else -> remove.add(record.occurrenceId)
      }
    }
    return Plan(remove, schedule.sortedBy { it.fireAt })
  }
}
