import ExpoModulesCore
import UIKit

/**
 * The home-screen quick actions: pressing and holding the app's icon.
 *
 * In place of expo-quick-actions, which looks for the action that opened the
 * app in the app delegate's launch options. Under the scene life cycle (Expo
 * SDK 58, and any app built with the iOS 27 SDK) it isn't there: Expo's scene
 * delegate hands it to `application(_:performActionFor:)` as the scene
 * connects, while the JavaScript is still loading and nothing is listening.
 * So an action that comes in before then is kept, and handed over once the
 * JavaScript says it's listening.
 */

/// The action that came in before anyone was listening.
var pendingShortcut: UIApplicationShortcutItem?
/// Set once the JavaScript is listening; actions are sent straight to it from then on.
weak var listeningModule: QuickActionsModule?

func actionBody(_ item: UIApplicationShortcutItem) -> [String: Any] {
  var body: [String: Any] = ["id": item.type, "title": item.localizedTitle]
  if let subtitle = item.localizedSubtitle {
    body["subtitle"] = subtitle
  }
  return body
}

/// "symbol:plus.circle" is an SF Symbol; anything else, an image in the app's assets.
func shortcutIcon(_ name: String?) -> UIApplicationShortcutIcon? {
  guard let name, !name.isEmpty else {
    return nil
  }
  if name.hasPrefix("symbol:") {
    return UIApplicationShortcutIcon(systemImageName: String(name.dropFirst("symbol:".count)))
  }
  return UIApplicationShortcutIcon(templateImageName: name)
}

public class QuickActionsAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // Without scenes, the action that opened the app comes in here.
    if let item = launchOptions?[.shortcutItem] as? UIApplicationShortcutItem {
      pendingShortcut = item
    }
    return true
  }

  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    if let module = listeningModule {
      module.send(shortcutItem)
    } else {
      pendingShortcut = shortcutItem
    }
    completionHandler(true)
  }
}

public class QuickActionsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("QuickActions")

    Events("onQuickAction")

    AsyncFunction("setItems") { (items: [[String: Any]]) in
      UIApplication.shared.shortcutItems = items.map { item in
        UIApplicationShortcutItem(
          type: item["id"] as? String ?? "",
          localizedTitle: item["title"] as? String ?? "",
          localizedSubtitle: item["subtitle"] as? String,
          icon: shortcutIcon(item["icon"] as? String),
          userInfo: nil
        )
      }
    }.runOnQueue(.main)

    // Called once the JavaScript is listening: hands back the action that
    // opened the app, if one did, and sends any later ones as they come.
    // On the main queue, as UIKit hands actions over, so none slips between.
    AsyncFunction("start") { () -> [String: Any]? in
      listeningModule = self
      let item = pendingShortcut
      pendingShortcut = nil
      return item.map(actionBody)
    }.runOnQueue(.main)

    OnDestroy {
      if listeningModule === self {
        listeningModule = nil
      }
    }
  }

  func send(_ item: UIApplicationShortcutItem) {
    sendEvent("onQuickAction", actionBody(item).mapValues { value -> Any? in value })
  }
}
