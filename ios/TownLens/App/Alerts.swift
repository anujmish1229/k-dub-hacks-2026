import Foundation
import TownLensKit
import UserNotifications

/// Test runs pass -silent: read-aloud plays at zero volume and alerts arrive without a sound, so tests can run
/// next to someone watching a movie. Everything else behaves the same.
enum Quiet {
    static let on = ProcessInfo.processInfo.arguments.contains("-silent")
}

/// Local notifications: a free Apple ID has no push, so the app checks its data against the last pass it has seen.
enum Alerts {
    static let lastSeenKey = "lastSeenPass"

    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    static func authorized() async -> Bool {
        await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized
    }

    /// "New radar pass: the lagoon lost 133 ha since Nov 12".
    static func content(_ store: DataStore, _ p: Pass, lang: Lang) -> UNMutableNotificationContent {
        let s = store.status(of: p)
        let c = UNMutableNotificationContent()
        c.title = "\(L.alertTitle.in(lang)), \(lang.date(p.date, year: false))"
        if let prev = s.previous, let d = s.deltaHa {
            c.body = L.alertBody(lang, ["verb": (d < 0 ? L.lost : L.gained).in(lang), "ha": lang.num(abs(d)),
                                        "date": lang.date(prev.date, year: false), "pct": "\(lang.signed(s.figures.pctVsNormal))%"])
        } else {
            c.body = "\(lang.signed(s.figures.pctVsNormal))% \(L.vsNormalOpen.in(lang))"
        }
        c.sound = Quiet.on ? nil : .default
        c.userInfo = ["pass": p.id]
        return c
    }

    /// On launch: if the bundled or refreshed data holds a pass newer than the last one seen, tell the user once.
    static func checkForNewPass(_ store: DataStore, lang: Lang) async {
        let d = UserDefaults.standard
        let latest = store.latest.id
        guard let seen = d.string(forKey: lastSeenKey) else {
            d.set(latest, forKey: lastSeenKey) // first launch: nothing is "new" yet
            return
        }
        guard seen != latest, await authorized() else { return }
        d.set(latest, forKey: lastSeenKey)
        let req = UNNotificationRequest(identifier: "pass-\(latest)", content: content(store, store.latest, lang: lang),
                                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false))
        try? await UNUserNotificationCenter.current().add(req)
    }

    /// Demo tools: the alert residents will get when the latest pass arrives, in a few seconds so the phone can be locked.
    static func simulateLatest(_ store: DataStore, lang: Lang, delay: TimeInterval = 5) async -> Bool {
        if !(await authorized()) { guard await requestPermission() else { return false } }
        // one demo alert at a time: older ones would stack up in Notification Center
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        let req = UNNotificationRequest(identifier: "demo-\(UUID().uuidString)", content: content(store, store.latest, lang: lang),
                                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false))
        do { try await UNUserNotificationCenter.current().add(req); return true } catch { return false }
    }
}
