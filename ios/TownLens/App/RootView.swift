import SwiftData
import SwiftUI
import TownLensKit

struct RootView: View {
    @Environment(AppModel.self) var model
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    @Environment(\.modelContext) var context

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            ForEach(Tab.allCases.filter { $0 != .work || ops.isCrew }, id: \.self) { t in
                Group {
                    switch t {
                    case .work: WorkScreen()
                    case .status: TodayScreen()
                    case .map: MapScreen()
                    case .check: CheckScreen()
                    case .ar: ARScreen()
                    }
                }
                .tabItem { Label(t.title.in(lang), systemImage: t.symbol) }
                .tag(t)
                .toolbarBackground(Pal.paper, for: .tabBar)
                .toolbarBackground(.visible, for: .tabBar)
            }
        }
        .tint(Pal.green)
        .sheet(isPresented: $model.showSettings) { SettingsScreen() }
        .sheet(isPresented: $model.showReport) { ReportScreen() }
        .fullScreenCover(isPresented: $model.showIntro) { IntroScreen() }
        .fullScreenCover(isPresented: $model.showChooser) { ChooserScreen() }
        .environment(\.detailed, model.detailed)
        .overlay {
            if LaunchArgs.all.contains("-widgetPreview") { WidgetPreview() }
        }
        .task {
            // screenshot hooks
            let a = LaunchArgs.all
            if a.contains("-seedCheck") { seedDemoCheck() }
            if a.contains("-showReport") { model.showReport = true }
            if a.contains("-showSettings") { model.showSettings = true }
            // -opsDemo crew|resident: sign in to the field office as a demo person (with -opsBaseURL for a local server)
            if let who = LaunchArgs.value("-opsDemo"), await ops.login(as: who), who == "crew" { model.tab = .work }
        }
    }
}

extension RootView {
    func seedDemoCheck() {
        let p = LonLat(-84.7740, 10.8800)
        let pass = model.store.latest
        let r = spotReading(map: model.store.waterMap(for: pass), at: p, passDate: pass.date)
        let img = UIGraphicsImageRenderer(size: CGSize(width: 600, height: 600)).image { c in
            UIColor(red: 0.55, green: 0.47, blue: 0.33, alpha: 1).setFill(); c.fill(CGRect(x: 0, y: 0, width: 600, height: 600))
            UIColor(red: 0.42, green: 0.52, blue: 0.30, alpha: 1).setFill(); c.fill(CGRect(x: 0, y: 0, width: 600, height: 230))
        }
        context.insert(FieldCheckRecord(lat: p.lat, lon: p.lon, observation: .dry, note: "Barro seco donde se amarraban los botes.",
                                        radarReading: r.key, agreement: agreement(.dry, r), passDate: pass.date, passCode: pass.code,
                                        simulatedLocation: true, photo: img.jpegData(compressionQuality: 0.8)))
        do { try context.save() } catch { Log.checks.error("Seeding the demo check failed: \(String(describing: error), privacy: .public)") }
    }
}

/// Screenshot hook (-widgetPreview): the widget's views at their real sizes.
struct WidgetPreview: View {
    @Environment(AppModel.self) var model
    var body: some View {
        let e = StatusEntry(date: .now, status: model.store.status())
        VStack(spacing: 24) {
            StatusWidgetView(entry: e, forcedFamily: .systemSmall).padding(16).frame(width: 170, height: 170).background(Pal.paper).clipShape(.rect(cornerRadius: 22))
            StatusWidgetView(entry: e, forcedFamily: .systemMedium).padding(16).frame(width: 364, height: 170).background(Pal.paper).clipShape(.rect(cornerRadius: 22))
            StatusWidgetView(entry: e, forcedFamily: .accessoryRectangular).frame(width: 172, height: 76).foregroundStyle(.white)
                .padding(8).background(Color.gray.opacity(0.35)).clipShape(.rect(cornerRadius: 12))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(white: 0.55))
    }
}
