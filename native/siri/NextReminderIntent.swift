import AppIntents
internal import ExpoAlarmKit

/// "What's next in Admoneo": answers from the widget's data without opening the app.
struct NextReminderIntent: AppIntent {
  static var title: LocalizedStringResource = LocalizedStringResource("Next reminder", table: "Siri")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let answer = SiriAnswers.next()
    return .result(dialog: IntentDialog(stringLiteral: answer))
  }
}
