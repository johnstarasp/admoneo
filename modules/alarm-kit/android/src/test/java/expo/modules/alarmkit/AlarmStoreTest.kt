package expo.modules.alarmkit

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.concurrent.thread

class AlarmStoreTest {
  private fun alarm(id: String, fireAt: Long = 1_000L) = StoredAlarm(
    occurrenceId = id,
    reminderId = id.substringBefore('@'),
    fireAt = fireAt,
    title = "Χάπια",
    mode = "both",
    snoozeMinutes = 10,
    stopLabel = "Stop",
    snoozeLabel = "Snooze",
    bothDoneLabel = "Done",
    bothSnoozeLabel = "Snooze",
    note = "with water",
    snoozeCount = 2,
    colors = AlarmColors("#F5F5FF", "#0F0E17", "#9572CC", "#FFFFFF"),
  )

  @Test
  fun recordsRoundTripByOccurrenceId() {
    val prefs = FakePrefs()
    val store = AlarmStore(prefs)
    store.put(alarm("r1@1"))
    store.put(alarm("r2@2").copy(note = null, colors = null, snoozeCount = 0, mode = "alarm"))
    // A fresh instance reads what the first one wrote (e.g. a receiver after a process restart).
    val again = AlarmStore(prefs)
    assertEquals(alarm("r1@1"), again.record("r1@1"))
    assertEquals(setOf("r1@1", "r2@2"), again.records().keys)
    assertNull(again.record("r2@2")!!.note)
    assertEquals(alarm("r1@1"), again.remove("r1@1"))
    assertNull(again.remove("r1@1"))
    assertEquals(setOf("r2@2"), AlarmStore(prefs).records().keys)
  }

  @Test
  fun actionsAreFifoDeduplicatedByKeyAndCapped() {
    val store = AlarmStore(FakePrefs())
    val first = StoredAction.of("r1@1", "snooze", 5)
    assertEquals("r1@1:snooze:5", first.key)
    store.enqueue(first)
    store.enqueue(first)
    for (i in 1..AlarmStore.MAX_ACTIONS) store.enqueue(StoredAction.of("r$i@1", "done", i.toLong()))
    val drained = store.drain()
    assertEquals(AlarmStore.MAX_ACTIONS, drained.size)
    assertEquals("r1@1:done:1", drained.first().key) // the oldest (first snooze) was dropped
    assertEquals("r200@1:done:200", drained.last().key)
    assertTrue(store.drain().isEmpty())
  }

  @Test
  fun pendingActionIds() {
    val store = AlarmStore(FakePrefs())
    store.enqueue(StoredAction.of("a@1", "snooze", 1))
    store.enqueue(StoredAction.of("b@1", "stop", 2))
    assertEquals(setOf("a@1", "b@1"), store.pendingActionOccurrenceIds())
    assertEquals(setOf("a@1"), store.pendingSnoozeOccurrenceIds())
    assertEquals(mapOf("key" to "a@1:snooze:1", "occurrenceId" to "a@1", "action" to "snooze", "at" to 1.0), store.drain()[0].toMap())
  }

  @Test
  fun concurrentWritersLoseNothing() {
    val store = AlarmStore(FakePrefs())
    val threads = (0 until 8).map { t ->
      thread {
        for (i in 0 until 20) {
          store.enqueue(StoredAction.of("t$t@$i", "stop", i.toLong()))
          store.put(alarm("t$t@$i"))
        }
      }
    }
    threads.forEach { it.join() }
    assertEquals(160, store.drain().size)
    assertEquals(160, store.records().size)
  }

  @Test
  fun screenFieldsRoundTrip() {
    val prefs = FakePrefs()
    val full = alarm("r3@3").copy(
      colorsDark = AlarmColors("#0F0E17", "#FFFFFF", "#B4AEF5", "#1C1C1E"),
      screenLabels = AlarmScreenLabels("Υπενθύμιση", "Έγινε", "Αναβολή %d λεπτά", "αναβλήθηκε %d×"),
      locale = "el-GR",
    )
    val partial = alarm("r4@4").copy(screenLabels = AlarmScreenLabels(reminder = "Reminder"))
    AlarmStore(prefs).apply { put(full); put(partial) }
    val again = AlarmStore(prefs)
    assertEquals(full, again.record("r3@3"))
    assertEquals(partial, again.record("r4@4"))
    assertNull(again.record("r4@4")!!.colorsDark)
    assertNull(again.record("r4@4")!!.locale)
  }

  @Test
  fun corruptValuesDecodeToEmpty() {
    val prefs = FakePrefs()
    prefs.values["records.v1"] = "{not json"
    prefs.values["actions.v1"] = """[{"key":"k","occurrenceId":"o","action":"dismiss","at":1},{"key":"k2","occurrenceId":"o","action":"done","at":2}]"""
    val store = AlarmStore(prefs)
    assertTrue(store.records().isEmpty())
    assertEquals(listOf(StoredAction("k2", "o", "done", 2)), store.drain())
  }
}
