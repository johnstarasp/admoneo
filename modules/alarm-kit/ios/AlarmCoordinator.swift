import AlarmKit
import ExpoModulesCore
import Foundation
import SwiftUI
import UserNotifications

/// AlarmKit metadata for our alarms. Empty: everything the intents need is in `AlarmStore`.
@available(iOS 26.0, *)
struct ReminderAlarmMetadata: AlarmMetadata {}

/// Thrown to JS as a rejected promise. Messages never contain user text (titles stay on device).
final class AlarmListException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_ALARM_LIST" }
  override var reason: String { "AlarmKit could not list alarms: \(param)" }
}

final class AlarmScheduleException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_ALARM_SCHEDULE" }
  override var reason: String { "AlarmKit could not schedule an alarm: \(param)" }
}

/// All AlarmKit mutations (JS `sync`, Snooze/Stop intents) run one at a time through here.
/// An actor alone is not enough: its methods interleave at every `await`, and a sync racing a
/// snooze could cancel the alarm the snooze just rescheduled.
@available(iOS 26.0, *)
actor AlarmCoordinator {
  static let shared = AlarmCoordinator()

  /// systemOrange. The only hex colour allowed outside `src/theme` (Plan 2 Global Constraints).
  static let tint = Color(red: 0xFF / 255.0, green: 0x95 / 255.0, blue: 0x00 / 255.0)

  private var tail: Task<Void, Never>?

  private func serial<T: Sendable>(_ op: @escaping @Sendable () async throws -> T) async throws -> T {
    let previous = tail
    let task = Task<T, Error> {
      await previous?.value
      return try await op()
    }
    tail = Task { _ = await task.result }
    return try await task.value
  }

  // MARK: public operations

  func sync(_ desired: [StoredAlarm]) async throws {
    try await serial { try await Self.performSync(desired) }
  }

  func scheduledOccurrenceIds() async throws -> [String] {
    try await serial {
      let live = try Self.liveAlarms()
      return AlarmStore.shared.records()
        .filter { live[$0.key] != nil }
        .map(\.value.occurrenceId)
        .sorted()
    }
  }

  func snooze(_ occurrenceId: String) async {
    _ = try? await serial { await Self.performSnooze(occurrenceId) }
  }

  func stop(_ occurrenceId: String) async {
    _ = try? await serial { await Self.performStop(occurrenceId) }
  }

  // MARK: implementation (only ever called through `serial`)

  private static var nowMs: Double { Date().timeIntervalSince1970 * 1000 }

  private static func liveAlarms() throws -> [UUID: Alarm] {
    do {
      return Dictionary(try AlarmManager.shared.alarms.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    } catch {
      throw AlarmListException(String(describing: type(of: error)))
    }
  }

  private static func performSync(_ desired: [StoredAlarm]) async throws {
    let manager = AlarmManager.shared
    let store = AlarmStore.shared
    let now = nowMs
    let live = try liveAlarms()
    let records = store.records()
    let wanted = Dictionary(desired.map { (AlarmId.uuid(for: $0.occurrenceId), $0) }, uniquingKeysWith: { _, b in b })
    let undrainedSnoozes = store.pendingSnoozeOccurrenceIds()

    // 1. Remove what JS no longer wants (Done, deleted, mode changed to notification, ...).
    for id in Set(records.keys).union(live.keys) where wanted[id] == nil {
      if let alarm = live[id] {
        // Ringing now: an overdue occurrence drops out of the JS plan the moment it fires, so
        // cancelling here would silence the alarm after a second. The user's Stop/Snooze ends it.
        if alarm.state == .alerting { continue }
        // Snoozed natively and JS has not drained the snooze yet: its plan still has the old
        // (past) time and so omits the occurrence. Keep the re-ring until JS has seen the snooze.
        if let rec = records[id], undrainedSnoozes.contains(rec.occurrenceId) { continue }
        try? manager.cancel(id: id)
      }
      store.remove(id)
    }

    // 2. Schedule new or changed alarms on the same deterministic id (edit replaces, never duplicates).
    var firstError: Error?
    for (id, alarm) in wanted.sorted(by: { $0.value.fireAt < $1.value.fireAt }) {
      // Past times are never sent by the JS plan; if one arrives keep whatever is there (it may be ringing).
      if alarm.fireAt <= now { continue }
      if records[id] == alarm, let existing = live[id], existing.state == .scheduled { continue }
      if live[id] != nil { try? manager.cancel(id: id) }
      do {
        _ = try await manager.schedule(id: id, configuration: configuration(for: alarm))
        store.put(id, alarm)
      } catch {
        store.remove(id)
        firstError = firstError ?? error
      }
    }
    if let error = firstError {
      throw AlarmScheduleException(String(describing: error))
    }
  }

  private static func performSnooze(_ occurrenceId: String) async {
    let manager = AlarmManager.shared
    let store = AlarmStore.shared
    let id = AlarmId.uuid(for: occurrenceId)
    let now = nowMs
    try? manager.stop(id: id)
    // Queue first: the re-ring below must never happen without JS counting the snooze.
    queue(StoredAction(occurrenceId: occurrenceId, action: "snooze", at: now))
    guard var record = store.record(id) else { return }
    record.fireAt = now + Double(max(1, record.snoozeMinutes)) * 60_000
    try? manager.cancel(id: id)
    do {
      _ = try await manager.schedule(id: id, configuration: configuration(for: record))
      store.put(id, record)
    } catch {
      // The queued snooze makes JS move the occurrence; its next sync schedules the alarm again.
      store.remove(id)
    }
  }

  private static func performStop(_ occurrenceId: String) async {
    let manager = AlarmManager.shared
    let id = AlarmId.uuid(for: occurrenceId)
    try? manager.stop(id: id)
    try? manager.cancel(id: id)
    let record = AlarmStore.shared.remove(id)
    queue(StoredAction(occurrenceId: occurrenceId, action: "stop", at: nowMs))
    if let record, record.mode == "both" {
      await postFollowUpNotification(record)
    }
  }

  private static func queue(_ action: StoredAction) {
    AlarmStore.shared.enqueue(action)
    NotificationCenter.default.post(
      name: .expoAlarmKitActionQueued, object: nil, userInfo: ["action": action.dictionary])
  }

  /// "Both" mode: after Stop, leave a notification with Done/Snooze that behaves exactly like one
  /// the JS scheduler posts (same identifier, category and `content.data`; expo-notifications reads
  /// a local notification's `data` straight from `userInfo`).
  private static func postFollowUpNotification(_ record: StoredAlarm) async {
    let content = UNMutableNotificationContent()
    content.title = record.title
    content.categoryIdentifier = "reminder"
    content.sound = .default
    content.userInfo = [
      "occurrenceId": record.occurrenceId,
      "reminderId": record.reminderId,
      "fireAt": Int64(record.fireAt),
    ]
    let request = UNNotificationRequest(identifier: record.occurrenceId, content: content, trigger: nil)
    try? await UNUserNotificationCenter.current().add(request)
  }

  private static func configuration(for r: StoredAlarm) -> AlarmManager.AlarmConfiguration<ReminderAlarmMetadata> {
    let snooze = AlarmButton(
      text: LocalizedStringResource(stringLiteral: r.snoozeLabel), textColor: .white, systemImageName: "zzz")
    let title = LocalizedStringResource(stringLiteral: r.title)
    let alert: AlarmPresentation.Alert
    if #available(iOS 26.1, *) {
      // 26.1+ draws its own Stop control; the stop button argument is deprecated and ignored.
      alert = AlarmPresentation.Alert(title: title, secondaryButton: snooze, secondaryButtonBehavior: .custom)
    } else {
      let stop = AlarmButton(
        text: LocalizedStringResource(stringLiteral: r.stopLabel), textColor: .white, systemImageName: "stop.circle")
      alert = AlarmPresentation.Alert(
        title: title, stopButton: stop, secondaryButton: snooze, secondaryButtonBehavior: .custom)
    }
    let attributes = AlarmAttributes<ReminderAlarmMetadata>(
      presentation: AlarmPresentation(alert: alert), metadata: ReminderAlarmMetadata(), tintColor: tint)
    return .alarm(
      schedule: .fixed(Date(timeIntervalSince1970: r.fireAt / 1000)),
      attributes: attributes,
      stopIntent: StopAlarmIntent(occurrenceId: r.occurrenceId),
      secondaryIntent: SnoozeAlarmIntent(occurrenceId: r.occurrenceId))
  }
}
