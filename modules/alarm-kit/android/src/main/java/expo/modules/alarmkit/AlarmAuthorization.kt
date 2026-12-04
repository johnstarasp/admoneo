package expo.modules.alarmkit

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** What the device allows, read from the system. Kept apart from the mapping so that stays pure. */
data class AlarmCapabilities(
  val sdkInt: Int,
  /** POST_NOTIFICATIONS is granted (always true below API 33, where it is not a runtime permission). */
  val notificationsPermissionGranted: Boolean,
  /** Expo's permission service has asked POST_NOTIFICATIONS before (either answer). */
  val notificationsPermissionAsked: Boolean,
  /** App notifications are switched on in Settings. */
  val notificationsEnabled: Boolean,
  val canScheduleExactAlarms: Boolean,
  val canUseFullScreenIntent: Boolean,
  /** The user turned our `alarms` notification channel off (importance NONE). */
  val alarmChannelBlocked: Boolean,
)

/** The Settings screen that can turn alarms back on, most relevant first (see [AlarmAuthorization.settingsTarget]). */
enum class AlarmSettingsTarget { EXACT_ALARMS, FULL_SCREEN, NOTIFICATIONS, ALARM_CHANNEL, APP }

/**
 * `getAuthorization()` on Android (Plan 2b Global Constraints):
 * - `unsupported` below API 26;
 * - `notDetermined` while POST_NOTIFICATIONS (API 33+) has never been asked;
 * - `authorized` when notifications are enabled AND the `alarms` channel is not blocked AND
 *   exact alarms are allowed AND (API < 34 OR `canUseFullScreenIntent()`);
 * - else `denied`.
 */
object AlarmAuthorization {
  const val MIN_SDK = Build.VERSION_CODES.O // 26

  /**
   * Expo's PermissionsService (expo-modules-core) records every permission it asked in this
   * SharedPreferences file (key: permission name). expo-notifications' `requestPermissionsAsync`
   * and our `requestAuthorization` both go through it, so either prompt counts as asked.
   */
  private const val EXPO_ASKED_PERMISSIONS_PREFS = "expo.modules.permissions.asked"

  fun map(c: AlarmCapabilities): String = when {
    c.sdkInt < MIN_SDK -> "unsupported"
    c.sdkInt >= Build.VERSION_CODES.TIRAMISU && !c.notificationsPermissionGranted && !c.notificationsPermissionAsked ->
      "notDetermined"
    c.notificationsPermissionGranted &&
      c.notificationsEnabled &&
      !c.alarmChannelBlocked &&
      c.canScheduleExactAlarms &&
      (c.sdkInt < Build.VERSION_CODES.UPSIDE_DOWN_CAKE || c.canUseFullScreenIntent) -> "authorized"
    else -> "denied"
  }

  fun current(context: Context): String = map(capabilities(context))

  /**
   * Where Settings → Alarms "Off — Open Settings" goes: exact alarms off (API 31+) → their screen;
   * full-screen alarms off (API 34+) → theirs; notifications off → the app's notification
   * settings; only the `alarms` channel off → that channel's settings; otherwise the app's page.
   */
  fun settingsTarget(c: AlarmCapabilities): AlarmSettingsTarget = when {
    c.sdkInt >= Build.VERSION_CODES.S && !c.canScheduleExactAlarms -> AlarmSettingsTarget.EXACT_ALARMS
    c.sdkInt >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && !c.canUseFullScreenIntent -> AlarmSettingsTarget.FULL_SCREEN
    !c.notificationsPermissionGranted || !c.notificationsEnabled -> AlarmSettingsTarget.NOTIFICATIONS
    c.alarmChannelBlocked -> AlarmSettingsTarget.ALARM_CHANNEL
    else -> AlarmSettingsTarget.APP
  }

  fun capabilities(context: Context): AlarmCapabilities {
    val sdk = Build.VERSION.SDK_INT
    return AlarmCapabilities(
      sdkInt = sdk,
      notificationsPermissionGranted = notificationsPermissionGranted(context),
      notificationsPermissionAsked = notificationsPermissionAsked(context),
      notificationsEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled(),
      canScheduleExactAlarms = canScheduleExactAlarms(context),
      canUseFullScreenIntent = canUseFullScreenIntent(context),
      alarmChannelBlocked = alarmChannelBlocked(context),
    )
  }

  /** The `alarms` channel exists and the user set it to "off" (it is created at the first sync). */
  fun alarmChannelBlocked(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val channel = context.getSystemService(NotificationManager::class.java)
      ?.getNotificationChannel(AlarmNotifications.CHANNEL_ID) ?: return false
    return channel.importance == NotificationManager.IMPORTANCE_NONE
  }

  fun notificationsPermissionGranted(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
      PackageManager.PERMISSION_GRANTED

  private fun notificationsPermissionAsked(context: Context): Boolean =
    context.applicationContext
      .getSharedPreferences(EXPO_ASKED_PERMISSIONS_PREFS, Context.MODE_PRIVATE)
      .getBoolean(Manifest.permission.POST_NOTIFICATIONS, false)

  /**
   * API 31–32: the user-grantable SCHEDULE_EXACT_ALARM; API 33+: USE_EXACT_ALARM is granted at
   * install, so this is true unless the app lacks it. Below 31 exact alarms need no permission.
   */
  fun canScheduleExactAlarms(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    return context.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() ?: false
  }

  /** API 34+: special app access the user (or Play policy) can turn off. Always allowed below. */
  fun canUseFullScreenIntent(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
    return context.getSystemService(NotificationManager::class.java)?.canUseFullScreenIntent() ?: false
  }
}
