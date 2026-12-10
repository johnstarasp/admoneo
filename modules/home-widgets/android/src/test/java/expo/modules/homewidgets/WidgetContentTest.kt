package expo.modules.homewidgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WidgetContentTest {
  private val t0 = 1_765_360_800_000L // 2026-12-10 12:00 Athens
  private val hour = 3_600_000L

  /** The shape src/widgets/android-widget-props.ts writes: two entries, Next up at 13:00 then nothing left. */
  private val json = """
    {"v":1,"validUntil":${t0 + 60 * hour},
     "nextUpLabel":"Next up","todayTitle":"Today",
     "staleTitle":"Admoneo","staleBody":"Open the app to see what’s next",
     "entries":[
       {"at":${t0 + hour},"url":"reminderapp://","nextToday":false,"rows":[],
        "countLabel":"0 left today","emptyTitle":"All clear","emptyBody":"Nothing left today","emptyTone":"tint"},
       {"at":$t0,"url":"reminderapp://reminder/a","next":{"title":"Call mom","time":"13:00","url":"reminderapp://reminder/a"},
        "nextToday":true,"rows":[{"title":"Call mom","time":"13:00","url":"reminderapp://reminder/a"}],"more":"+2 more",
        "countLabel":"3 left today","emptyTitle":"All clear","emptyBody":"Next: 13:00","emptyTone":"tint"}
     ]}
  """.trimIndent()

  private val snapshot = WidgetSnapshot.parse(json)!!
  private fun at(now: Long) = widgetContent(snapshot, now, "Setup", "Open the app")

  @Test fun `parses and sorts the entries by time`() {
    assertEquals(listOf(t0, t0 + hour), snapshot.entries.map { it.at })
    assertEquals("+2 more", snapshot.entries[0].more)
    assertNull(snapshot.entries[1].more)
  }

  @Test fun `shows Next up until its time, then the next entry — never a reminder whose time has passed`() {
    assertEquals("Call mom", at(t0 + 30 * 60_000).next?.title)
    assertEquals("3 left today", at(t0).countLabel)
    val after = at(t0 + hour)
    assertNull(after.next)
    assertEquals(emptyList<WidgetRow>(), after.rows)
    assertEquals(EmptyContent(Mark.CHECK, "All clear", "Nothing left today"), after.empty)
    assertNull(after.url) // opens the app
  }

  @Test fun `uses the first entry if the clock went back before it`() {
    assertEquals("Call mom", at(t0 - hour).next?.title)
  }

  @Test fun `asks to open the app once the snapshot has run out`() {
    val stale = at(t0 + 60 * hour)
    assertNull(stale.next)
    assertEquals(EmptyContent(Mark.APP, "Admoneo", "Open the app to see what’s next"), stale.empty)
    assertNull(snapshot.nextChangeAfter(t0 + 60 * hour))
  }

  @Test fun `plans the next redraw at the next entry, then at the end of the snapshot`() {
    assertEquals(t0 + hour, snapshot.nextChangeAfter(t0))
    assertEquals(t0 + 60 * hour, snapshot.nextChangeAfter(t0 + hour))
  }

  @Test fun `before the app's first write it shows the setup texts`() {
    val c = widgetContent(null, t0, "Setup", "Open the app")
    assertEquals(EmptyContent(Mark.APP, "Setup", "Open the app"), c.empty)
    assertNull(c.url)
  }

  @Test fun `marks the empty state overdue when only overdue ones are left`() {
    val overdue = json.replace("\"tint\"},", "\"overdue\"},")
    val c = widgetContent(WidgetSnapshot.parse(overdue)!!, t0 + hour, "", "")
    assertEquals(Mark.ALERT, c.empty.mark)
  }

  @Test fun `rejects another format version or broken JSON`() {
    assertNull(WidgetSnapshot.parse(json.replace("\"v\":1", "\"v\":2")))
    assertNull(WidgetSnapshot.parse("{"))
  }
}
