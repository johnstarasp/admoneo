import Foundation
import UserNotifications
import os

/// The widget's "Done" button, natively. The button is an expo-widgets `Button` whose target is `done:<occurrenceId>`.
/// expo-widgets runs the tap as its own App Intent: it applies the layout's `onPress` (the widget shows the reminder
/// as done at once) and posts `onExpoWidgetsUserInteraction` in the process it runs in (the widget extension, as
/// checked on iOS 26). This observes that post; `WidgetDoneLoader.m` installs it as the binary loads.
///
/// A tap at once:
/// 1. cancels the occurrence's pending notification and removes a delivered one (their id is the occurrence id), so
///    nothing alerts for a reminder the widget shows as done;
/// 2. marks it done in every entry of the widget's stored timeline, so later entries do not bring it back;
/// 3. queues it (WidgetDoneQueue) for the app, which marks it done in its database at its next launch or return to
///    the foreground, before it schedules anything again.
///
/// What it cannot do from the extension: AlarmKit alarms and Live Activities are the app's own (the extension sees
/// none of them). So the widget offers Done only on reminders that alert with a notification and have no countdown
/// running (see NextRemindersWidget and widget-props.ts).
@objc(ReminderWidgetDone)
public final class ReminderWidgetDone: NSObject {
  static let targetPrefix = "done:"
  /// expo-widgets' user-interaction notification (`WidgetsEvents`), and the key it stores a widget's timeline under.
  static let interactionNotification = Notification.Name("onExpoWidgetsUserInteraction")
  static func timelineKey(_ widget: String) -> String { "__expo_widgets_\(widget)_timeline" }

  private static let log = Logger(subsystem: "com.johnstarasp.reminderapp", category: "widget-done")
  private static let lock = NSLock()
  private static var observer: NSObjectProtocol?

  @objc public static func install() {
    lock.withLock {
      guard observer == nil else { return }
      observer = NotificationCenter.default.addObserver(
        forName: interactionNotification, object: nil, queue: nil
      ) { note in
        guard let event = note.userInfo?["eventData"] as? [String: Any],
              let target = event["target"] as? String,
              target.hasPrefix(targetPrefix)
        else { return }
        complete(String(target.dropFirst(targetPrefix.count)), widget: event["source"] as? String)
      }
    }
  }

  static func complete(_ occurrenceId: String, widget: String?) {
    guard !occurrenceId.isEmpty else { return }
    log.notice("done from widget in \(ProcessInfo.processInfo.processName, privacy: .public)")
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [occurrenceId])
    center.removeDeliveredNotifications(withIdentifiers: [occurrenceId])
    if let widget {
      markDoneInTimeline(occurrenceId, widget: widget)
    }
    WidgetDoneQueue.add(occurrenceId)
  }

  /// Adds the id to each stored entry's `done` prop (the layout hides done reminders and recounts).
  static func markDoneInTimeline(_ occurrenceId: String, widget: String) {
    guard let defaults = WidgetDoneQueue.defaults,
          let entries = defaults.array(forKey: timelineKey(widget)) as? [[String: Any]]
    else { return }
    let updated = entries.map { entry -> [String: Any] in
      guard var props = entry["props"] as? [String: Any] else { return entry }
      let done = props["done"] as? [String] ?? []
      if done.contains(occurrenceId) { return entry }
      props["done"] = done + [occurrenceId]
      var copy = entry
      copy["props"] = props
      return copy
    }
    defaults.set(updated, forKey: timelineKey(widget))
  }
}
