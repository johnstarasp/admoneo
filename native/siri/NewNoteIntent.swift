import AppIntents
internal import ExpoAlarmKit

/// "New note in Admoneo": opens the app on a new note.
struct NewNoteIntent: AppIntent {
  static var title: LocalizedStringResource = LocalizedStringResource("New note", table: "Siri")
  static var openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    SiriRequestQueue.add(kind: "newNote")
    return .result()
  }
}
