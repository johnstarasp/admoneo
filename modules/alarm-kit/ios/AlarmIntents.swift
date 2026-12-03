import AppIntents
import Foundation

// AlarmKit runs these when the user taps Stop / Snooze on the alarm, in the app's process, launching
// it in the background if needed (LiveActivityIntent). They do not depend on JS: the effect is
// applied natively and queued for JS (`drainActions` / `onAlarmAction`), which de-duplicates by key.
//
// Registration: these types live in the ExpoAlarmKit static-library pod, not the app target.
// Xcode (verified with 27.2) runs ExtractAppIntentsMetadata on the pod target, producing
// ExpoAlarmKit.appintents, and merges it into reminderApp.app/Metadata.appintents via the app
// target's static metadata file list; the system resolves the intents from that file even when it
// launches the app in the background. If a future Xcode stops merging static-library metadata,
// the fallback is an app-target file (added by this module's config plugin, never by editing ios/)
// declaring an `AppIntentsPackage` whose `includedPackages` lists one defined here.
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
