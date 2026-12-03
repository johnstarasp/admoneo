package expo.modules.alarmkit

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AlarmPlannerTest {
  private val now = 1_000_000_000L

  private fun alarm(id: String, fireAt: Long) = StoredAlarm(
    occurrenceId = id,
    reminderId = id.substringBefore('@'),
    fireAt = fireAt,
    title = "Pills",
    mode = "alarm",
    snoozeMinutes = 10,
    stopLabel = "Stop",
    snoozeLabel = "Snooze",
    bothDoneLabel = "Done",
    bothSnoozeLabel = "Snooze",
  )

  private fun decide(
    records: List<StoredAlarm> = emptyList(),
    desired: List<StoredAlarm> = emptyList(),
    pendingActions: Set<String> = emptySet(),
    pendingSnoozes: Set<String> = emptySet(),
    ringing: Set<String> = emptySet(),
    registered: Set<String> = records.map { it.occurrenceId }.toSet(),
  ) = AlarmPlanner.decide(
    AlarmPlanner.State(
      records = records.associateBy { it.occurrenceId },
      now = now,
      pendingActionIds = pendingActions,
      pendingSnoozeIds = pendingSnoozes,
      ringingIds = ringing,
      registeredIds = registered,
    ),
    desired,
  )

  @Test
  fun schedulesNewFutureAlarmsInFireOrder() {
    val late = alarm("b@2", now + 120_000)
    val soon = alarm("a@1", now + 60_000)
    val plan = decide(desired = listOf(late, soon))
    assertEquals(listOf(soon, late), plan.schedule)
    assertTrue(plan.remove.isEmpty())
  }

  @Test
  fun keepsAnUnchangedRegisteredAlarm() {
    val a = alarm("a@1", now + 60_000)
    val plan = decide(records = listOf(a), desired = listOf(a))
    assertTrue(plan.schedule.isEmpty())
    assertTrue(plan.remove.isEmpty())
  }

  @Test
  fun reschedulesAChangedAlarmOrOneTheSystemDropped() {
    val a = alarm("a@1", now + 60_000)
    val edited = a.copy(title = "Vitamins")
    assertEquals(listOf(edited), decide(records = listOf(a), desired = listOf(edited)).schedule)
    // Same payload, but its PendingIntent is gone (e.g. the app was force-stopped).
    assertEquals(listOf(a), decide(records = listOf(a), desired = listOf(a), registered = emptySet()).schedule)
  }

  @Test
  fun removesAlarmsJsNoLongerWants() {
    val a = alarm("a@1", now + 60_000)
    val plan = decide(records = listOf(a), desired = emptyList())
    assertEquals(listOf("a@1"), plan.remove)
    assertTrue(plan.schedule.isEmpty())
  }

  @Test
  fun keepsARegisteredAlarmAboutToFireThatJsNoLongerLists() {
    // Rescheduled for now + 1 s by a near-due sync; the next JS plan (future times only) omits it.
    val due = alarm("a@1", now + AlarmPlanner.MIN_LEAD_MS)
    assertTrue(decide(records = listOf(due)).remove.isEmpty())
    val past = alarm("b@1", now - 500)
    assertTrue(decide(records = listOf(past)).remove.isEmpty())
    // Further ahead than that: JS dropped it on purpose.
    val later = alarm("c@1", now + AlarmPlanner.MIN_LEAD_MS + 1)
    assertEquals(listOf("c@1"), decide(records = listOf(later)).remove)
  }

  @Test
  fun keepsAJustDeliveredAlarmWhoseNotificationIsNotShowingYet() {
    // AlarmManager delivered it (PendingIntent gone) but notify() has not shown it yet.
    val fired = alarm("a@1", now - 59_999)
    assertTrue(decide(records = listOf(fired), registered = emptySet()).remove.isEmpty())
    val old = alarm("b@1", now - 60_000)
    assertEquals(listOf("b@1"), decide(records = listOf(old), registered = emptySet()).remove)
  }

  @Test
  fun ringsOnlyARecordThatIsDue() {
    val now = 5_000_000L
    assertTrue(AlarmPlanner.shouldRing(alarm("a@1", now), now))
    assertTrue(AlarmPlanner.shouldRing(alarm("a@1", now + AlarmPlanner.FIRE_TOLERANCE_MS), now))
    // Moved later by a sync while the old broadcast was in flight.
    assertTrue(!AlarmPlanner.shouldRing(alarm("a@1", now + AlarmPlanner.FIRE_TOLERANCE_MS + 1), now))
    assertTrue(!AlarmPlanner.shouldRing(null, now))
  }

  @Test
  fun neverRemovesARingingAlarm() {
    // An occurrence drops out of the JS plan the moment it fires; the user's action ends it.
    val a = alarm("a@1", now - 5_000)
    val plan = decide(records = listOf(a), ringing = setOf("a@1"), registered = emptySet())
    assertTrue(plan.remove.isEmpty())
  }

  @Test
  fun keepsANativeSnoozeReRingUntilJsDrainedIt() {
    val snoozed = alarm("a@1", now + 600_000)
    val plan = decide(records = listOf(snoozed), desired = emptyList(), pendingSnoozes = setOf("a@1"))
    assertTrue(plan.remove.isEmpty())
  }

  @Test
  fun nearDueAlarmRingsOneSecondFromNow() {
    val a = alarm("a@1", now - 59_999)
    assertEquals(listOf(a.copy(fireAt = now + AlarmPlanner.MIN_LEAD_MS)), decide(desired = listOf(a)).schedule)
    val due = alarm("b@1", now)
    assertEquals(listOf(due.copy(fireAt = now + AlarmPlanner.MIN_LEAD_MS)), decide(desired = listOf(due)).schedule)
  }

  @Test
  fun staleAlarmIsSkippedAndItsRecordDropped() {
    val a = alarm("a@1", now - 60_000)
    assertTrue(decide(desired = listOf(a)).schedule.isEmpty())
    val plan = decide(records = listOf(a), desired = listOf(a), registered = emptySet())
    assertTrue(plan.schedule.isEmpty())
    assertEquals(listOf("a@1"), plan.remove)
  }

  @Test
  fun nearDueAlarmWithAnUndrainedActionIsNotRescheduled() {
    // The user already pressed Stop/Done/Snooze natively; the JS plan is stale.
    val a = alarm("a@1", now - 10_000)
    assertTrue(decide(desired = listOf(a), pendingActions = setOf("a@1")).schedule.isEmpty())
  }

  @Test
  fun nearDueAlarmThatIsLiveIsLeftAlone() {
    val a = alarm("a@1", now - 10_000)
    // Ringing now.
    assertTrue(decide(records = listOf(a), desired = listOf(a), ringing = setOf("a@1")).plan().isEmpty())
    // Already re-registered for now + 1 s by an earlier sync.
    val pending = a.copy(fireAt = now + 500)
    assertTrue(decide(records = listOf(pending), desired = listOf(a)).plan().isEmpty())
  }

  @Test
  fun aFutureChangeReplacesARingingAlarm() {
    val ringing = alarm("a@1", now - 5_000)
    val moved = ringing.copy(fireAt = now + 3_600_000)
    val plan = decide(records = listOf(ringing), desired = listOf(moved), ringing = setOf("a@1"), registered = emptySet())
    assertEquals(listOf(moved), plan.schedule)
  }

  @Test
  fun lastDuplicateOccurrenceWins() {
    val a = alarm("a@1", now + 60_000)
    val b = a.copy(title = "second")
    assertEquals(listOf(b), decide(desired = listOf(a, b)).schedule)
  }

  @Test
  fun bootReRegistersFutureAndNearDueAndDropsMissed() {
    val future = alarm("f@1", now + 60_000)
    val nearDue = alarm("n@1", now - 30_000)
    val missed = alarm("m@1", now - 60_000)
    val ringing = alarm("r@1", now - 120_000)
    val plan = AlarmPlanner.boot(
      records = listOf(future, nearDue, missed, ringing).associateBy { it.occurrenceId },
      now = now,
      ringingIds = setOf("r@1"),
    )
    assertEquals(listOf(nearDue.copy(fireAt = now + AlarmPlanner.MIN_LEAD_MS), future), plan.schedule)
    assertEquals(listOf("m@1"), plan.remove)
  }

  private fun AlarmPlanner.Plan.plan() = schedule.map { it.occurrenceId } + remove
}
