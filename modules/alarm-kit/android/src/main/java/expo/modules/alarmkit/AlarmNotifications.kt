package expo.modules.alarmkit

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import expo.modules.notifications.notifications.model.NotificationContent
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.NotificationsService
import org.json.JSONObject
import java.util.Date
import expo.modules.notifications.notifications.model.Notification as ExpoNotification

/** Channel name/description in the user's language, passed from JS at sync time. */
data class AlarmChannelStrings(val name: String, val description: String?)

/**
 * The ringing alarm is an insistent, full-screen notification on the `alarms` channel (alarm audio
 * usage, so it plays on the alarm stream at alarm volume). No foreground service: the sound is the
 * notification's own, repeated by FLAG_INSISTENT until it is cancelled (Done / Snooze / Stop /
 * auto-stop / `stop()`).
 */
internal object AlarmNotifications {
  const val CHANNEL_ID = "alarms"

  /**
   * Tag prefix of our ringing notifications. The tag names the occurrence (id = its request code),
   * so two occurrences whose request codes collide never replace or cancel each other.
   */
  private const val TAG_PREFIX = "expo.modules.alarmkit.ringing:"

  private fun tag(occurrenceId: String) = TAG_PREFIX + occurrenceId

  /** The JS scheduler's notification channel and category ("Both" follow-up). */
  private const val REMINDERS_CHANNEL_ID = "reminders"
  private const val REMINDER_CATEGORY = "reminder"

  /** Only used when JS never passed localized strings (e.g. first ring after an update). */
  private const val FALLBACK_CHANNEL_NAME = "Alarms"

  private val VIBRATION = longArrayOf(0, 800, 600, 800, 600)

  // expo-notifications' manifest meta-data (its config plugin's `icon` / `color`).
  private const val META_ICON = "expo.modules.notifications.default_notification_icon"
  private const val META_COLOR = "expo.modules.notifications.default_notification_color"

  private fun manager(context: Context): NotificationManager =
    context.getSystemService(NotificationManager::class.java)

  /**
   * Creates the channel, or renames it when [strings] is given. Sound, importance and vibration
   * of an existing channel are the user's to change and cannot be updated by the app.
   */
  fun ensureChannel(context: Context, strings: AlarmChannelStrings?) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return // no channels (and no alarms) below 26
    val nm = manager(context)
    val existing = nm.getNotificationChannel(CHANNEL_ID)
    if (existing != null && strings == null) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      strings?.name?.takeIf { it.isNotBlank() } ?: existing?.name ?: FALLBACK_CHANNEL_NAME,
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      description = strings?.description ?: existing?.description
      val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      setSound(
        sound,
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      enableVibration(true)
      vibrationPattern = VIBRATION
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    nm.createNotificationChannel(channel)
  }

  private fun smallIcon(context: Context): Int {
    val meta = runCatching {
      context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA).metaData
    }.getOrNull()
    val icon = meta?.getInt(META_ICON, 0) ?: 0
    return if (icon != 0) icon else context.applicationInfo.icon
  }

  private fun accentColor(context: Context): Int? {
    val meta = runCatching {
      context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA).metaData
    }.getOrNull()
    val res = meta?.getInt(META_COLOR, 0) ?: 0
    return if (res != 0) runCatching { ContextCompat.getColor(context, res) }.getOrNull() else null
  }

  /** Posts (or replaces) the ringing notification of [record]. */
  fun postRinging(context: Context, record: StoredAlarm) {
    ensureChannel(context, null)
    val id = record.occurrenceId
    val fullScreen = AlarmScheduler.activityPendingIntent(context, id)
    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(smallIcon(context))
      .setContentTitle(record.title)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setShowWhen(true)
      .setWhen(record.fireAt)
      .setContentIntent(fullScreen)
      .setFullScreenIntent(fullScreen, true)
      .setDeleteIntent(AlarmScheduler.actionPendingIntent(context, id, AlarmScheduler.ACTION_STOP))
      .addAction(0, record.bothDoneLabel, AlarmScheduler.actionPendingIntent(context, id, AlarmScheduler.ACTION_DONE))
      .addAction(0, record.snoozeLabel, AlarmScheduler.actionPendingIntent(context, id, AlarmScheduler.ACTION_SNOOZE))
      .addAction(0, record.stopLabel, AlarmScheduler.actionPendingIntent(context, id, AlarmScheduler.ACTION_STOP))
      .addExtras(Bundle().apply { putString(AlarmScheduler.EXTRA_OCCURRENCE_ID, id) })
    record.note?.takeIf { it.isNotBlank() }?.let { builder.setContentText(it) }
    accentColor(context)?.let { builder.setColor(it) }
    val notification = builder.build()
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    manager(context).notify(tag(id), AlarmIds.requestCode(id), notification)
  }

  fun cancelRinging(context: Context, occurrenceId: String) {
    manager(context).cancel(tag(occurrenceId), AlarmIds.requestCode(occurrenceId))
  }

  /** Occurrences whose alarm notification is showing now. */
  fun ringingOccurrenceIds(context: Context): Set<String> =
    runCatching {
      manager(context).activeNotifications
        .mapNotNull { it.tag?.takeIf { t -> t.startsWith(TAG_PREFIX) }?.removePrefix(TAG_PREFIX) }
        .toSet()
    }.getOrDefault(emptySet())

  /**
   * "Both" mode, after Stop: the same notification the JS scheduler would have posted for this
   * occurrence (identifier = occurrenceId, category `reminder`, channel `reminders`, data
   * `{ occurrenceId, reminderId, fireAt }`), presented through expo-notifications itself. Its
   * Done/Snooze buttons therefore come from the JS-registered category and their responses reach
   * the existing JS handling (listener, launch response, Android background task) unchanged.
   */
  fun postBothFollowUp(context: Context, record: StoredAlarm, now: Long) {
    val content = NotificationContent.Builder()
      .setTitle(record.title)
      .setText(record.note)
      .setCategoryId(REMINDER_CATEGORY)
      .setAutoDismiss(true)
      .setBody(
        JSONObject()
          .put("occurrenceId", record.occurrenceId)
          .put("reminderId", record.reminderId)
          .put("fireAt", record.fireAt),
      )
      .build()
    val request = NotificationRequest(record.occurrenceId, content, DateTrigger(REMINDERS_CHANNEL_ID, record.fireAt))
    NotificationsService.present(context, ExpoNotification(request, Date(now)))
  }
}
