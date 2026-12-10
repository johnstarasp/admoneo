package expo.modules.homewidgets

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app's side of the widgets: it hands over a new snapshot whenever what the widgets show changes. */
class HomeWidgetsModule : Module() {
  private val context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("HomeWidgets")

    // Off the JS thread: a disk write and one RemoteViews update per placed widget.
    AsyncFunction("setSnapshot") { json: String ->
      if (WidgetStore.write(context, json)) WidgetUpdater.updateAll(context)
    }
  }
}
