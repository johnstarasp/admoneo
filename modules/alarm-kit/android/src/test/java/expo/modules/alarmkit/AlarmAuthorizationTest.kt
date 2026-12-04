package expo.modules.alarmkit

import org.junit.Assert.assertEquals
import org.junit.Test

class AlarmAuthorizationTest {
  private val ok = AlarmCapabilities(
    sdkInt = 35,
    notificationsPermissionGranted = true,
    notificationsPermissionAsked = true,
    notificationsEnabled = true,
    canScheduleExactAlarms = true,
    canUseFullScreenIntent = true,
    alarmChannelBlocked = false,
  )

  @Test
  fun unsupportedBelowApi26() {
    assertEquals("unsupported", AlarmAuthorization.map(ok.copy(sdkInt = 25)))
    assertEquals("authorized", AlarmAuthorization.map(ok.copy(sdkInt = 26, canUseFullScreenIntent = false)))
  }

  @Test
  fun notDeterminedUntilPostNotificationsIsAsked() {
    val never = ok.copy(notificationsPermissionGranted = false, notificationsPermissionAsked = false, notificationsEnabled = false)
    assertEquals("notDetermined", AlarmAuthorization.map(never))
    assertEquals("denied", AlarmAuthorization.map(never.copy(notificationsPermissionAsked = true)))
    // Below API 33 there is no runtime permission to ask.
    assertEquals("denied", AlarmAuthorization.map(never.copy(sdkInt = 32)))
  }

  @Test
  fun authorizedNeedsNotificationsExactAlarmsAndFullScreenOn34Plus() {
    assertEquals("authorized", AlarmAuthorization.map(ok))
    assertEquals("denied", AlarmAuthorization.map(ok.copy(notificationsEnabled = false)))
    assertEquals("denied", AlarmAuthorization.map(ok.copy(canScheduleExactAlarms = false)))
    assertEquals("denied", AlarmAuthorization.map(ok.copy(canUseFullScreenIntent = false)))
    assertEquals("authorized", AlarmAuthorization.map(ok.copy(sdkInt = 33, canUseFullScreenIntent = false)))
  }

  @Test
  fun blockedAlarmChannelIsDenied() {
    // The user turned the "alarms" channel off (importance NONE): alarms would never show.
    assertEquals("denied", AlarmAuthorization.map(ok.copy(alarmChannelBlocked = true)))
    assertEquals("denied", AlarmAuthorization.map(ok.copy(sdkInt = 26, alarmChannelBlocked = true)))
  }

  @Test
  fun settingsTargetIsTheScreenForWhatIsOff() {
    assertEquals(AlarmSettingsTarget.EXACT_ALARMS, AlarmAuthorization.settingsTarget(ok.copy(canScheduleExactAlarms = false)))
    assertEquals(
      AlarmSettingsTarget.EXACT_ALARMS,
      AlarmAuthorization.settingsTarget(ok.copy(canScheduleExactAlarms = false, canUseFullScreenIntent = false, notificationsEnabled = false)),
    )
    assertEquals(AlarmSettingsTarget.FULL_SCREEN, AlarmAuthorization.settingsTarget(ok.copy(canUseFullScreenIntent = false)))
    assertEquals(
      AlarmSettingsTarget.FULL_SCREEN,
      AlarmAuthorization.settingsTarget(ok.copy(canUseFullScreenIntent = false, notificationsEnabled = false)),
    )
    assertEquals(AlarmSettingsTarget.NOTIFICATIONS, AlarmAuthorization.settingsTarget(ok.copy(notificationsEnabled = false)))
    assertEquals(
      AlarmSettingsTarget.NOTIFICATIONS,
      AlarmAuthorization.settingsTarget(ok.copy(notificationsPermissionGranted = false)),
    )
    // App notifications on, only our channel off: that channel's screen.
    assertEquals(AlarmSettingsTarget.ALARM_CHANNEL, AlarmAuthorization.settingsTarget(ok.copy(alarmChannelBlocked = true)))
    assertEquals(
      AlarmSettingsTarget.NOTIFICATIONS,
      AlarmAuthorization.settingsTarget(ok.copy(alarmChannelBlocked = true, notificationsEnabled = false)),
    )
    // Exact alarms (API 31+) and full-screen (API 34+) cannot be off on older versions.
    assertEquals(AlarmSettingsTarget.NOTIFICATIONS, AlarmAuthorization.settingsTarget(ok.copy(sdkInt = 30, canScheduleExactAlarms = false, notificationsEnabled = false)))
    assertEquals(AlarmSettingsTarget.APP, AlarmAuthorization.settingsTarget(ok.copy(sdkInt = 33, canUseFullScreenIntent = false)))
    assertEquals(AlarmSettingsTarget.APP, AlarmAuthorization.settingsTarget(ok))
  }
}
