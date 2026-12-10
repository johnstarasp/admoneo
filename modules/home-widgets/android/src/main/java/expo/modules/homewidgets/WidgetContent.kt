package expo.modules.homewidgets

/** The empty state's mark: a check (all clear), an exclamation mark (only overdue left) or the bell (open the app). */
enum class Mark { CHECK, ALERT, APP }

/** The empty state: nothing coming up today, the snapshot ran out, or the app has not written one yet. */
data class EmptyContent(val mark: Mark, val title: String, val body: String)

/**
 * Everything one draw of a widget needs, decided from the snapshot and the clock alone (no Android types, so it is
 * unit-tested on the JVM). The small layout shows [next] or [empty]; the wide one shows [rows] under "Today" and
 * [countLabel], or [empty] in their place.
 */
data class WidgetContent(
  /** Where a tap on the widget goes; null opens the app. */
  val url: String?,
  /** Next up, only when it is today. */
  val next: WidgetRow?,
  val nextUpLabel: String,
  val countLabel: String,
  val rows: List<WidgetRow>,
  val more: String?,
  val todayTitle: String,
  val empty: EmptyContent,
)

/** What to draw at [now]. [setupTitle]/[setupBody]: shown before the app's first write, in the system language. */
fun widgetContent(snapshot: WidgetSnapshot?, now: Long, setupTitle: String, setupBody: String): WidgetContent {
  val entry = snapshot?.entryAt(now)
  if (snapshot == null || entry == null) {
    val empty = if (snapshot == null) {
      EmptyContent(Mark.APP, setupTitle, setupBody)
    } else {
      EmptyContent(Mark.APP, snapshot.staleTitle, snapshot.staleBody)
    }
    return WidgetContent(
      url = null,
      next = null,
      nextUpLabel = "",
      countLabel = "",
      rows = emptyList(),
      more = null,
      todayTitle = snapshot?.todayTitle.orEmpty(),
      empty = empty,
    )
  }
  return WidgetContent(
    url = entry.url.takeUnless { it == APP_URL },
    next = entry.next?.takeIf { entry.nextToday },
    nextUpLabel = snapshot.nextUpLabel,
    countLabel = entry.countLabel,
    rows = entry.rows,
    more = entry.more,
    todayTitle = snapshot.todayTitle,
    empty = EmptyContent(if (entry.overdue) Mark.ALERT else Mark.CHECK, entry.emptyTitle, entry.emptyBody),
  )
}

/** The app's home link (APP_URL in src/widgets/constants.ts): opened with the app's launch intent instead. */
const val APP_URL = "reminderapp://"
