package expo.modules.alarmkit

import java.text.Normalizer
import java.util.Locale

/**
 * Optional labels of the full-screen alarm, localized in JS (EN/EL). Any missing one falls back to
 * English (see [AlarmScreen.labels]). Patterns use `%d` for the number.
 */
data class AlarmScreenLabels(
  /** Small heading above the title, e.g. "Reminder". */
  val reminder: String? = null,
  /** The Done button, e.g. "Done". */
  val done: String? = null,
  /** The Snooze button, e.g. "Snooze %d min" (`%d` = snooze minutes). */
  val snoozeFor: String? = null,
  /** e.g. "snoozed %d×" (`%d` = times already snoozed); hidden when 0. */
  val snoozedCount: String? = null,
)

/** Resolved, display-ready texts of the alarm screen. */
data class AlarmScreenTexts(
  val reminder: String,
  val title: String,
  val note: String?,
  /** Null when the occurrence was never snoozed. */
  val snoozed: String?,
  val done: String,
  val snooze: String,
  val stop: String,
)

/** ARGB colours of the alarm screen. */
data class AlarmScreenColors(
  val background: Int,
  val onBackground: Int,
  val tint: Int,
  val onTint: Int,
)

/**
 * Pure logic of [AlarmActivity] (JVM unit tested): texts with fallbacks, colours, and which ringing
 * occurrence the single alarm screen shows.
 */
object AlarmScreen {
  /**
   * Default colours when JS sent none. They mirror the periwinkle palette in `src/theme/palette.ts`
   * and `src/theme/colors.ts` (roles background / text / tint / onTint; Android dark surface).
   * Keep them in step with those tokens.
   */
  object Defaults {
    val light = AlarmColors(background = "#F5F5FF", onBackground = "#000000", tint = "#8E5BB8", onTint = "#FFFFFF")
    val dark = AlarmColors(background = "#0F0E17", onBackground = "#FFFFFF", tint = "#B4AEF5", onTint = "#1C1C1E")
  }

  // English fallbacks only: JS normally sends every label in the user's language.
  private const val FALLBACK_REMINDER = "Reminder"
  private const val FALLBACK_DONE = "Done"
  private const val FALLBACK_SNOOZE_FOR = "Snooze %d min"
  private const val FALLBACK_STOP = "Stop"
  private const val FALLBACK_SNOOZED_COUNT = "snoozed %d×"

  fun texts(record: StoredAlarm): AlarmScreenTexts {
    val labels = record.screenLabels ?: AlarmScreenLabels()
    return AlarmScreenTexts(
      reminder = labels.reminder.orIfBlank(FALLBACK_REMINDER),
      title = record.title,
      note = record.note?.trim()?.takeIf { it.isNotEmpty() },
      snoozed = if (record.snoozeCount > 0) fill(labels.snoozedCount.orIfBlank(FALLBACK_SNOOZED_COUNT), record.snoozeCount) else null,
      done = labels.done.orIfBlank(record.bothDoneLabel.orIfBlank(FALLBACK_DONE)),
      // Without a localized pattern, the localized plain "Snooze" beats English.
      snooze = fill(labels.snoozeFor.orIfBlank(record.snoozeLabel.orIfBlank(FALLBACK_SNOOZE_FOR)), maxOf(1, record.snoozeMinutes)),
      stop = record.stopLabel.orIfBlank(FALLBACK_STOP),
    )
  }

  /**
   * The record's colours for the system's light / dark mode: [StoredAlarm.colorsDark] at night when
   * sent, else [StoredAlarm.colors]; each unparsable or missing value falls back to [Defaults].
   */
  fun colors(record: StoredAlarm, night: Boolean): AlarmScreenColors {
    val fallback = if (night) Defaults.dark else Defaults.light
    val chosen = (if (night) record.colorsDark ?: record.colors else record.colors) ?: fallback
    fun pick(value: String, default: String) = parseColor(value) ?: parseColor(default)!!
    return AlarmScreenColors(
      background = pick(chosen.background, fallback.background),
      onBackground = pick(chosen.onBackground, fallback.onBackground),
      tint = pick(chosen.tint, fallback.tint),
      onTint = pick(chosen.onTint, fallback.onTint),
    )
  }

  /** `#RGB`, `#RRGGBB` or `#AARRGGBB` to ARGB; null when invalid. (Android's Color is a stub on the JVM.) */
  fun parseColor(hex: String?): Int? {
    val s = hex?.trim()?.removePrefix("#") ?: return null
    if (s.any { Character.digit(it, 16) < 0 }) return null
    val argb = when (s.length) {
      3 -> "FF" + s.map { "$it$it" }.joinToString("")
      6 -> "FF$s"
      8 -> s
      else -> return null
    }
    return argb.toLong(16).toInt()
  }

