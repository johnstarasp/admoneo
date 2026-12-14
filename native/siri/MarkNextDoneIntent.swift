import AppIntents
internal import ExpoAlarmKit

/// "Mark my next Admoneo reminder done": completes it without opening the app when the widget could (see SiriAnswers).
struct MarkNextDoneIntent: AppIntent {
  static var title: LocalizedStringResource = LocalizedStringResource("Mark next reminder done", table: "Siri")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let answer = SiriAnswers.markNextDone()
    return .result(dialog: IntentDialog(stringLiteral: answer))
  }
}
