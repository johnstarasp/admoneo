package expo.modules.alarmkit

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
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

  // Android full-screen alarm only (optional; English fallbacks in [AlarmScreen]).
  /** Heading above the title, e.g. "Reminder". */
  @Field val reminder: String? = null
  /** Done button. */
  @Field val done: String? = null
  /** Snooze button pattern, `%d` = minutes, e.g. "Snooze %d min". */
  @Field val snoozeFor: String? = null
  /** Snooze count pattern, `%d` = count, e.g. "snoozed %d×". */
  @Field val snoozedCount: String? = null
}

/** Mirrors `AlarmColors` in `src/AlarmKit.types.ts` (hex strings). */
class NativeAlarmColors : Record {
  @Field val background: String = ""
  @Field val onBackground: String = ""
  @Field val tint: String = ""
  @Field val onTint: String = ""

  fun toStored() = AlarmColors(background, onBackground, tint, onTint)
}

/** Mirrors `AlarmSyncOptions` in `src/AlarmKit.types.ts` (Android only). */
class NativeAlarmSyncOptions : Record {
  @Field val channelName: String? = null
  @Field val channelDescription: String? = null

  fun toChannelStrings(): AlarmChannelStrings? =
    channelName?.takeIf { it.isNotBlank() }?.let { AlarmChannelStrings(it, channelDescription) }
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
  @Field val colorsDark: NativeAlarmColors? = null
  /** BCP 47 tag of the app's language, e.g. "el-GR" (the full-screen alarm's clock). */
  @Field val locale: String? = null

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
    colors = colors?.toStored(),
    colorsDark = colorsDark?.toStored(),
    screenLabels = AlarmScreenLabels(labels.reminder, labels.done, labels.snoozeFor, labels.snoozedCount)
      .takeIf { it != AlarmScreenLabels() },
    locale = locale?.takeIf { it.isNotBlank() },
  )
}

/**
 * Android side of the `AlarmKit` JS module (same JS name and API as the iOS AlarmKit module).
 * Kotlin class named ExpoAlarmKitModule, like the Swift one, so it never shadows anything.
 *
 * Scheduling, firing and actions live in [AlarmEngine]; this class only converts JS values.
 */
class ExpoAlarmKitModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AlarmKit")

    // Payload: { key, occurrenceId, action: "snooze" | "stop" | "done", at } (see AlarmAction in JS).
    Events("onAlarmAction")

    // Actions queued by the receivers while JS is loaded are also sent live (JS still drains them).
    OnStartObserving("onAlarmAction") {
      AlarmEngine.actionListener = { action -> sendEvent("onAlarmAction", action.toMap()) }
    }

    OnStopObserving("onAlarmAction") {
      AlarmEngine.actionListener = null
    }

    OnDestroy {
      AlarmEngine.actionListener = null
    }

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
    // Settings (`openAlarmSettings` deep-links there).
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

    // Makes the scheduled alarm set equal `alarms` (keyed by occurrenceId). `options` (Android
    // only, optional) localizes the alarm notification channel.
    AsyncFunction("sync") { alarms: List<NativeAlarmRecord>, options: NativeAlarmSyncOptions? ->
      AlarmEngine.sync(context, alarms.map { it.toStored() }, options?.toChannelStrings())
    }

    // Silences and removes these occurrences' alarms (ringing or not) without queuing an action.
    AsyncFunction("stop") { occurrenceIds: List<String> ->
      AlarmEngine.stop(context, occurrenceIds)
    }

    // Occurrence ids of the alarms we have scheduled (the store holds exactly those).
    AsyncFunction("scheduledOccurrenceIds") { ->
      AlarmEngine.scheduledOccurrenceIds(context)
    }

    // Opens the Settings screen for whatever keeps alarms off (see AlarmAuthorization.settingsTarget),
    // falling back to the app's details page. Resolves false when no screen could be opened.
    AsyncFunction("openAlarmSettings") { ->
      val ctx = context
      val target = AlarmAuthorization.settingsTarget(AlarmAuthorization.capabilities(ctx))
      start(ctx, settingsIntent(ctx, target)) ||
        (target != AlarmSettingsTarget.APP && start(ctx, settingsIntent(ctx, AlarmSettingsTarget.APP)))
    }

    // Returns and clears actions queued by the receivers (e.g. Snooze tapped while the app was killed).
    AsyncFunction("drainActions") { ->
      AlarmStore.get(context).drain().map { it.toMap() }
    }
  }

  private fun start(ctx: Context, intent: Intent): Boolean {
    val activity = appContext.currentActivity
    return try {
      if (activity != null) activity.startActivity(intent)
      else ctx.startActivity(Intent(intent).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (_: ActivityNotFoundException) {
      false
    } catch (_: SecurityException) {
      false
    }
  }

  private fun settingsIntent(ctx: Context, target: AlarmSettingsTarget): Intent {
    val pkg = ctx.packageName
    val packageUri = Uri.fromParts("package", pkg, null)
    return when {
      target == AlarmSettingsTarget.EXACT_ALARMS && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ->
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri)
      target == AlarmSettingsTarget.FULL_SCREEN && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ->
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, packageUri)
      target == AlarmSettingsTarget.NOTIFICATIONS && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ->
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg)
      target == AlarmSettingsTarget.ALARM_CHANNEL && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ->
        Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, pkg)
          .putExtra(Settings.EXTRA_CHANNEL_ID, AlarmNotifications.CHANNEL_ID)
      else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri)
    }
  }
}
