import CryptoKit
import Foundation

/// Deterministic AlarmKit id per occurrence, so editing a reminder replaces its alarm instead of
/// adding a second one, and intents can find the alarm again after a relaunch.
///
/// Algorithm: SHA-256 of the UTF-8 bytes of `"reminderapp.alarm:" + occurrenceId`, first 16 bytes,
/// then RFC 4122 version 5 (`byte[6] = byte[6] & 0x0F | 0x50`) and variant (`byte[8] = byte[8] & 0x3F | 0x80`).
///
/// Test vectors (checked against this file compiled with `swiftc`, Node `crypto` and Python `hashlib`;
/// the reference algorithm and vectors are pinned in `__tests__/alarm-id.test.ts`):
/// - `"r1@1733990400000"` → `5D309082-D97C-50E4-9DA7-8E8D980BAAA8`
/// - `"Ωμέγα@1"` → `11BD3E80-5A3B-56E9-974F-B1559396F38E` (non-ASCII ids hash their UTF-8 bytes)
enum AlarmId {
  static let prefix = "reminderapp.alarm:"

  static func uuid(for occurrenceId: String) -> UUID {
    let digest = SHA256.hash(data: Data((prefix + occurrenceId).utf8))
    var b = Array(digest.prefix(16))
    b[6] = (b[6] & 0x0F) | 0x50
    b[8] = (b[8] & 0x3F) | 0x80
    return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
                       b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
  }
}
