package expo.modules.alarmkit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.lang.ref.WeakReference
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Full-screen alarm over the lock screen (manifest: showWhenLocked, turnScreenOn, singleInstance,
 * AppCompat DayNight NoActionBar theme), opened by the ringing notification's full-screen intent.
 * The sound is the notification's; this screen shows the alarm (spec §7.1: big current time,
 * "Reminder", title, note, "snoozed N×", Done / Snooze N min / Stop) and sends the buttons through
 * the same [AlarmEngine] path as the notification buttons. Back = Stop.
 *
 * One screen at most (singleInstance). It always shows the most recently due ringing occurrence: a
 * newer alarm firing while it is open replaces the content ([showIfOpen] / [onNewIntent]); when the
 * shown one is handled or stopped, it moves on to another still ringing, else it closes.
 *
 * Plain Views (no Compose), the app's Manrope font when embedded ([AlarmFonts]), sizes in sp (font
 * scale) inside a ScrollView, touch targets of at least 56 dp. Texts come from the record (JS i18n), colours from the record per system
 * light / dark mode ([AlarmScreen.colors]); the clock and heading use the app's language
 * ([AlarmScreen.locale]), 12 / 24 h the system setting (the same one the app reads).
 */
class AlarmActivity : AppCompatActivity() {
  private var occurrenceId: String? = null
  private var timeView: TextView? = null
  private var amPmView: TextView? = null
  /** The shown record's locale (app language) for the clock. */
  private var locale: Locale = Locale.getDefault()
  /** Every minute (TIME_TICK), and on clock / time-zone changes. */
  private val clock = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = updateTime()
  }
  private var clockRegistered = false
  /** Uptime of the last render: taps right after it are ignored ([AlarmScreen.acceptsClick]). */
  private var renderedAt = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) {
      // minSdk is 24; the manifest's showWhenLocked / turnScreenOn only exist from API 27. The
      // keyguard is never dismissed: the buttons work over it.
      @Suppress("DEPRECATION")
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = act(occurrenceId, AlarmScheduler.ACTION_STOP)
    })
    // Recreated (configuration change, process restore): the occurrence shown before, if still
    // ringing; else the intent's; else the newest ringing one (see show()).
    show(savedInstanceState?.getString(STATE_OCCURRENCE_ID) ?: AlarmScheduler.occurrenceIdOf(intent))
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    occurrenceId?.let { outState.putString(STATE_OCCURRENCE_ID, it) }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    // A newer alarm's full-screen intent: show it (the older one keeps ringing in the shade).
    show(AlarmScheduler.occurrenceIdOf(intent))
  }

  override fun onStart() {
    super.onStart()
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_TIME_TICK)
      addAction(Intent.ACTION_TIME_CHANGED)
      addAction(Intent.ACTION_TIMEZONE_CHANGED)
    }
    // System broadcasts only: not exported.
    ContextCompat.registerReceiver(this, clock, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    clockRegistered = true
    updateTime()
  }

  override fun onStop() {
    if (clockRegistered) unregisterReceiver(clock)
    clockRegistered = false
    super.onStop()
  }

  override fun onDestroy() {
    if (current?.get() === this) current = null
    super.onDestroy()
  }

  /**
   * Done / Snooze / Stop on the screen rendered for [renderedId]: apply once in the engine, then the
   * next ringing alarm or close. Ignored when the screen has since switched to another occurrence or
   * was just re-rendered (a double tap must not act on the next alarm).
   */
  private fun act(renderedId: String?, action: String) {
    if (occurrenceId == null) return finishAndRemoveTask()
    if (!AlarmScreen.acceptsClick(renderedId, occurrenceId, SystemClock.uptimeMillis(), renderedAt)) return
    val id = renderedId ?: return
    AlarmEngine.handleAction(applicationContext, id, action)
    advance(setOf(id))
  }

  /** The shown occurrence is gone: show the newest one still ringing, or close. */
  private fun advance(handled: Set<String>) {
    val next = AlarmScreen.nextToShow(
      AlarmNotifications.ringingOccurrenceIds(this),
      AlarmStore.get(this).records(),
      handled,
    )
    if (next != null) show(next, advancing = handled) else finishAndRemoveTask()
  }

  /**
   * [knownRinging]: the engine has just posted its notification, which may not be listed as active
   * yet (NotificationManager posts asynchronously).
   */
  /**
   * [advancing]: called from [advance] with the occurrences already passed over; if [id] is not
   * ringing after all, keep advancing instead of leaving a dead screen.
   */
  private fun show(id: String?, knownRinging: Boolean = false, advancing: Set<String>? = null) {
    val record = id?.let { AlarmStore.get(this).record(it) }
    // Opened late (already handled, or a stale intent): show another ringing alarm or close.
    val ringing = record != null &&
      if (knownRinging) AlarmPlanner.shouldRing(record, System.currentTimeMillis()) else id in AlarmNotifications.ringingOccurrenceIds(this)
    if (id == null || record == null || !ringing) {
      when {
        advancing != null -> advance(advancing + setOfNotNull(id))
        occurrenceId == null -> advance(setOfNotNull(id)) // nothing shown yet
      }
      return
    }
    occurrenceId = id
    current = WeakReference(this)
    render(record)
  }

  // UI

  private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics)

  private fun render(record: StoredAlarm) {
    val night = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    val c = AlarmScreen.colors(record, night)
    val t = AlarmScreen.texts(record)
    locale = AlarmScreen.locale(record, Locale.getDefault())
    val fonts = AlarmFonts.get(this)
    val muted = ColorUtils.setAlphaComponent(c.onBackground, 0xB3) // 70 %

    title = t.title // window title: TalkBack announces it when the screen appears
    val bars = if (AlarmScreen.isLight(c.background)) {
      SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
    } else {
      SystemBarStyle.dark(Color.TRANSPARENT)
    }
    enableEdgeToEdge(bars, bars)
    window.decorView.setBackgroundColor(c.background)

    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      val pad = dp(24).toInt()
      setPadding(pad, dp(32).toInt(), pad, dp(24).toInt())
    }
    fun spacer(minDp: Int) = View(this).apply {
      layoutParams = LinearLayout.LayoutParams(1, dp(minDp).toInt(), 1f)
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    fun text(sizeSp: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
      setTextColor(color)
      typeface = if (bold) fonts.bold else fonts.regular
      gravity = Gravity.CENTER
      textAlignment = View.TEXT_ALIGNMENT_CENTER
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
    }

    // Big current time (12 / 24 h per system), AM/PM smaller beside it.
    val timeRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      isBaselineAligned = true
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
      // One TalkBack stop reading the whole time.
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
      isFocusable = true
    }
    timeView = TextView(this).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 84f)
      setTextColor(c.onBackground)
      typeface = fonts.clock
      includeFontPadding = false
      maxLines = 1
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    amPmView = TextView(this).apply {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      setTextColor(muted)
      typeface = fonts.medium
      maxLines = 1
      setPadding(dp(6).toInt(), 0, 0, 0)
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    timeRow.addView(timeView)
    timeRow.addView(amPmView)
    updateTime()

    column.addView(spacer(16))
    column.addView(timeRow)
    column.addView(spacer(32))

    column.addView(text(14f, AlarmScreen.headingColor(c), bold = true).apply {
      text = AlarmScreen.heading(t.reminder, locale)
      contentDescription = t.reminder
      letterSpacing = 0.12f
    })
    column.addView(text(30f, c.onBackground, bold = true).apply {
      text = t.title
      setPadding(0, dp(8).toInt(), 0, 0)
      ViewCompat.setAccessibilityHeading(this, true)
    })
    t.note?.let { note ->
      column.addView(text(18f, muted).apply {
        text = note
        setPadding(0, dp(12).toInt(), 0, 0)
        maxLines = 6
        ellipsize = TextUtils.TruncateAt.END
      })
    }
    t.snoozed?.let { snoozed ->
      column.addView(text(15f, muted).apply {
        text = snoozed
        setPadding(0, dp(12).toInt(), 0, 0)
      })
    }
    column.addView(spacer(40))

    column.addView(button(t.done, c.onTint, filled(c.tint, c.onTint), AlarmScheduler.ACTION_DONE, fonts.bold))
    column.addView(button(t.snooze, c.onBackground, outlined(c.tint, c.onBackground), AlarmScheduler.ACTION_SNOOZE, fonts.semiBold, top = 12))
    column.addView(button(t.stop, c.onBackground, textOnly(c.onBackground), AlarmScheduler.ACTION_STOP, fonts.semiBold, top = 8))

    val scroll = ScrollView(this).apply {
      isFillViewport = true
      setBackgroundColor(c.background)
      addView(column, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }
    // Edge to edge: keep the content clear of the status / navigation bars and cutouts.
    ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      insets
    }
    setContentView(scroll)
    renderedAt = SystemClock.uptimeMillis()
  }

  private fun button(label: String, textColor: Int, bg: Drawable, action: String, face: Typeface, top: Int = 0) =
    Button(this).apply {
      text = label
      contentDescription = label
      isAllCaps = false
      stateListAnimator = null
      background = bg
      setTextColor(textColor)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      typeface = face
      minHeight = dp(56).toInt()
      minimumHeight = dp(56).toInt()
      val v = dp(12).toInt()
      setPadding(dp(16).toInt(), v, dp(16).toInt(), v)
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
        topMargin = dp(top).toInt()
      }
      val renderedId = occurrenceId
      setOnClickListener { act(renderedId, action) }
    }

  private fun shape(fill: Int, strokeColor: Int? = null) = GradientDrawable().apply {
    cornerRadius = dp(28)
    setColor(fill)
    strokeColor?.let { setStroke(dp(2).toInt(), it) }
  }

  private fun ripple(on: Int, content: Drawable?, mask: Drawable?) =
    RippleDrawable(ColorStateList.valueOf(ColorUtils.setAlphaComponent(on, 0x33)), content, mask)

  private fun filled(fill: Int, on: Int) = ripple(on, shape(fill), null)

  private fun outlined(stroke: Int, on: Int) = ripple(on, shape(Color.TRANSPARENT, stroke), shape(Color.WHITE))

  private fun textOnly(on: Int) = ripple(on, null, shape(Color.WHITE))

  private fun updateTime() {
    val time = timeView ?: return
    val now = Date()
    // 12 / 24 h: the system setting (expo-localization's uses24hourClock, which the app follows);
    // the pattern and AM/PM text in the app's language.
    val is24 = DateFormat.is24HourFormat(this)
    val pattern = DateFormat.getBestDateTimePattern(locale, if (is24) "Hm" else "hm")
    // The digits big; the AM/PM marker small beside them.
    val parts = AlarmScreen.timePatterns(pattern)
    time.text = SimpleDateFormat(parts.digits, locale).format(now)
    amPmView?.apply {
      text = parts.marker?.takeUnless { is24 }?.let { SimpleDateFormat(it, locale).format(now) } ?: ""
      visibility = if (text.isNullOrEmpty()) View.GONE else View.VISIBLE
    }
    (time.parent as? View)?.contentDescription = SimpleDateFormat(pattern, locale).format(now)
  }

  companion object {
    private const val STATE_OCCURRENCE_ID = "expo.modules.alarmkit.state.OCCURRENCE_ID"

    /** The alarm screen showing now (main thread only). singleInstance: at most one. */
    private var current: WeakReference<AlarmActivity>? = null

    /**
     * These occurrences stopped ringing (action, JS `stop`, sync removal, reschedule): if the screen
     * shows one of them it moves to another ringing alarm or closes. Safe from any thread.
     */
    internal fun finishFor(occurrenceIds: Collection<String>) {
      if (occurrenceIds.isEmpty()) return
      val ids = occurrenceIds.toSet()
      Handler(Looper.getMainLooper()).post {
        val activity = current?.get() ?: return@post
        if (activity.occurrenceId in ids && !activity.isFinishing) activity.advance(ids)
      }
    }

    /**
     * A newer alarm started ringing: an open screen switches to it (the full-screen intent alone
     * may not reach an activity already in front). Safe from any thread.
     */
    internal fun showIfOpen(occurrenceId: String) {
      Handler(Looper.getMainLooper()).post {
        val activity = current?.get() ?: return@post
        if (!activity.isFinishing && activity.occurrenceId != occurrenceId) {
          activity.show(occurrenceId, knownRinging = true)
        }
      }
    }
  }
}
