import Foundation

/// "Done" taps on the Next reminders widget that the app has not applied to its data yet.
///
/// Compiled into the app (this pod) and into the widget extension (added to ExpoWidgetsTarget by this module's
/// config plugin). Kept in the App Group the two share (expo-widgets writes its id into both Info.plists as
/// `ExpoWidgetsAppGroupIdentifier`), one key per occurrence, so the extension's writes and the app's removals never
/// read-modify-write the same value from two processes.
enum WidgetDoneQueue {
  static let keyPrefix = "reminderapp.widgetDone.v1:"

  static var defaults: UserDefaults? {
    guard let group = Bundle.main.object(forInfoDictionaryKey: "ExpoWidgetsAppGroupIdentifier") as? String else {
      return nil
    }
    return UserDefaults(suiteName: group)
  }

  /// Records a Done tap (epoch milliseconds). A second tap on the same occurrence keeps the first one's time.
  static func add(_ occurrenceId: String, at: Date = Date()) {
    guard let defaults, defaults.object(forKey: keyPrefix + occurrenceId) == nil else { return }
    defaults.set((at.timeIntervalSince1970 * 1000).rounded(.down), forKey: keyPrefix + occurrenceId)
  }

  /// Every tap not applied yet, oldest first.
  static func pending() -> [(occurrenceId: String, at: Double)] {
    guard let defaults else { return [] }
    return defaults.dictionaryRepresentation()
      .compactMap { key, value -> (occurrenceId: String, at: Double)? in
        guard key.hasPrefix(keyPrefix), let at = value as? Double else { return nil }
        return (String(key.dropFirst(keyPrefix.count)), at)
      }
      .sorted { $0.at < $1.at }
  }

  /// Forgets taps the app has applied.
  static func remove(_ occurrenceIds: [String]) {
    guard let defaults else { return }
    for id in occurrenceIds {
      defaults.removeObject(forKey: keyPrefix + id)
    }
  }
}
