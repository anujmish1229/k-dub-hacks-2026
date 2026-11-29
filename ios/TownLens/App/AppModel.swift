import Observation
import SwiftUI
import TownLensKit

enum Tab: String, CaseIterable, Hashable {
    /** the field crew's work (shown only when signed in to the field office as crew) */
    case work
    case status, map, check, ar

    var title: Tr {
        switch self {
        case .work: LO.tabWork
        case .status: L.tabToday
        case .map: L.tabMap
        case .check: L.tabReport
        case .ar: L.tab3D
        }
    }

    var symbol: String {
        switch self {
        case .work: "checklist"
        case .status: "water.waves"
        case .map: "map"
        case .check: "camera"
        case .ar: "cube"
        }
    }
}

@MainActor
@Observable
final class AppModel {
    static let shared = AppModel()

    let store: DataStore
    var tab: Tab = .status
    /** index into store.passes of the pass shown on Status and Map */
    var passIndex: Int
    var showSettings = false
    var showReport = false
    /** a sample flag to show on the map (from the acta's flag list) */
    var mapFocusFlag: String?
    /** a map tool asked for from the Today answers */
    var mapRequest: MapTool?
    var showIntro: Bool
    /** the first-load menu: everyday view or detailed view (like the website's entry screen) */
    var showChooser: Bool
    /** "simple" (everyone) or "detailed" (SINAC, guides, technical readers); changeable in Settings */
    var viewMode: String {
        didSet { UserDefaults.standard.set(viewMode, forKey: "viewMode") }
    }
    var detailed: Bool { viewMode == "detailed" }
    /** the boat route on the newest pass, for the Today answer (computed once in the background) */
    var latestBoat: BoatRoute?

    /** "" follows the phone */
    var langSetting: String {
        didSet { UserDefaults.standard.set(langSetting, forKey: "lang") }
    }

    var lang: Lang { Lang(rawValue: langSetting) ?? .system }
    var pass: Pass { store.passes[passIndex] }

    private init() {
        // The snapshot ships inside the app, so failing here means a broken build, not bad user input:
        // stop with a message that names the cause instead of a bare force-unwrap trap.
        guard let root = Bundle.main.url(forResource: "Data", withExtension: nil) else {
            Log.data.fault("Bundled Data folder is missing; run scripts/sync-data.sh and rebuild")
            fatalError("Town Lens: bundled Data folder is missing (run scripts/sync-data.sh)")
        }
        do {
            store = try DataStore(root: root)
        } catch {
            Log.data.fault("Bundled data snapshot is unreadable: \(String(describing: error), privacy: .public)")
            fatalError("Town Lens: bundled data snapshot is unreadable: \(error)")
        }
        passIndex = store.passes.count - 1
        langSetting = UserDefaults.standard.string(forKey: "lang") ?? ""
        let a0 = LaunchArgs.all
        let savedMode = UserDefaults.standard.string(forKey: "viewMode")
        viewMode = LaunchArgs.value("-viewMode") ?? savedMode ?? "simple"
        // first launch: the menu, then the intro. Tests and screenshots skip both with -skipIntro.
        let chooser = a0.contains("-showChooser") || (savedMode == nil && !a0.contains("-skipIntro") && !a0.contains("-showIntro"))
        showChooser = chooser
        showIntro = !chooser && (a0.contains("-showIntro") || (!UserDefaults.standard.bool(forKey: "introSeen") && !a0.contains("-skipIntro")))
        let store = self.store
        Task.detached(priority: .utility) {
            guard let m = store.waterMap(for: store.latest) else { return }
            let r = boatRoute(map: m, channels: GeoData.channels, from: Geo.riverEntry, to: Geo.lagoonCenter)
            await MainActor.run { AppModel.shared.latestBoat = r }
        }
        // the UI-test and screenshot hooks
        if let t = LaunchArgs.value("-tab").flatMap(Tab.init(rawValue:)) { tab = t }
        if let l = LaunchArgs.value("-langOverride") { langSetting = l }
    }

    func plain(_ p: Pass? = nil) -> Plain {
        let p = p ?? pass
        return Plain(store: store, pass: p, boat: p.id == store.latest.id ? latestBoat : nil, lang: lang)
    }

    func choose(detailed: Bool) {
        viewMode = detailed ? "detailed" : "simple"
        showChooser = false
        if !UserDefaults.standard.bool(forKey: "introSeen") && !LaunchArgs.all.contains("-skipIntro") {
            // the intro follows once the menu has gone
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(450))
                self.showIntro = true
            }
        }
    }

    func finishIntro() {
        UserDefaults.standard.set(true, forKey: "introSeen")
        showIntro = false
    }

    func showLatest() {
        passIndex = store.passes.count - 1
        tab = .status
    }
}
