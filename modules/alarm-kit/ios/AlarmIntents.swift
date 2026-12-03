import AppIntents
import Foundation

// AlarmKit runs these when the user taps Stop / Snooze on the alarm, in the app's process, launching
// it in the background if needed (LiveActivityIntent). They do not depend on JS: the effect is
// applied natively and queued for JS (`drainActions` / `onAlarmAction`), which de-duplicates by key.
//
// Titles are App Intents metadata only (not discoverable, never shown in the alarm UI), so they are
// not localized.

@available(iOS 26.0, *)
struct StopAlarmIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Stop reminder alarm"
  static let isDiscoverable = false

  @Parameter(title: "Occurrence")
  var occurrenceId: String

  init() {}

  init(occurrenceId: String) {
    self.occurrenceId = occurrenceId
  }

  func perform() async throws -> some IntentResult {
    await AlarmCoordinator.shared.stop(occurrenceId)
    return .result()
  }
}

@available(iOS 26.0, *)
struct SnoozeAlarmIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Snooze reminder alarm"
  static let isDiscoverable = false

  @Parameter(title: "Occurrence")
  var occurrenceId: String

  init() {}

  init(occurrenceId: String) {
    self.occurrenceId = occurrenceId
  }

  func perform() async throws -> some IntentResult {
    await AlarmCoordinator.shared.snooze(occurrenceId)
    return .result()
  }
}
