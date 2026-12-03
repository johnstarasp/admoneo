package expo.modules.alarmkit

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AlarmScreenTest {
  private fun alarm(id: String, fireAt: Long = 1_000L) = StoredAlarm(
    occurrenceId = id,
    reminderId = id.substringBefore('@'),
    fireAt = fireAt,
    title = "Pills",
    mode = "alarm",
    snoozeMinutes = 10,
    stopLabel = "Σταμάτημα",
    snoozeLabel = "Αναβολή",
    bothDoneLabel = "Έγινε",
    bothSnoozeLabel = "Αναβολή",
  )

  @Test
  fun textsUseScreenLabelsAndFillNumbers() {
    val r = alarm("a@1").copy(
      note = "  with water ",
      snoozeCount = 2,
      snoozeMinutes = 15,
      screenLabels = AlarmScreenLabels("Υπενθύμιση", "✓ Έγινε", "Αναβολή %d λεπτά", "αναβλήθηκε %d×"),
    )
    val t = AlarmScreen.texts(r)
    assertEquals("Υπενθύμιση", t.reminder)
    assertEquals("Pills", t.title)
    assertEquals("with water", t.note)
    assertEquals("αναβλήθηκε 2×", t.snoozed)
    assertEquals("✓ Έγινε", t.done)
    assertEquals("Αναβολή 15 λεπτά", t.snooze)
    assertEquals("Σταμάτημα", t.stop)
  }

  @Test
  fun textsFallBackToRecordLabelsThenEnglish() {
    val t = AlarmScreen.texts(alarm("a@1").copy(note = " ", screenLabels = AlarmScreenLabels(done = "")))
    assertEquals("Reminder", t.reminder)
    assertNull(t.note)
    assertNull(t.snoozed) // never snoozed: hidden
    assertEquals("Έγινε", t.done) // the notification's localized Done
    assertEquals("Αναβολή", t.snooze) // localized plain Snooze beats English
    val bare = AlarmScreen.texts(
      alarm("b@1").copy(stopLabel = "", snoozeLabel = "", bothDoneLabel = "", snoozeCount = 1, snoozeMinutes = 0),
    )
    assertEquals("Done", bare.done)
    assertEquals("Snooze 1 min", bare.snooze) // at least 1 minute, as the engine
    assertEquals("Stop", bare.stop)
    assertEquals("snoozed 1×", bare.snoozed)
  }

  @Test
  fun colorsFollowNightModeWithDefaults() {
    val light = AlarmColors("#FFFFFF", "#111111", "#FF8800", "#000000")
    val dark = AlarmColors("#000000", "#EEEEEE", "#FFAA44", "#111111")
    val none = alarm("a@1")
    assertEquals(AlarmScreen.parseColor(AlarmScreen.Defaults.light.background), AlarmScreen.colors(none, night = false).background)
    assertEquals(AlarmScreen.parseColor(AlarmScreen.Defaults.dark.tint), AlarmScreen.colors(none, night = true).tint)
    val both = none.copy(colors = light, colorsDark = dark)
    assertEquals(0xFFFF8800.toInt(), AlarmScreen.colors(both, night = false).tint)
    assertEquals(0xFFFFAA44.toInt(), AlarmScreen.colors(both, night = true).tint)
    // Only one set (the user forced a theme): used in both modes.
    assertEquals(0xFFFF8800.toInt(), AlarmScreen.colors(none.copy(colors = light), night = true).tint)
    // A bad value falls back per field.
    val bad = AlarmScreen.colors(none.copy(colors = light.copy(onTint = "nope")), night = false)
    assertEquals(AlarmScreen.parseColor(AlarmScreen.Defaults.light.onTint), bad.onTint)
    assertEquals(0xFF111111.toInt(), bad.onBackground)
  }

  @Test
  fun parsesHexColors() {
    assertEquals(0xFFAABBCC.toInt(), AlarmScreen.parseColor("#AABBCC"))
    assertEquals(0x80AABBCC.toInt(), AlarmScreen.parseColor("#80aabbcc"))
    assertEquals(0xFFAABBCC.toInt(), AlarmScreen.parseColor("#ABC"))
    assertNull(AlarmScreen.parseColor("#GGGGGG"))
    assertNull(AlarmScreen.parseColor("#1234"))
    assertNull(AlarmScreen.parseColor(null))
    assertNull(AlarmScreen.parseColor(""))
  }

  @Test
  fun lightness() {
    assertTrue(AlarmScreen.isLight(AlarmScreen.parseColor(AlarmScreen.Defaults.light.background)!!))
    assertFalse(AlarmScreen.isLight(AlarmScreen.parseColor(AlarmScreen.Defaults.dark.background)!!))
  }

  @Test
  fun nextToShowIsNewestRingingNotHandled() {
    val records = listOf(alarm("a@1", 1_000), alarm("b@2", 3_000), alarm("c@3", 2_000)).associateBy { it.occurrenceId }
    assertEquals("b@2", AlarmScreen.nextToShow(setOf("a@1", "b@2", "c@3"), records, emptySet()))
    assertEquals("c@3", AlarmScreen.nextToShow(setOf("a@1", "b@2", "c@3"), records, setOf("b@2")))
    // Ringing without a record (dropped meanwhile) is ignored.
    assertEquals("a@1", AlarmScreen.nextToShow(setOf("a@1", "x@9"), records, emptySet()))
    assertNull(AlarmScreen.nextToShow(setOf("a@1"), records, setOf("a@1")))
    assertNull(AlarmScreen.nextToShow(emptySet(), records, emptySet()))
  }
}
