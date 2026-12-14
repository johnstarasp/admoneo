import AppIntents
internal import ExpoAlarmKit

/// "Add a reminder in Admoneo": Siri asks what, then opens the app, which reads the text with its quick-add parser and
/// saves it (or opens New reminder filled in when no time was understood).
struct AddReminderIntent: AppIntent {
  static var title: LocalizedStringResource = LocalizedStringResource("Add reminder", table: "Siri")
  static var description = IntentDescription(LocalizedStringResource("Adds a reminder from what you say, like “Call mom tomorrow at 6”.", table: "Siri"))
  static var openAppWhenRun = true

  @Parameter(
    title: LocalizedStringResource("Reminder", table: "Siri"),
    requestValueDialog: IntentDialog(LocalizedStringResource("What should I remind you?", table: "Siri"))
  )
  var text: String

  @MainActor
  func perform() async throws -> some IntentResult {
    SiriRequestQueue.add(kind: "addReminder", text: text)
    return .result()
  }
}
