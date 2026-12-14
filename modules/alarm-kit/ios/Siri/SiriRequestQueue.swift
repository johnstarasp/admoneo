import Foundation

/// Siri / Shortcuts actions that open the app and leave their request for JS (Add reminder, New note, Open notes).
///
/// Written by the app's App Intents (native/siri, compiled into the app target, which imports this module) and read
/// by JS through this module (`pendingSiriRequests`). Kept in the App Group like `WidgetDoneQueue`, one key per
/// request, so a write and a removal never read-modify-write the same value.
public enum SiriRequestQueue {
  public static let keyPrefix = "reminderapp.siri.v1:"

  static var defaults: UserDefaults? { WidgetDoneQueue.defaults }

  /// Records a request (`kind`: addReminder, newNote or openNotes) with the time it was made.
  public static func add(kind: String, text: String? = nil, at: Date = Date()) {
    guard let defaults else { return }
    var entry: [String: Any] = ["kind": kind, "at": (at.timeIntervalSince1970 * 1000).rounded(.down)]
    if let text { entry["text"] = text }
    defaults.set(entry, forKey: keyPrefix + UUID().uuidString)
  }

  /// Every request not handled yet, as [{ id, kind, text?, at }] (JS validates and sorts them).
  static func pending() -> [[String: Any]] {
    guard let defaults else { return [] }
    return defaults.dictionaryRepresentation().compactMap { key, value -> [String: Any]? in
      guard key.hasPrefix(keyPrefix), var entry = value as? [String: Any] else { return nil }
      entry["id"] = String(key.dropFirst(keyPrefix.count))
      return entry
    }
  }

  /// Forgets handled requests.
  static func remove(_ ids: [String]) {
    guard let defaults else { return }
    for id in ids {
      defaults.removeObject(forKey: keyPrefix + id)
    }
  }
}
