package expo.modules.alarmkit

import android.content.Context
import android.graphics.Typeface

/**
 * The app's Manrope faces for the full-screen alarm, read from the APK's `assets/fonts/`, where the
 * expo-font config plugin embeds the files listed in app.json (Manrope_400Regular.ttf …). A missing
 * file falls back to the system font of the same weight, so the module works without them.
 */
class AlarmFonts private constructor(
  val regular: Typeface,
  val medium: Typeface,
  val semiBold: Typeface,
  val bold: Typeface,
  /** The big clock. */
  val clock: Typeface,
) {
  companion object {
    @Volatile private var cached: AlarmFonts? = null

    fun get(context: Context): AlarmFonts = cached ?: load(context.applicationContext).also { cached = it }

    private fun load(context: Context): AlarmFonts {
      fun face(file: String, fallback: Typeface): Typeface =
        runCatching { Typeface.createFromAsset(context.assets, "fonts/$file") }.getOrNull() ?: fallback
      val medium = face("Manrope_500Medium.ttf", Typeface.create("sans-serif-medium", Typeface.NORMAL))
      return AlarmFonts(
        regular = face("Manrope_400Regular.ttf", Typeface.DEFAULT),
        medium = medium,
        semiBold = face("Manrope_600SemiBold.ttf", Typeface.create("sans-serif-medium", Typeface.NORMAL)),
        bold = face("Manrope_700Bold.ttf", Typeface.DEFAULT_BOLD),
        clock = medium,
      )
    }
  }
}
