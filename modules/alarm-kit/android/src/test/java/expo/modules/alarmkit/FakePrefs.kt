package expo.modules.alarmkit

import android.content.SharedPreferences

/** In-memory SharedPreferences (strings only) for JVM unit tests. */
class FakePrefs : SharedPreferences {
  val values = HashMap<String, Any?>()

  override fun getAll(): MutableMap<String, *> = HashMap(values)
  override fun getString(key: String, defValue: String?): String? = values[key] as String? ?: defValue
  override fun getStringSet(key: String, defValues: MutableSet<String>?): MutableSet<String>? = defValues
  override fun getInt(key: String, defValue: Int): Int = defValue
  override fun getLong(key: String, defValue: Long): Long = defValue
  override fun getFloat(key: String, defValue: Float): Float = defValue
  override fun getBoolean(key: String, defValue: Boolean): Boolean = defValue
  override fun contains(key: String): Boolean = values.containsKey(key)
  override fun registerOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener) = Unit
  override fun unregisterOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener) = Unit

  override fun edit(): SharedPreferences.Editor = object : SharedPreferences.Editor {
    private val pending = HashMap<String, Any?>()
    override fun putString(key: String, value: String?) = apply { pending[key] = value }
    override fun putStringSet(key: String, values: MutableSet<String>?) = this
    override fun putInt(key: String, value: Int) = this
    override fun putLong(key: String, value: Long) = this
    override fun putFloat(key: String, value: Float) = this
    override fun putBoolean(key: String, value: Boolean) = this
    override fun remove(key: String) = apply { pending[key] = null }
    override fun clear() = this
    override fun commit(): Boolean {
      synchronized(values) { values.putAll(pending) }
      return true
    }
    override fun apply() {
      commit()
    }
  }
}
