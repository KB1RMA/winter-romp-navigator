import CoreLocation
import ExpoModulesCore

/// Readings only: nothing here changes the device or leaves it.
public class DeviceLoadModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceLoad")

    Function("read") { () -> [String: Any?] in
      [
        "appBytes": appBytes(),
        "freeBytes": freeBytes(),
        "heat": heat()
      ]
    }

    // Both need the main thread.
    AsyncFunction("readGps") { () -> [String: Any?] in
      MainActor.assumeIsolated { gps().merging(battery()) { first, _ in first } }
    }
    .runOnQueue(.main)
  }

  /// What iOS counts against this app. The web view runs in a process of its own, which is not included.
  private func appBytes() -> Double? {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let result = withUnsafeMutablePointer(to: &info) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
      }
    }
    return result == KERN_SUCCESS ? Double(info.phys_footprint) : nil
  }

  /// Memory the whole device could still hand out, so it also falls with what the web view uses.
  private func freeBytes() -> Double? {
    var info = vm_statistics64_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<vm_statistics64_data_t>.size / MemoryLayout<integer_t>.size)
    let host = mach_host_self()
    defer { mach_port_deallocate(mach_task_self_, host) }
    let result = withUnsafeMutablePointer(to: &info) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        host_statistics64(host, HOST_VM_INFO64, $0, &count)
      }
    }
    return result == KERN_SUCCESS
      ? Double(UInt64(info.free_count) + UInt64(info.inactive_count)) * Double(vm_kernel_page_size)
      : nil
  }

  /// What expo-location leaves out of a position. The manager is never told to start, so that watching the GPS does not
  /// itself cost battery. Apple does not say whether one that is kept follows what others receive, so each reading makes
  /// a new one, as expo-location does for the last known position. `at` tells which position this is about.
  @MainActor
  private func gps() -> [String: Any?] {
    let manager = CLLocationManager()
    let last = manager.location
    return [
      "at": last.map { $0.timestamp.timeIntervalSince1970 * 1000 },
      "altitude": last.flatMap { $0.verticalAccuracy > 0 ? $0.altitude : nil },
      "speedAccuracy": last.flatMap { $0.speedAccuracy >= 0 ? $0.speedAccuracy : nil },
      "courseAccuracy": last.flatMap { $0.courseAccuracy >= 0 ? $0.courseAccuracy : nil },
      "accessory": last?.sourceInformation?.isProducedByAccessory ?? false,
      "always": manager.authorizationStatus == .authorizedAlways,
      "precise": manager.accuracyAuthorization == .fullAccuracy
    ]
  }

  @MainActor
  private func battery() -> [String: Any?] {
    let device = UIDevice.current
    // iOS gives no level until asked to keep track of it.
    device.isBatteryMonitoringEnabled = true
    return [
      "battery": device.batteryLevel >= 0 ? Double(device.batteryLevel) : nil,
      "charging": device.batteryState == .charging || device.batteryState == .full,
      "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled
    ]
  }

  private func heat() -> String {
    switch ProcessInfo.processInfo.thermalState {
    case .nominal: return "normal"
    case .fair: return "warm"
    case .serious: return "hot"
    case .critical: return "critical"
    @unknown default: return "unknown"
    }
  }
}
