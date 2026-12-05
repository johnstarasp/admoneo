package expo.modules.alarmkit

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/** Theme colours of the full-screen alarm (hex strings from JS theme tokens). */
data class AlarmColors(
  val background: String,
  val onBackground: String,
  val tint: String,
  val onTint: String,
)

/**
 * What we scheduled for one occurrence. Persisted so receivers (which may run while JS is not
 * loaded, after a reboot or an app kill) know the title, mode, snooze length and labels.
 * Mirrors `NativeAlarm` in `src/AlarmKit.types.ts`.
 */
data class StoredAlarm(
  val occurrenceId: String,
  val reminderId: String,
  /** Epoch milliseconds. */
  val fireAt: Long,
  val title: String,
  /** "alarm" | "both" */
  val mode: String,
  val snoozeMinutes: Int,
  val stopLabel: String,
  val snoozeLabel: String,
  val bothDoneLabel: String,
  val bothSnoozeLabel: String,
  val note: String? = null,
  val snoozeCount: Int = 0,
  /** Light colours, or the only ones (the user forced a theme). */
  val colors: AlarmColors? = null,
  /** Dark-mode colours, used when the system is in night mode. */
  val colorsDark: AlarmColors? = null,
  /** Full-screen alarm texts; null or blank values fall back (see [AlarmScreen.texts]). */
  val screenLabels: AlarmScreenLabels? = null,
  /** BCP 47 tag of the app's language (e.g. "el-GR") for the screen's clock; null = system locale. */
  val locale: String? = null,
)

/** One native action JS has not drained yet. Mirrors `AlarmAction` in `src/AlarmKit.types.ts`. */
data class StoredAction(
  val key: String,
  val occurrenceId: String,
  /** "snooze" | "stop" | "done" */
  val action: String,
  /** Epoch milliseconds. */
  val at: Long,
) {
  fun toMap(): Map<String, Any> =
    mapOf("key" to key, "occurrenceId" to occurrenceId, "action" to action, "at" to at.toDouble())

  companion object {
    /** Key `<occurrenceId>:<action>:<at>` as on iOS; `at` in whole milliseconds. */
    fun of(occurrenceId: String, action: String, at: Long): StoredAction =
      StoredAction("$occurrenceId:$action:$at", occurrenceId, action, at)
  }
}

/** JSON encoding of the store's two values. Pure (org.json only) so it is JVM unit tested. */
object AlarmCodec {
  fun encodeRecords(records: Map<String, StoredAlarm>): String {
    val obj = JSONObject()
    for ((id, r) in records) obj.put(id, encodeAlarm(r))
    return obj.toString()
  }

  /** Corrupt or unknown entries are dropped (a bad value must never crash a receiver). */
  fun decodeRecords(json: String?): Map<String, StoredAlarm> {
    if (json.isNullOrEmpty()) return emptyMap()
    val obj = runCatching { JSONObject(json) }.getOrNull() ?: return emptyMap()
    val out = LinkedHashMap<String, StoredAlarm>()
    for (id in obj.keys()) {
      val alarm = obj.optJSONObject(id)?.let(::decodeAlarm) ?: continue
      if (alarm.occurrenceId == id) out[id] = alarm
    }
    return out
  }

  fun encodeActions(actions: List<StoredAction>): String {
    val arr = JSONArray()
    for (a in actions) {
      arr.put(JSONObject().put("key", a.key).put("occurrenceId", a.occurrenceId).put("action", a.action).put("at", a.at))
    }
    return arr.toString()
  }

  fun decodeActions(json: String?): List<StoredAction> {
    if (json.isNullOrEmpty()) return emptyList()
    val arr = runCatching { JSONArray(json) }.getOrNull() ?: return emptyList()
    val out = ArrayList<StoredAction>(arr.length())
    for (i in 0 until arr.length()) {
      val o = arr.optJSONObject(i) ?: continue
      val key = o.optString("key")
      val occurrenceId = o.optString("occurrenceId")
      val action = o.optString("action")
      if (key.isEmpty() || occurrenceId.isEmpty() || action !in ACTIONS || !o.has("at")) continue
      out.add(StoredAction(key, occurrenceId, action, o.optLong("at")))
    }
    return out
  }

  private val ACTIONS = setOf("snooze", "stop", "done")

  private fun encodeAlarm(r: StoredAlarm): JSONObject {
    val o = JSONObject()
      .put("occurrenceId", r.occurrenceId)
      .put("reminderId", r.reminderId)
      .put("fireAt", r.fireAt)
      .put("title", r.title)
      .put("mode", r.mode)
      .put("snoozeMinutes", r.snoozeMinutes)
      .put("stopLabel", r.stopLabel)
      .put("snoozeLabel", r.snoozeLabel)
      .put("bothDoneLabel", r.bothDoneLabel)
      .put("bothSnoozeLabel", r.bothSnoozeLabel)
      .put("snoozeCount", r.snoozeCount)
    r.note?.let { o.put("note", it) }
    r.colors?.let { o.put("colors", encodeColors(it)) }
    r.colorsDark?.let { o.put("colorsDark", encodeColors(it)) }
    r.screenLabels?.let {
      val l = JSONObject()
      it.reminder?.let { v -> l.put("reminder", v) }
      it.done?.let { v -> l.put("done", v) }
      it.snoozeFor?.let { v -> l.put("snoozeFor", v) }
      it.snoozedCount?.let { v -> l.put("snoozedCount", v) }
      o.put("screenLabels", l)
    }
    r.locale?.let { o.put("locale", it) }
    return o
  }

