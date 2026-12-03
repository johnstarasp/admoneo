package expo.modules.alarmkit

import java.security.MessageDigest

/**
 * Deterministic per-occurrence ids, so re-syncing the same occurrence replaces (never duplicates)
 * its alarm and notification across launches and reboots.
 *
 * Same input as the iOS `AlarmId.uuid(for:)`: SHA-256 of `"reminderapp.alarm:" + occurrenceId`
 * (UTF-8). Mirrored and pinned by `__tests__/alarm-id.test.ts` and `AlarmIdsTest`.
 */
object AlarmIds {
  private const val PREFIX = "reminderapp.alarm:"

  /** PendingIntent request code and notification id: first 4 bytes big-endian, sign bit cleared. */
  fun requestCode(occurrenceId: String): Int {
    val digest = MessageDigest.getInstance("SHA-256").digest((PREFIX + occurrenceId).toByteArray(Charsets.UTF_8))
    val value = ((digest[0].toInt() and 0xff) shl 24) or
      ((digest[1].toInt() and 0xff) shl 16) or
      ((digest[2].toInt() and 0xff) shl 8) or
      (digest[3].toInt() and 0xff)
    return value and 0x7fffffff
  }
}
