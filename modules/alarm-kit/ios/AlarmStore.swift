import Foundation

/// What we scheduled for one occurrence. Persisted so intents (which may run while JS is not
/// loaded, or after a relaunch) know the title, mode, snooze length and labels of the alarm.
struct StoredAlarm: Codable, Equatable {
  var occurrenceId: String
  var reminderId: String
  /// Epoch milliseconds.
  var fireAt: Double
  var title: String
  /// "alarm" | "both"
  var mode: String
  var snoozeMinutes: Int
  var stopLabel: String
  var snoozeLabel: String
  var bothDoneLabel: String
  var bothSnoozeLabel: String
}

/// One native action JS has not drained yet. Mirrors `AlarmAction` in `src/AlarmKit.types.ts`.
struct StoredAction: Codable, Equatable {
  var key: String
  var occurrenceId: String
  /// "snooze" | "stop"
  var action: String
  /// Epoch milliseconds.
  var at: Double

  init(occurrenceId: String, action: String, at: Double) {
    self.occurrenceId = occurrenceId
    self.action = action
    // Whole milliseconds, so `at` and the key's timestamp are the same number.
    self.at = at.rounded(.down)
    self.key = "\(occurrenceId):\(action):\(Int64(self.at))"
  }

  var dictionary: [String: Any] {
    ["key": key, "occurrenceId": occurrenceId, "action": action, "at": at]
  }
}

/// Alarm records keyed by AlarmKit id plus a FIFO queue of actions, in the UserDefaults suite
/// `reminderapp.alarmkit`. All access is serialized by a lock: the module (JS thread / async
/// functions) and the intents (system-invoked, same process) can touch it concurrently.
final class AlarmStore: @unchecked Sendable {
  static let shared = AlarmStore()
  static let maxActions = 200

  private let defaults: UserDefaults
  private let lock = NSLock()
  private let recordsKey = "records.v1"
  private let actionsKey = "actions.v1"

  init(defaults: UserDefaults = UserDefaults(suiteName: "reminderapp.alarmkit") ?? .standard) {
    self.defaults = defaults
  }

  // MARK: records

  func records() -> [UUID: StoredAlarm] {
    lock.withLock { readRecords() }
  }

  func record(_ id: UUID) -> StoredAlarm? {
    lock.withLock { readRecords()[id] }
  }

  func put(_ id: UUID, _ record: StoredAlarm) {
    lock.withLock {
      var all = readRecords()
      all[id] = record
      writeRecords(all)
    }
  }

  @discardableResult
  func remove(_ id: UUID) -> StoredAlarm? {
    lock.withLock {
      var all = readRecords()
      let removed = all.removeValue(forKey: id)
      if removed != nil { writeRecords(all) }
      return removed
    }
  }

  // MARK: actions

  /// Appends an action, dropping the oldest beyond `maxActions`. Returns the stored action.
  @discardableResult
  func enqueue(_ action: StoredAction) -> StoredAction {
    lock.withLock {
      var queue = readActions()
      if !queue.contains(where: { $0.key == action.key }) {
        queue.append(action)
      }
      if queue.count > Self.maxActions {
        queue.removeFirst(queue.count - Self.maxActions)
      }
      writeActions(queue)
      return action
    }
  }

  /// Returns and clears the queue.
  func drain() -> [StoredAction] {
    lock.withLock {
      let queue = readActions()
      if !queue.isEmpty { writeActions([]) }
      return queue
    }
  }

  /// Occurrences with any native action (snooze or stop) JS has not drained yet.
  func pendingActionOccurrenceIds() -> Set<String> {
    lock.withLock { Set(readActions().map(\.occurrenceId)) }
  }

  /// Occurrences with a native snooze JS has not drained yet.
  func pendingSnoozeOccurrenceIds() -> Set<String> {
    lock.withLock { Set(readActions().filter { $0.action == "snooze" }.map(\.occurrenceId)) }
  }

  // MARK: persistence (call with the lock held)

  private func readRecords() -> [UUID: StoredAlarm] {
    guard let data = defaults.data(forKey: recordsKey),
          let decoded = try? JSONDecoder().decode([String: StoredAlarm].self, from: data)
    else { return [:] }
    var out: [UUID: StoredAlarm] = [:]
    for (key, value) in decoded {
      if let id = UUID(uuidString: key) { out[id] = value }
    }
    return out
  }

  private func writeRecords(_ records: [UUID: StoredAlarm]) {
    let keyed = Dictionary(uniqueKeysWithValues: records.map { ($0.key.uuidString, $0.value) })
    if let data = try? JSONEncoder().encode(keyed) {
      defaults.set(data, forKey: recordsKey)
    }
  }

  private func readActions() -> [StoredAction] {
    guard let data = defaults.data(forKey: actionsKey),
          let decoded = try? JSONDecoder().decode([StoredAction].self, from: data)
    else { return [] }
    return decoded
  }

  private func writeActions(_ actions: [StoredAction]) {
    if let data = try? JSONEncoder().encode(actions) {
      defaults.set(data, forKey: actionsKey)
    }
  }
}

extension Notification.Name {
  /// Posted (object: `StoredAction`) after an intent queues an action, so a live module can emit `onAlarmAction`.
  static let expoAlarmKitActionQueued = Notification.Name("expo.modules.alarmkit.actionQueued")
}
