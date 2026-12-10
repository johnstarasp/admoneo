package expo.modules.homewidgets

import android.content.Context

/**
 * The app's last snapshot, kept in the app's own SharedPreferences (the widgets are drawn by this process, so no
 * shared container is needed). The parsed copy is kept in memory: a redraw reads it without parsing again.
 */
internal object WidgetStore {
  private const val PREFS = "expo.modules.homewidgets"
  private const val KEY = "snapshot"

  private val lock = Any()
  private var raw: String? = null
  private var parsed: WidgetSnapshot? = null

  /** Stores [json]; false when it is the snapshot already stored (nothing to redraw). */
  fun write(context: Context, json: String): Boolean = synchronized(lock) {
    if (json == read(context).first) return false
    // commit, not apply: the redraw that follows (and a process killed right after) must find it on disk.
    prefs(context).edit().putString(KEY, json).commit()
    raw = json
    parsed = WidgetSnapshot.parse(json)
    true
  }

  /** The stored snapshot; null before the app's first write (or for a format this build cannot read). */
  fun snapshot(context: Context): WidgetSnapshot? = read(context).second

  private fun read(context: Context): Pair<String?, WidgetSnapshot?> = synchronized(lock) {
    if (raw == null) {
      raw = prefs(context).getString(KEY, null)
      parsed = raw?.let(WidgetSnapshot::parse)
    }
    raw to parsed
  }

  private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
