import ExpoModulesCore
import UIKit

private let prefix = "Icon-"

/// The home-screen icon, one of the alternate icons in the app's asset catalogue (plugins/with-app-icons.js).
/// iOS tells the person about each change itself.
public final class AppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VyapaarMateAppIcon")

    AsyncFunction("state") { () -> [String: Any] in
      let bundle = Bundle.main.object(forInfoDictionaryKey: "CFBundleIcons") as? [String: Any]
      let icons = bundle?["CFBundleAlternateIcons"] as? [String: Any] ?? [:]
      return [
        "icons": UIApplication.shared.supportsAlternateIcons ? icons.keys.map { $0.replacingOccurrences(of: prefix, with: "") }.sorted() : [],
        "current": (UIApplication.shared.alternateIconName ?? "").replacingOccurrences(of: prefix, with: "")
      ]
    }.runOnQueue(.main)

    AsyncFunction("change") { (icon: String, promise: Promise) in
      UIApplication.shared.setAlternateIconName(icon.isEmpty ? nil : prefix + icon) { error in
        if let error {
          promise.reject("ERR_APP_ICON", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }.runOnQueue(.main)
  }
}
