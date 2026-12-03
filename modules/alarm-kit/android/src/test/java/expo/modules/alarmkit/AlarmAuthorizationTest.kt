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
}
