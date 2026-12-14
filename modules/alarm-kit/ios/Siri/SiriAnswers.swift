import Foundation
import WidgetKit

/// What Siri says for "What's next" and "Mark next done", read from the Next reminders widget's stored timeline in
/// the App Group, so neither needs the app's JavaScript. The words travel in the widget props (`siri`), translated
/// by the app into its own language; English fallbacks cover a timeline written before the app had them.
public enum SiriAnswers {
  static let widget = "NextReminders"

  struct Row {
    let id: String
    let title: String
    let time: String
    let doneable: Bool
    /// When it fires (epoch ms); 0 in a timeline written before rows carried it.
    let at: Double
  }

  /// A timeline whose last entry began longer ago than this is too old to answer from: the app has not run since.
  static let staleAfterMs: Double = 24 * 60 * 60 * 1000

  struct Snapshot {
    let next: Row?
    let later: Row?
    let leftLabel: String?
    let words: [String: String]
  }

  static let fallback: [String: String] = [
    "next": "Next: {{title}}, {{time}}. {{left}}",
    "nextLater": "Nothing left today. Next: {{title}}, {{time}}.",
    "allClear": "All clear. Nothing left today.",
    "doneOk": "Done: {{title}}.",
    "doneNeedsApp": "Open Admoneo to mark “{{title}}” done.",
    "empty": "Open Admoneo to see your reminders.",
  ]

  static func fill(_ template: String, _ values: [String: String]) -> String {
    values.reduce(template) { $0.replacingOccurrences(of: "{{\($1.key)}}", with: $1.value) }
      .replacingOccurrences(of: "  ", with: " ")
      .trimmingCharacters(in: .whitespaces)
  }

  static func row(_ raw: Any?) -> Row? {
    guard let dict = raw as? [String: Any], let id = dict["id"] as? String, let title = dict["title"] as? String
    else { return nil }
    return Row(
      id: id,
      title: title,
      time: dict["time"] as? String ?? "",
      doneable: dict["doneable"] as? Bool ?? false,
      at: dict["at"] as? Double ?? 0
    )
  }

  /// The timeline entry in effect at `now` (the latest one that has started), with done reminders left out.
  static func snapshot(now: Date) -> Snapshot? {
    guard let defaults = WidgetDoneQueue.defaults,
          let entries = defaults.array(forKey: ReminderWidgetDone.timelineKey(widget)) as? [[String: Any]],
          !entries.isEmpty
    else { return nil }
    let nowMs = now.timeIntervalSince1970 * 1000
    let sorted = entries.sorted { ($0["timestamp"] as? Double ?? 0) < ($1["timestamp"] as? Double ?? 0) }
    let entry = sorted.last { ($0["timestamp"] as? Double ?? 0) <= nowMs } ?? sorted[0]
    // Every entry long past: the app has not run for a day or more, so its reminders may have moved on.
    if nowMs - (sorted.last?["timestamp"] as? Double ?? 0) > staleAfterMs { return nil }
    guard let props = entry["props"] as? [String: Any] else { return nil }
    let ahead = { (row: Row) in row.at == 0 || row.at > nowMs }
    let done = Set((props["done"] as? [String] ?? []) + WidgetDoneQueue.pending().map(\.occurrenceId))
    let today = (props["today"] as? [Any] ?? []).compactMap(row).filter { !done.contains($0.id) && ahead($0) }
    let open = (props["open"] as? [String] ?? []).filter { !done.contains($0) }
    let labels = props["countLabels"] as? [String] ?? []
    let words = (props["siri"] as? [String: String]) ?? [:]
    return Snapshot(
      next: today.first,
      later: row(props["later"]).flatMap { ahead($0) ? $0 : nil },
      leftLabel: open.count < labels.count ? labels[open.count] : nil,
      words: fallback.merging(words) { _, translated in translated }
    )
  }

  /// "What's next": the next reminder and how many are left today, or what comes after today, or All clear.
  public static func next(now: Date = Date()) -> String {
    guard let s = snapshot(now: now) else { return fallback["empty"]! }
    if let next = s.next {
      return fill(s.words["next"]!, ["title": next.title, "time": next.time, "left": s.leftLabel ?? ""])
    }
    if let later = s.later {
      return fill(s.words["nextLater"]!, ["title": later.title, "time": later.time])
    }
    return s.words["allClear"]!
  }

  /// "Mark next done": completes the next reminder as the widget's Done does, when the widget could (`doneable`:
  /// it alerts with a notification and has no countdown running); otherwise asks for the app.
  public static func markNextDone(now: Date = Date()) -> String {
    guard let s = snapshot(now: now) else { return fallback["empty"]! }
    guard let next = s.next else { return s.words["allClear"]! }
    guard next.doneable else { return fill(s.words["doneNeedsApp"]!, ["title": next.title]) }
    ReminderWidgetDone.complete(next.id, widget: widget)
    WidgetCenter.shared.reloadTimelines(ofKind: widget)
    return fill(s.words["doneOk"]!, ["title": next.title])
  }
}
