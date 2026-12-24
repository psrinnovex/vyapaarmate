package com.pshrinnovex.appicon

import android.app.Activity
import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.PowerManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PREFIX = ".Icon_"
private const val EVERYDAY = "everyday"

/**
 * The home-screen icon. Each icon is an activity-alias of MainActivity in the manifest
 * (plugins/with-app-icons.js), and exactly one of them is on: the launcher shows that one.
 *
 * Turning off the alias a task was started from makes Android close that task, so the change waits
 * until the person leaves the app.
 */
class AppIconModule : Module() {
  private val app: Application
    get() = appContext.reactContext?.applicationContext as? Application ?: throw Exceptions.ReactContextLost()

  /** The icon to change to when the app is left; null for none. */
  @Volatile private var waiting: String? = null

  private val leaving = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityStopped(activity: Activity) {
      val icon = waiting ?: return
      if (activity.isChangingConfigurations || !activity.javaClass.name.endsWith(".MainActivity")) return
      // A locked screen is not leaving: the person comes back to the same page.
      if (activity.getSystemService(PowerManager::class.java)?.isInteractive != true) return
      waiting = null
      change(activity.applicationContext, icon)
    }

    override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
    override fun onActivityStarted(activity: Activity) = Unit
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
  }

  override fun definition() = ModuleDefinition {
    Name("VyapaarMateAppIcon")

    OnCreate { app.registerActivityLifecycleCallbacks(leaving) }

    OnDestroy { (appContext.reactContext?.applicationContext as? Application)?.unregisterActivityLifecycleCallbacks(leaving) }

    AsyncFunction("state") {
      val all = icons(app)
      mapOf(
        "icons" to all.keys.filter { it.isNotEmpty() },
        "current" to (all.entries.firstOrNull { it.key.isNotEmpty() && isOn(app, it.value, it.key) }?.key ?: "")
      )
    }

    Function("changeOnLeaving") { icon: String? -> waiting = icon }
  }

  /** The icons in this build, by theme; "" is the everyday one. */
  private fun icons(context: Context): Map<String, ComponentName> {
    val name = context.packageName
    val info = context.packageManager.getPackageInfo(name, PackageManager.GET_ACTIVITIES or PackageManager.MATCH_DISABLED_COMPONENTS)
    return info.activities.orEmpty().filter { it.name.startsWith(name + PREFIX) }.associate {
      val icon = it.name.removePrefix(name + PREFIX)
      (if (icon == EVERYDAY) "" else icon.replace('_', '-')) to ComponentName(name, it.name)
    }
  }

  private fun isOn(context: Context, component: ComponentName, icon: String) =
    when (context.packageManager.getComponentEnabledSetting(component)) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> icon.isEmpty()
      else -> false
    }

  /** The new icon goes on before the old one goes off, so the app is never without one. */
  private fun change(context: Context, icon: String) {
    try {
      val all = icons(context)
      val next = all[icon] ?: return
      set(context, next, PackageManager.COMPONENT_ENABLED_STATE_ENABLED)
      all.filter { (key, component) -> key != icon && isOn(context, component, key) }.values.forEach { set(context, it, PackageManager.COMPONENT_ENABLED_STATE_DISABLED) }
    } catch (_: Exception) {
      // The icon stays as it is; the app tries again the next time it is left.
    }
  }

  private fun set(context: Context, component: ComponentName, state: Int) =
    context.packageManager.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
}
