import Observation
import SwiftUI
import TownLensKit

enum Tab: String, CaseIterable, Hashable {
    case status, map, check, ar

    var title: Tr {
        switch self {
        case .status: L.tabToday
        case .map: L.tabMap
        case .check: L.tabReport
        case .ar: L.tab3D
        }
    }

    var symbol: String {
        switch self {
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
    /** the boat route on the newest pass, for the Today answer (computed once in the background) */
    var latestBoat: BoatRoute?

    /** "" follows the phone */
    var langSetting: String {
        didSet { UserDefaults.standard.set(langSetting, forKey: "lang") }
    }

    var lang: Lang { Lang(rawValue: langSetting) ?? .system }
    var pass: Pass { store.passes[passIndex] }

    private init() {
        let root = Bundle.main.url(forResource: "Data", withExtension: nil)!
        store = try! DataStore(root: root)
        passIndex = store.passes.count - 1
        langSetting = UserDefaults.standard.string(forKey: "lang") ?? ""
        let a0 = ProcessInfo.processInfo.arguments
        showIntro = a0.contains("-showIntro") || (!UserDefaults.standard.bool(forKey: "introSeen") && !a0.contains("-skipIntro"))
        let store = self.store
        Task.detached(priority: .utility) {
            guard let m = store.waterMap(for: store.latest) else { return }
            let r = boatRoute(map: m, channels: GeoData.channels, from: Geo.riverEntry, to: Geo.lagoonCenter)
            await MainActor.run { AppModel.shared.latestBoat = r }
        }
        // the UI-test and screenshot hooks
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-tab"), i + 1 < args.count, let t = Tab(rawValue: args[i + 1]) { tab = t }
        if let i = args.firstIndex(of: "-langOverride"), i + 1 < args.count { langSetting = args[i + 1] }
    }

    func plain(_ p: Pass? = nil) -> Plain {
        let p = p ?? pass
        return Plain(store: store, pass: p, boat: p.id == store.latest.id ? latestBoat : nil, lang: lang)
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
