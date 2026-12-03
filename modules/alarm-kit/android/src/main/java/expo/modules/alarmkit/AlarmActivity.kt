package expo.modules.alarmkit

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.lang.ref.WeakReference

/**
 * Full-screen alarm over the lock screen (manifest: showWhenLocked, turnScreenOn, singleInstance,
 * AppCompat DayNight NoActionBar theme), opened by the ringing notification's full-screen intent.
 * The sound is the notification's; this screen only shows the alarm and sends Done / Snooze / Stop
 * through the same [AlarmEngine] path as the notification buttons.
 *
 * Plan 2b Task 2 keeps the UI minimal (title and the three buttons); Task 3 builds the real screen.
 */
class AlarmActivity : AppCompatActivity() {
  private var occurrenceId: String? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    show(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    show(intent)
  }

  override fun onDestroy() {
    if (current?.get() === this) current = null
    super.onDestroy()
  }

  private fun show(intent: Intent) {
    val id = AlarmScheduler.occurrenceIdOf(intent)
    val record = id?.let { AlarmStore.get(this).record(it) }
    // Opened late (already handled, or a stale intent): nothing to show.
    if (id == null || record == null || id !in AlarmNotifications.ringingOccurrenceIds(this)) {
      finishAndRemoveTask()
      return
    }
    occurrenceId = id
    current = WeakReference(this)
    val pad = (24 * resources.displayMetrics.density).toInt()
    val layout = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(pad, pad, pad, pad)
    }
    layout.addView(TextView(this).apply {
      text = record.title
      textSize = 28f
      gravity = Gravity.CENTER
    })
    fun button(label: String, action: String) = Button(this).apply {
      text = label
      setOnClickListener {
        AlarmEngine.handleAction(applicationContext, id, action)
        finishAndRemoveTask()
      }
    }
    layout.addView(button(record.bothDoneLabel, AlarmScheduler.ACTION_DONE))
    layout.addView(button(record.snoozeLabel, AlarmScheduler.ACTION_SNOOZE))
    layout.addView(button(record.stopLabel, AlarmScheduler.ACTION_STOP))
    setContentView(layout)
  }

  companion object {
    /** The alarm screen showing now (main thread only). singleInstance: at most one. */
    private var current: WeakReference<AlarmActivity>? = null

    /** Closes the alarm screen if it shows one of these occurrences. Safe from any thread. */
    internal fun finishFor(occurrenceIds: Collection<String>) {
      if (occurrenceIds.isEmpty()) return
      val ids = occurrenceIds.toSet()
      Handler(Looper.getMainLooper()).post {
        val activity = current?.get() ?: return@post
        if (activity.occurrenceId in ids && !activity.isFinishing) activity.finishAndRemoveTask()
      }
    }
  }
}
