package expo.modules.alarmkit

import android.Manifest
import android.content.Context
import android.os.Build
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** Labels shown on the alarm, localized in JS (EN/EL). No hard-coded English in Kotlin. */
class NativeAlarmLabels : Record {
  @Field val stop: String = ""
  @Field val snooze: String = ""
  @Field val bothDone: String = ""
  @Field val bothSnooze: String = ""
}

/** Mirrors `AlarmColors` in `src/AlarmKit.types.ts` (hex strings). */
class NativeAlarmColors : Record {
  @Field val background: String = ""
  @Field val onBackground: String = ""
  @Field val tint: String = ""
  @Field val onTint: String = ""
}

/** Mirrors `NativeAlarm` in `src/AlarmKit.types.ts`. */
class NativeAlarmRecord : Record {
  @Field val occurrenceId: String = ""
  @Field val reminderId: String = ""
  /** Epoch milliseconds. */
  @Field val fireAt: Double = 0.0
  @Field val title: String = ""
  /** "alarm" | "both" */
  @Field val mode: String = "alarm"
  @Field val snoozeMinutes: Int = 10
  @Field val labels: NativeAlarmLabels = NativeAlarmLabels()
  @Field val note: String? = null
  @Field val snoozeCount: Int = 0
  @Field val colors: NativeAlarmColors? = null

  fun toStored(): StoredAlarm = StoredAlarm(
    occurrenceId = occurrenceId,
    reminderId = reminderId,
    fireAt = fireAt.toLong(),
    title = title,
    mode = if (mode == "both") "both" else "alarm",
    snoozeMinutes = snoozeMinutes,
    stopLabel = labels.stop,
    snoozeLabel = labels.snooze,
    bothDoneLabel = labels.bothDone,
    bothSnoozeLabel = labels.bothSnooze,
    note = note,
    snoozeCount = snoozeCount,
    colors = colors?.let { AlarmColors(it.background, it.onBackground, it.tint, it.onTint) },
  )
}

/**
 * Android side of the `AlarmKit` JS module (same JS name and API as the iOS AlarmKit module).
 * Kotlin class named ExpoAlarmKitModule, like the Swift one, so it never shadows anything.
 *
 * Plan 2b Task 1: support, authorization and the action queue are real; scheduling (`sync`,
 * `stop`) lands in Task 2 together with the receivers.
 */
class ExpoAlarmKitModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AlarmKit")

    // Payload: { key, occurrenceId, action: "snooze" | "stop" | "done", at } (see AlarmAction in JS).
    Events("onAlarmAction")

    // Android 8.0+ (API 26): notification channels, full-screen intents and setAlarmClock.
    Function("isSupported") { ->
      Build.VERSION.SDK_INT >= AlarmAuthorization.MIN_SDK
    }

    Function("getAuthorization") { ->
      AlarmAuthorization.current(context)
    }

    // Asks POST_NOTIFICATIONS (API 33+) through Expo's permission service when it was never
    // asked, then returns the current state. Exact alarms (API 31–32) and full-screen intents
    // (API 34+) have no runtime prompt: the state stays 'denied' until the user turns them on in
    // Settings (deep links arrive with Task 4).
    AsyncFunction("requestAuthorization") { promise: Promise ->
      val ctx = context
      if (AlarmAuthorization.current(ctx) != "notDetermined") {
        promise.resolve(AlarmAuthorization.current(ctx))
        return@AsyncFunction
      }
      val permissions = appContext.permissions
      if (permissions == null) {
        promise.resolve(AlarmAuthorization.current(ctx))
        return@AsyncFunction
      }
      permissions.askForPermissions(
        PermissionsResponseListener { promise.resolve(AlarmAuthorization.current(ctx)) },
        Manifest.permission.POST_NOTIFICATIONS,
      )
    }

    // Makes the scheduled alarm set equal `alarms` (keyed by occurrenceId). Task 2.
    AsyncFunction("sync") { alarms: List<NativeAlarmRecord> ->
      // Converted (validates the payload shape) but not scheduled yet.
      alarms.map { it.toStored() }
      Unit
    }

    // Silences and removes these occurrences' alarms without queuing an action. Task 2.
    AsyncFunction("stop") { _: List<String> -> }

    // Occurrence ids of the alarms we have scheduled (the store holds exactly those).
    AsyncFunction("scheduledOccurrenceIds") { ->
      AlarmStore.get(context).records().keys.toList()
    }

    // Returns and clears actions queued by the receivers (e.g. Snooze tapped while the app was killed).
    AsyncFunction("drainActions") { ->
      AlarmStore.get(context).drain().map { it.toMap() }
    }
  }
}
