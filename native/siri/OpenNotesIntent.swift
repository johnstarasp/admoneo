import AppIntents
internal import ExpoAlarmKit

/// "Show my notes in Admoneo": opens the app on Notes.
struct OpenNotesIntent: AppIntent {
  static var title: LocalizedStringResource = LocalizedStringResource("Open notes", table: "Siri")
  static var openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    SiriRequestQueue.add(kind: "openNotes")
    return .result()
  }
}
