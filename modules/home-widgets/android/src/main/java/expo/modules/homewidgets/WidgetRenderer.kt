package expo.modules.homewidgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.SpannableString
import android.text.Spanned
import android.text.style.RelativeSizeSpan
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews

/**
 * Builds the widgets' RemoteViews: a small layout (Next up, or the empty state) and a wide one (today's next three
 * under "Today · 3 left today"). Colours come from resources (values/ and values-night/, Material You system colours
 * on Android 12+), so the launcher applies light/dark and wallpaper colours by itself, without a redraw from here.
 */
internal object WidgetRenderer {
  /** From this width (dp) on, a widget shows the wide layout. */
  private const val WIDE_MIN_WIDTH_DP = 250f
  private const val SMALL_MIN_DP = 100f
  /** "AM" / "PM" next to the small layout's big time. */
  private const val DAY_HALF_SCALE = 0.55f

  private val rowIds = listOf(
    Triple(R.id.hw_row_1, R.id.hw_row_1_time, R.id.hw_row_1_title),
    Triple(R.id.hw_row_2, R.id.hw_row_2_time, R.id.hw_row_2_title),
    Triple(R.id.hw_row_3, R.id.hw_row_3_time, R.id.hw_row_3_title),
  )

  /** The views for one widget: Android 12+ picks the layout per size itself; older versions get the one that fits. */
  fun views(context: Context, content: WidgetContent, options: Bundle?): RemoteViews {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      return RemoteViews(
        mapOf(
          SizeF(SMALL_MIN_DP, SMALL_MIN_DP) to small(context, content),
          SizeF(WIDE_MIN_WIDTH_DP, SMALL_MIN_DP) to wide(context, content),
        ),
      )
    }
    // Before Android 12: the narrowest width the widget has (portrait), from the launcher.
    val width = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) ?: 0
    return if (width >= WIDE_MIN_WIDTH_DP) wide(context, content) else small(context, content)
  }

  private fun small(context: Context, c: WidgetContent): RemoteViews {
    val v = RemoteViews(context.packageName, R.layout.hw_widget_small)
    val next = c.next
    v.setOnClickPendingIntent(android.R.id.background, open(context, next?.url ?: c.url))
    if (next != null) {
      v.setViewVisibility(R.id.hw_next, View.VISIBLE)
      v.setViewVisibility(R.id.hw_empty, View.GONE)
      v.setTextViewText(R.id.hw_next_label, c.nextUpLabel)
      v.setTextViewText(R.id.hw_next_title, next.title)
      v.setTextViewText(R.id.hw_next_time, bigTime(next.time))
      v.setTextViewText(R.id.hw_next_count, c.countLabel)
    } else {
      v.setViewVisibility(R.id.hw_next, View.GONE)
      v.setViewVisibility(R.id.hw_empty, View.VISIBLE)
      empty(v, c.empty)
    }
    return v
  }

  private fun wide(context: Context, c: WidgetContent): RemoteViews {
    val v = RemoteViews(context.packageName, R.layout.hw_widget_wide)
    v.setOnClickPendingIntent(android.R.id.background, open(context, c.url))
    if (c.rows.isEmpty()) {
      // Nothing ahead today: the empty state alone (it already names what is left or comes next).
      v.setViewVisibility(R.id.hw_list, View.GONE)
      v.setViewVisibility(R.id.hw_empty, View.VISIBLE)
      empty(v, c.empty)
      return v
    }
    v.setViewVisibility(R.id.hw_list, View.VISIBLE)
    v.setViewVisibility(R.id.hw_empty, View.GONE)
    v.setTextViewText(R.id.hw_today_label, c.todayTitle)
    v.setTextViewText(R.id.hw_count_label, c.countLabel)
    // One time column width for all rows: "13:00" (24-hour) or the wider "1:00 PM".
    val ems = if (c.rows.any { it.time.length > 5 }) 5 else 3
    rowIds.forEachIndexed { i, (rowId, timeId, titleId) ->
      val row = c.rows.getOrNull(i)
      if (row == null) {
        v.setViewVisibility(rowId, View.GONE)
        return@forEachIndexed
      }
      v.setViewVisibility(rowId, View.VISIBLE)
      v.setTextViewText(timeId, row.time)
      v.setInt(timeId, "setMinEms", ems)
      v.setTextViewText(titleId, row.title)
      v.setOnClickPendingIntent(rowId, open(context, row.url))
    }
    val more = c.more
    v.setViewVisibility(R.id.hw_more, if (more == null) View.GONE else View.VISIBLE)
    if (more != null) v.setTextViewText(R.id.hw_more, more)
    return v
  }

  /**
   * The big time of the small layout: "1:30 PM" / "1:30 μ.μ." with the day-half smaller, as clock widgets draw it, so
   * a 12-hour time fits a 2-cell widget on a small phone without being cut. A 24-hour time is left as it is.
   */
  private fun bigTime(time: String): CharSequence {
    val end = time.indexOfLast { it.isDigit() } + 1
    if (end <= 0 || end >= time.length) return time
    return SpannableString(time).apply {
      setSpan(RelativeSizeSpan(DAY_HALF_SCALE), end, time.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
  }

  private fun empty(v: RemoteViews, e: EmptyContent) {
    v.setImageViewResource(
      R.id.hw_empty_icon,
      when (e.mark) {
        Mark.CHECK -> R.drawable.hw_ic_check
        Mark.ALERT -> R.drawable.hw_ic_alert
        Mark.APP -> R.drawable.hw_ic_bell
      },
    )
    v.setTextViewText(R.id.hw_empty_title, e.title)
    v.setTextViewText(R.id.hw_empty_body, e.body)
  }

  /** Opens [url] in the app (the route notifications open), or just the app when null. */
  private fun open(context: Context, url: String?): PendingIntent {
    val intent = if (url == null) {
      // Just the app: brought back as the user left it.
      (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent().setPackage(context.packageName))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    } else {
      // A reminder: a fresh task. Without CLEAR_TASK, when Android has killed the app but kept its task, it recreates
      // the screen from the task's first intent (an older link) and React Native drops the new one, so the wrong
      // reminder opened (seen on the emulator).
      Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
    }
    // Distinct links make distinct PendingIntents (the data URI is part of their identity).
    return PendingIntent.getActivity(
      context,
      0,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }
}
