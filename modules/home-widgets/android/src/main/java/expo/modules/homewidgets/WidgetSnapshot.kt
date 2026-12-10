package expo.modules.homewidgets

import org.json.JSONArray
import org.json.JSONObject

/** A reminder line: its title, its time ("09:00") and the link that opens it. */
data class WidgetRow(val title: String, val time: String, val url: String)

/**
 * What the widget shows from [at] until the next entry's `at`. Built by the app (src/widgets/android-widget-props.ts)
 * with the same rules as Home; this side only picks the entry whose time has come.
 */
data class WidgetEntry(
  val at: Long,
  val url: String,
  val next: WidgetRow?,
  val nextToday: Boolean,
  val rows: List<WidgetRow>,
  val more: String?,
  val countLabel: String,
  val emptyTitle: String,
  val emptyBody: String,
  val overdue: Boolean,
)

/** The app's last write: the widget's states from now on, and the labels in the app's language. */
data class WidgetSnapshot(
  val entries: List<WidgetEntry>,
  val validUntil: Long,
  val nextUpLabel: String,
  val todayTitle: String,
  val staleTitle: String,
  val staleBody: String,
) {
  /**
   * The entry to show at [now]: the last one whose time has come (the first one if the clock went back before it).
   * Null once the snapshot has run out (past [validUntil]): its last entry may name a reminder whose time has gone.
   */
  fun entryAt(now: Long): WidgetEntry? {
    if (now >= validUntil || entries.isEmpty()) return null
    return entries.lastOrNull { it.at <= now } ?: entries.first()
  }

  /** The next moment after [now] where the widget changes (an entry starts, or the snapshot runs out); null if none. */
  fun nextChangeAfter(now: Long): Long? {
    if (now >= validUntil) return null
    return entries.firstOrNull { it.at > now }?.at ?: validUntil
  }

  companion object {
    /** The format this reader understands (ANDROID_SNAPSHOT_VERSION in src/widgets/constants.ts). */
    const val VERSION = 1

    /** Null for anything that is not a well-formed snapshot of this version (the widget then asks to open the app). */
    fun parse(json: String): WidgetSnapshot? = runCatching {
      val o = JSONObject(json)
      if (o.getInt("v") != VERSION) return null
      val entries = o.getJSONArray("entries").objects().map(::entry).sortedBy { it.at }
      WidgetSnapshot(
        entries = entries,
        validUntil = o.getLong("validUntil"),
        nextUpLabel = o.getString("nextUpLabel"),
        todayTitle = o.getString("todayTitle"),
        staleTitle = o.getString("staleTitle"),
        staleBody = o.getString("staleBody"),
      )
    }.getOrNull()

    private fun entry(o: JSONObject) = WidgetEntry(
      at = o.getLong("at"),
      url = o.getString("url"),
      next = o.optJSONObject("next")?.let(::row),
      nextToday = o.getBoolean("nextToday"),
      rows = o.getJSONArray("rows").objects().map(::row),
      more = o.optString("more").takeIf { o.has("more") && it.isNotEmpty() },
      countLabel = o.getString("countLabel"),
      emptyTitle = o.getString("emptyTitle"),
      emptyBody = o.getString("emptyBody"),
      overdue = o.getString("emptyTone") == "overdue",
    )

    private fun row(o: JSONObject) = WidgetRow(o.getString("title"), o.getString("time"), o.getString("url"))

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
  }
}
