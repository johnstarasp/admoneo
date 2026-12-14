import ExpoModulesCore
import UIKit
// Weak-linked (see podspec): every AlarmKit symbol is behind `#available(iOS 26.0, *)`.
import AlarmKit

/// Labels shown on the alarm, localized in JS (EN/EL). No hard-coded English in Swift.
struct NativeAlarmLabels: Record {
  @Field var stop: String = ""
  @Field var snooze: String = ""
  @Field var bothDone: String = ""
  @Field var bothSnooze: String = ""
}

/// Mirrors `NativeAlarm` in `src/AlarmKit.types.ts`.
struct NativeAlarmRecord: Record {
  @Field var occurrenceId: String = ""
  @Field var reminderId: String = ""
  /// Epoch milliseconds.
  @Field var fireAt: Double = 0
  @Field var title: String = ""
  /// "alarm" | "both"
  @Field var mode: String = "alarm"
  @Field var snoozeMinutes: Int = 10
  @Field var labels: NativeAlarmLabels = NativeAlarmLabels()

  var stored: StoredAlarm {
    StoredAlarm(
      occurrenceId: occurrenceId, reminderId: reminderId, fireAt: fireAt, title: title,
      mode: mode == "both" ? "both" : "alarm", snoozeMinutes: snoozeMinutes,
      stopLabel: labels.stop, snoozeLabel: labels.snooze,
      bothDoneLabel: labels.bothDone, bothSnoozeLabel: labels.bothSnooze)
  }
}

/// Mirrors `AlarmAction` in `src/AlarmKit.types.ts`: exactly { key, occurrenceId, action, at }.
struct AlarmActionRecord: Record {
  @Field var key: String = ""
  @Field var occurrenceId: String = ""
  /// "snooze" | "stop"
  @Field var action: String = ""
  /// Epoch milliseconds.
  @Field var at: Double = 0

  init() {}

  init(_ a: StoredAction) {
    key = a.key
    occurrenceId = a.occurrenceId
    action = a.action
    at = a.at
  }
}

public class ExpoAlarmKitModule: Module {
  private var actionObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    // JS-facing name. The Swift/pod name is ExpoAlarmKit to avoid shadowing Apple's AlarmKit.
    Name("AlarmKit")

    // Payload: { key, occurrenceId, action: "snooze" | "stop", at } (see AlarmAction in JS).
    Events("onAlarmAction")

    OnCreate {
      self.observeQueuedActions()
    }

    OnDestroy {
      if let observer = self.actionObserver {
        NotificationCenter.default.removeObserver(observer)
      }
    }

    Function("isSupported") { () -> Bool in
      if #available(iOS 26.0, *) {
        return true
      }
      return false
    }

    Function("getAuthorization") { () -> String in
      if #available(iOS 26.0, *) {
        return Self.authorizationString(AlarmManager.shared.authorizationState)
      }
      return "unsupported"
    }

    AsyncFunction("requestAuthorization") { () async throws -> String in
      if #available(iOS 26.0, *) {
        let state = try await AlarmManager.shared.requestAuthorization()
        return Self.authorizationString(state)
      }
      return "unsupported"
    }

    // Makes the scheduled AlarmKit set equal `alarms` (keyed by occurrenceId).
    AsyncFunction("sync") { (alarms: [NativeAlarmRecord]) async throws in
      if #available(iOS 26.0, *) {
        try await AlarmCoordinator.shared.sync(alarms.map(\.stored))
      }
    }

    // Silences and removes these occurrences' alarms (scheduled or ringing) without queuing an
    // action or posting the "Both" notification: JS calls it for Done / Skip / Delete / dismiss.
    AsyncFunction("stop") { (occurrenceIds: [String]) async in
      if #available(iOS 26.0, *) {
        await AlarmCoordinator.shared.silence(occurrenceIds)
      }
    }

    // Occurrence ids of the alarms currently known to AlarmKit.
    AsyncFunction("scheduledOccurrenceIds") { () async throws -> [String] in
      if #available(iOS 26.0, *) {
        return try await AlarmCoordinator.shared.scheduledOccurrenceIds()
      }
      return []
    }

    // The alarm ringing now, as { occurrenceId, reminderId, fireAt }, or null. Lets JS open the app on
    // the ringing reminder when the user taps the alarm UI (AlarmKit opens the app without a parameter
    // before iOS 27, where `appEntityIdentifier` arrives).
    AsyncFunction("currentAlerting") { () -> [String: Any]? in
      if #available(iOS 26.0, *), let r = AlarmCoordinator.alerting() {
        return ["occurrenceId": r.occurrenceId, "reminderId": r.reminderId, "fireAt": r.fireAt]
      }
      return nil
    }

    // Returns and clears actions queued by the intents (e.g. Snooze tapped while the app was killed).
    AsyncFunction("drainActions") { () -> [AlarmActionRecord] in
      return AlarmStore.shared.drain().map(AlarmActionRecord.init)
    }

    // Done taps on the widget not applied yet, as [{ occurrenceId, at }] (see WidgetDone/). Not cleared: JS clears
    // each one once its database change has committed (`clearWidgetDone`).
    Function("pendingWidgetDone") { () -> [[String: Any]] in
      return WidgetDoneQueue.pending().map { ["occurrenceId": $0.occurrenceId, "at": $0.at] }
    }

    Function("clearWidgetDone") { (occurrenceIds: [String]) in
      WidgetDoneQueue.remove(occurrenceIds)
    }

    // Siri / Shortcuts actions that opened the app (see Siri/). JS clears each one once handled.
    Function("pendingSiriRequests") { () -> [[String: Any]] in
      return SiriRequestQueue.pending()
    }

    Function("clearSiriRequests") { (ids: [String]) in
      SiriRequestQueue.remove(ids)
    }

    // Opens this app's page under Settings → Notifications (iOS 16+), falling back to the app's
    // settings page. `openSettingsURLString` alone (RN's Linking.openSettings) lands on the Settings
    // root on iOS 26. Resolves whether either URL was opened.
    AsyncFunction("openAppNotificationSettings") { (promise: Promise) in
      Self.open(UIApplication.openNotificationSettingsURLString) { opened in
        if opened {
          promise.resolve(true)
          return
        }
        Self.open(UIApplication.openSettingsURLString) { promise.resolve($0) }
      }
    }.runOnQueue(.main)
  }

  private static func open(_ string: String, completion: @escaping (Bool) -> Void) {
    guard let url = URL(string: string) else {
      completion(false)
      return
    }
    UIApplication.shared.open(url, options: [:], completionHandler: completion)
  }

  /// Intents queue actions in AlarmStore and post this; forward to JS when it is running.
  /// JS de-duplicates by key, so an action seen here and again in drainActions counts once.
  private func observeQueuedActions() {
    actionObserver = NotificationCenter.default.addObserver(
      forName: .expoAlarmKitActionQueued, object: nil, queue: nil
    ) { [weak self] note in
      guard let payload = note.userInfo?["action"] as? [String: Any] else { return }
      self?.sendEvent("onAlarmAction", payload)
    }
  }

  @available(iOS 26.0, *)
  private static func authorizationString(_ state: AlarmManager.AuthorizationState) -> String {
    switch state {
    case .notDetermined:
      return "notDetermined"
    case .denied:
      return "denied"
    case .authorized:
      return "authorized"
    @unknown default:
      return "denied"
    }
  }
}