  /** WCAG relative luminance of an opaque ARGB colour (alpha ignored). */
  fun luminance(argb: Int): Double {
    fun channel(shift: Int): Double {
      val c = ((argb shr shift) and 0xFF) / 255.0
      return if (c <= 0.03928) c / 12.92 else Math.pow((c + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
  }

  /** True when [argb] is light enough for dark status-bar icons (relative luminance > 0.5). */
  fun isLight(argb: Int): Boolean = luminance(argb) > 0.5

  /** WCAG contrast ratio (1..21) of two opaque colours. */
  fun contrast(a: Int, b: Int): Double {
    val la = luminance(a)
    val lb = luminance(b)
    return (maxOf(la, lb) + 0.05) / (minOf(la, lb) + 0.05)
  }

  /**
   * Colour of the small "Reminder" heading: the tint when it reaches 4.5:1 on the background (small
   * text, WCAG AA), else the text colour (e.g. the light periwinkle tint is 4.47:1 on its background).
   */
  fun headingColor(c: AlarmScreenColors): Int = if (contrast(c.tint, c.background) >= 4.5) c.tint else c.onBackground

  /** Minimum time after (re)rendering before a button tap counts (a double tap must not act on the next alarm). */
  const val CLICK_GUARD_MS = 500L

  /**
   * Whether a tap on a button rendered for [renderedId] may act: the screen still shows that
   * occurrence and the guard time since the last render has passed.
   */
  fun acceptsClick(renderedId: String?, shownId: String?, now: Long, renderedAt: Long): Boolean =
    renderedId != null && renderedId == shownId && now - renderedAt >= CLICK_GUARD_MS

  /**
   * The occurrence the alarm screen should show: the most recently due one still ringing, except
   * [handled] (just acted on or stopped, its notification may not be gone yet). Null: close.
   */
  fun nextToShow(ringingIds: Set<String>, records: Map<String, StoredAlarm>, handled: Set<String>): String? =
    ringingIds
      .filter { it !in handled }
      .mapNotNull { records[it] }
      .maxWithOrNull(compareBy<StoredAlarm> { it.fireAt }.thenBy { it.occurrenceId })
      ?.occurrenceId

  /**
   * The locale of the screen's clock and heading: the app's language sent from JS ([StoredAlarm.locale]),
   * else [system] (also for a blank or unknown tag).
   */
  fun locale(record: StoredAlarm, system: Locale): Locale {
    val tag = record.locale?.trim()?.takeIf { it.isNotEmpty() } ?: return system
    val parsed = Locale.forLanguageTag(tag)
    return if (parsed.language.isNullOrEmpty()) system else parsed
  }

  /**
   * The small heading ("Reminder") in capitals for [locale], as the app's overline: in Greek without
   * the tonos (acute) but keeping the dialytika, e.g. "Υπενθύμιση" → "ΥΠΕΝΘΥΜΙΣΗ", "προϊόν" → "ΠΡΟΪΟΝ".
   */
  fun heading(text: String, locale: Locale): String {
    val upper = text.uppercase(locale)
    if (locale.language != "el") return upper
    val stripped = Normalizer.normalize(upper, Normalizer.Form.NFD).replace(TONOS, "")
    return Normalizer.normalize(stripped, Normalizer.Form.NFC)
  }

  /** Combining acute accent (U+0301) and Greek tonos (U+0384 never appears after NFD). */
  private val TONOS = Regex("\u0301")

  /** A time pattern split into the big digits and the small AM/PM marker (null in 24 h patterns). */
  data class TimePatterns(val digits: String, val marker: String?)

  /**
   * Splits a localized best pattern (e.g. "h:mm a", "a h:mm", "HH:mm") into the digits and the AM/PM
   * marker (pattern letter `a`, outside quoted literals).
   */
  fun timePatterns(pattern: String): TimePatterns {
    val digits = StringBuilder()
    var quoted = false
    var marker = false
    for (ch in pattern) {
      if (ch == '\'') quoted = !quoted
      if (!quoted && ch == 'a') marker = true else digits.append(ch)
    }
    return TimePatterns(digits.toString().trim(), if (marker) "a" else null)
  }

  private fun fill(pattern: String, n: Int) = if ("%d" in pattern) pattern.replace("%d", n.toString()) else pattern

  private fun String?.orIfBlank(fallback: String) = if (this.isNullOrBlank()) fallback else this
}
