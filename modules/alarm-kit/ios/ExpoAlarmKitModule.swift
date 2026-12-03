import ExpoModulesCore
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
}

public class ExpoAlarmKitModule: Module {
  public func definition() -> ModuleDefinition {
    // JS-facing name. The Swift/pod name is ExpoAlarmKit to avoid shadowing Apple's AlarmKit.
    Name("AlarmKit")

    // Payload: { key, occurrenceId, action: "snooze" | "stop", at } (see AlarmAction in JS).
    Events("onAlarmAction")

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

    // Task 2: make the scheduled AlarmKit set equal `alarms` (keyed by occurrenceId).
    AsyncFunction("sync") { (_ alarms: [NativeAlarmRecord]) in
    }

    // Task 2: occurrence ids of the alarms currently scheduled.
    AsyncFunction("scheduledOccurrenceIds") { () -> [String] in
      return []
    }

    // Task 2: return and clear actions queued while JS was not running.
    AsyncFunction("drainActions") { () -> [[String: Any]] in
      return []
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
