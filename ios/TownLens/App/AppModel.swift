import Observation
import SwiftUI
import TownLensKit

enum Tab: String, CaseIterable, Hashable {
    case status, map, check, ar

    var title: Tr {
        switch self {
        case .status: L.tabStatus
        case .map: L.tabMap
        case .check: L.tabCheck
        case .ar: L.tabAR
        }
    }

    var symbol: String {
        switch self {
        case .status: "doc.text"
        case .map: "map"
        case .check: "camera.viewfinder"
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
        // the UI-test and screenshot hooks
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-tab"), i + 1 < args.count, let t = Tab(rawValue: args[i + 1]) { tab = t }
        if let i = args.firstIndex(of: "-langOverride"), i + 1 < args.count { langSetting = args[i + 1] }
    }

    func showLatest() {
        passIndex = store.passes.count - 1
        tab = .status
    }
}
