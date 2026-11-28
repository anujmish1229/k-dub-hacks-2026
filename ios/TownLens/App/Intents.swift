import AppIntents
import TownLensKit

/// "How is Caño Negro?" in Siri, Spotlight and Shortcuts: speaks the latest pass's status.
struct CanoNegroStatusIntent: AppIntent {
    static let title: LocalizedStringResource = "How is Caño Negro?"
    static let description = IntentDescription("Says how much water the Caño Negro wetland has on the latest NISAR radar pass, compared with normal.")
    static let openAppWhenRun = false

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let m = AppModel.shared
        let text = spokenSummary(m.store, m.store.latest, m.lang)
        return .result(dialog: IntentDialog(stringLiteral: text))
    }
}

/// Opens the field check, ready to take a photo.
struct StartFieldCheckIntent: AppIntent {
    static let title: LocalizedStringResource = "Start a field check"
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppModel.shared.tab = .check
        return .result()
    }
}

struct TownLensShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CanoNegroStatusIntent(),
                    phrases: ["How is Caño Negro in \(.applicationName)",
                              "Caño Negro status in \(.applicationName)",
                              "Cómo está Caño Negro en \(.applicationName)"],
                    shortTitle: "Caño Negro status",
                    systemImageName: "drop")
        AppShortcut(intent: StartFieldCheckIntent(),
                    phrases: ["Start a field check in \(.applicationName)"],
                    shortTitle: "Field check",
                    systemImageName: "camera.viewfinder")
    }
}
