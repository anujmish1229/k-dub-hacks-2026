import SwiftData
import SwiftUI
import UserNotifications

@main
struct TownLensApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @State private var model = AppModel.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .environment(\.lang, model.lang)
                .modifier(TownLensBase())
                .onOpenURL { url in
                    // townlens://status from the widget, townlens://check, townlens://map
                    if let t = Tab(rawValue: url.host() ?? "") { model.tab = t }
                    if url.host() == "status" { model.showLatest() }
                }
                .task { await Alerts.checkForNewPass(model.store, lang: model.lang) }
        }
        .modelContainer(for: FieldCheckRecord.self)
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    // show the banner even when the app is open (the demo fires it while the app may be in front)
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        Quiet.on ? [.banner, .list] : [.banner, .sound, .list]
    }

    // tapping the alert opens Status on the newest pass
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        await MainActor.run { AppModel.shared.showLatest() }
    }
}