  private fun decodeAlarm(o: JSONObject): StoredAlarm? {
    val occurrenceId = o.optString("occurrenceId")
    if (occurrenceId.isEmpty() || !o.has("fireAt")) return null
    val screenLabels = o.optJSONObject("screenLabels")?.let {
      AlarmScreenLabels(
        reminder = it.optStringOrNull("reminder"),
        done = it.optStringOrNull("done"),
        snoozeFor = it.optStringOrNull("snoozeFor"),
        snoozedCount = it.optStringOrNull("snoozedCount"),
      )
    }
    return StoredAlarm(
      occurrenceId = occurrenceId,
      reminderId = o.optString("reminderId"),
      fireAt = o.optLong("fireAt"),
      title = o.optString("title"),
      mode = if (o.optString("mode") == "both") "both" else "alarm",
      snoozeMinutes = o.optInt("snoozeMinutes", 10),
      stopLabel = o.optString("stopLabel"),
      snoozeLabel = o.optString("snoozeLabel"),
      bothDoneLabel = o.optString("bothDoneLabel"),
      bothSnoozeLabel = o.optString("bothSnoozeLabel"),
      note = o.optStringOrNull("note"),
      snoozeCount = o.optInt("snoozeCount", 0),
      colors = o.optJSONObject("colors")?.let(::decodeColors),
      colorsDark = o.optJSONObject("colorsDark")?.let(::decodeColors),
      screenLabels = screenLabels,
      locale = o.optStringOrNull("locale"),
    )
  }

  private fun encodeColors(c: AlarmColors): JSONObject = JSONObject()
    .put("background", c.background)
    .put("onBackground", c.onBackground)
    .put("tint", c.tint)
    .put("onTint", c.onTint)

  private fun decodeColors(o: JSONObject) = AlarmColors(
    o.optString("background"),
    o.optString("onBackground"),
    o.optString("tint"),
    o.optString("onTint"),
  )

  private fun JSONObject.optStringOrNull(name: String): String? = if (has(name) && !isNull(name)) optString(name) else null
}

/**
 * Alarm records keyed by occurrenceId plus a FIFO queue of actions, in the SharedPreferences file
 * `reminderapp.alarmkit` (same name as the iOS UserDefaults suite). Every read-modify-write holds
 * one lock: the module (JS / async queue threads) and the receivers (main thread) share the
 * process-wide instance. Writes use `commit()` so a receiver's change is on disk before the
 * process may be killed.
 */
class AlarmStore internal constructor(private val prefs: SharedPreferences) {
  private val lock = Any()

  // records

  fun records(): Map<String, StoredAlarm> = synchronized(lock) { readRecords() }

  fun record(occurrenceId: String): StoredAlarm? = synchronized(lock) { readRecords()[occurrenceId] }

  fun put(record: StoredAlarm) {
    synchronized(lock) {
      val all = readRecords().toMutableMap()
      all[record.occurrenceId] = record
      writeRecords(all)
    }
  }

  fun remove(occurrenceId: String): StoredAlarm? = synchronized(lock) {
    val all = readRecords().toMutableMap()
    val removed = all.remove(occurrenceId)
    if (removed != null) writeRecords(all)
    removed
  }

  // actions

  /** Appends an action (once per key), dropping the oldest beyond [MAX_ACTIONS]. */
  fun enqueue(action: StoredAction): StoredAction = synchronized(lock) {
    val queue = readActions().toMutableList()
    if (queue.none { it.key == action.key }) queue.add(action)
    while (queue.size > MAX_ACTIONS) queue.removeAt(0)
    writeActions(queue)
    action
  }

  /** Returns and clears the queue. */
  fun drain(): List<StoredAction> = synchronized(lock) {
    val queue = readActions()
    if (queue.isNotEmpty()) writeActions(emptyList())
    queue
  }

  /** Occurrences with any native action JS has not drained yet. */
  fun pendingActionOccurrenceIds(): Set<String> = synchronized(lock) { readActions().map { it.occurrenceId }.toSet() }

  /** Occurrences with a native snooze JS has not drained yet. */
  fun pendingSnoozeOccurrenceIds(): Set<String> =
    synchronized(lock) { readActions().filter { it.action == "snooze" }.map { it.occurrenceId }.toSet() }

  // persistence (call with the lock held)

  private fun readRecords() = AlarmCodec.decodeRecords(prefs.getString(RECORDS_KEY, null))

  private fun writeRecords(records: Map<String, StoredAlarm>) {
    prefs.edit().putString(RECORDS_KEY, AlarmCodec.encodeRecords(records)).commit()
  }

  private fun readActions() = AlarmCodec.decodeActions(prefs.getString(ACTIONS_KEY, null))

  private fun writeActions(actions: List<StoredAction>) {
    prefs.edit().putString(ACTIONS_KEY, AlarmCodec.encodeActions(actions)).commit()
  }

  companion object {
    const val PREFS_NAME = "reminderapp.alarmkit"
    const val MAX_ACTIONS = 200
    private const val RECORDS_KEY = "records.v1"
    private const val ACTIONS_KEY = "actions.v1"

    @Volatile private var instance: AlarmStore? = null

    fun get(context: Context): AlarmStore =
      instance ?: synchronized(this) {
        instance ?: AlarmStore(
          context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE),
        ).also { instance = it }
      }
  }
}
