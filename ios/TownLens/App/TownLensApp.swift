import SwiftData
import SwiftUI
import UserNotifications

@main
struct TownLensApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @State private var model = AppModel.shared
    @State private var ops = OpsModel.shared
    private let container = TownLensApp.makeContainer()

    init() {
        // a report left behind by a killed app must not stay on disk
        ReportPages.removeRenderedReports()
    }

    /// The field-check store, with Complete file protection: coordinates, notes and photos are unreadable while the phone is locked.
    /// Keeps SwiftData's default location, so checks saved by earlier builds are still there.
    static func makeContainer() -> ModelContainer {
        let fm = FileManager.default
        let dir = URL.applicationSupportDirectory
        let storeURL = dir.appending(path: "default.store")
        let complete: [FileAttributeKey: Any] = [.protectionKey: FileProtectionType.complete]
        do {
            try fm.createDirectory(at: dir, withIntermediateDirectories: true, attributes: complete)
            // new files inherit the folder's class; files from earlier builds are upgraded here
            try fm.setAttributes(complete, ofItemAtPath: dir.path)
            let existing = (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
            for f in existing where f.lastPathComponent.hasPrefix("default.store") || f.lastPathComponent.hasPrefix(".default_SUPPORT") {
                try? fm.setAttributes(complete, ofItemAtPath: f.path)
            }
        } catch {
            Log.checks.error("Setting file protection on the store failed: \(String(describing: error), privacy: .public)")
        }
        do {
            return try ModelContainer(for: FieldCheckRecord.self, configurations: ModelConfiguration(url: storeURL))
        } catch {
            // keep the app usable (checks just won't persist) rather than crash at launch
            Log.checks.fault("Opening the field-check store failed: \(String(describing: error), privacy: .public)")
            do {
                return try ModelContainer(for: FieldCheckRecord.self, configurations: ModelConfiguration(isStoredInMemoryOnly: true))
            } catch {
                fatalError("Town Lens: could not create even an in-memory store: \(error)")
            }
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .environment(ops)
                .environment(\.lang, model.lang)
                .modifier(TownLensBase())
                .onOpenURL { url in
                    // townlens://status from the widget, townlens://check, townlens://map
                    if let t = Tab(rawValue: url.host() ?? "") { model.tab = t }
                    if url.host() == "status" { model.showLatest() }
                }
                .task { await Alerts.checkForNewPass(model.store, lang: model.lang) }
                .task { await ops.start() }
        }
        .modelContainer(container)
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
