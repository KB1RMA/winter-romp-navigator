package expo.modules.deviceload

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.Debug
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Readings only: nothing here changes the device or leaves it. */
class DeviceLoadModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DeviceLoad")

    Function("read") {
      mapOf(
        "appBytes" to Debug.getPss() * 1024.0,
        "freeBytes" to freeBytes(),
        "heat" to heat()
      )
    }
  }

  private fun freeBytes(): Double? {
    val manager = appContext.reactContext?.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
    return manager?.let {
      ActivityManager.MemoryInfo().apply(it::getMemoryInfo).availMem.toDouble()
    }
  }

  private fun heat(): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "unknown"
    val power = appContext.reactContext?.getSystemService(Context.POWER_SERVICE) as? PowerManager
    return when (power?.currentThermalStatus) {
      PowerManager.THERMAL_STATUS_NONE -> "normal"
      PowerManager.THERMAL_STATUS_LIGHT, PowerManager.THERMAL_STATUS_MODERATE -> "warm"
      PowerManager.THERMAL_STATUS_SEVERE -> "hot"
      null -> "unknown"
      else -> "critical"
    }
  }
}
