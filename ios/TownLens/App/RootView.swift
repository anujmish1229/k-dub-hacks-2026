import SwiftUI
import TownLensKit

struct RootView: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Environment(\.modelContext) var context

    var body: some View {
        @Bindable var model = model
        VStack(spacing: 0) {
            ZStack {
                Ink.ground.ignoresSafeArea()
                switch model.tab {
                case .status: StatusScreen()
                case .map: MapScreen()
                case .check: CheckScreen()
                case .ar: ARScreen()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            TabBar(tab: $model.tab)
        }
        .background(Ink.ground)
        .sheet(isPresented: $model.showSettings) { SettingsScreen() }
        .sheet(isPresented: $model.showReport) { ReportScreen() }
        .overlay {
            if ProcessInfo.processInfo.arguments.contains("-widgetPreview") { WidgetPreview() }
        }
        .task {
            // screenshot hooks
            let a = ProcessInfo.processInfo.arguments
            if a.contains("-seedCheck") { seedDemoCheck() }
            if a.contains("-showReport") { model.showReport = true }
            if a.contains("-showSettings") { model.showSettings = true }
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
        context.insert(FieldCheckRecord(lat: p.lat, lon: p.lon, observation: .dry, note: "Cracked mud where the boats used to tie up.",
                                        radarReading: r.key, agreement: agreement(.dry, r), passDate: pass.date, passCode: pass.code,
                                        simulatedLocation: true, photo: img.jpegData(compressionQuality: 0.8)))
        try? context.save()
    }
}

/// Four columns on panel above a hairline: outline icons over labels, active bone and italic.
struct TabBar: View {
    @Binding var tab: Tab
    @Environment(\.lang) var lang

    var body: some View {
        VStack(spacing: 0) {
            Hairline()
            HStack(spacing: 0) {
                ForEach(Tab.allCases, id: \.self) { t in
                    let on = t == tab
                    Button {
                        tab = t
                    } label: {
                        VStack(spacing: 4) {
                            Image(systemName: t.symbol)
                                .font(.system(size: 19, weight: on ? .regular : .light))
                                .frame(height: 22)
                            Text(t.title.in(lang))
                                .font(Typo.serif(14, italic: on))
                        }
                        .foregroundStyle(on ? Ink.bone : Ink.faint)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 9)
                        .padding(.bottom, 4)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .background(Ink.panel.ignoresSafeArea(edges: .bottom))
    }
}

/// Screenshot hook (-widgetPreview): the widget's views at their real sizes.
struct WidgetPreview: View {
    @Environment(AppModel.self) var model
    var body: some View {
        let e = StatusEntry(date: .now, status: model.store.status())
        VStack(spacing: 24) {
            StatusWidgetView(entry: e, forcedFamily: .systemSmall).padding(16).frame(width: 170, height: 170).background(Ink.ground).clipShape(.rect(cornerRadius: 22))
            StatusWidgetView(entry: e, forcedFamily: .systemMedium).padding(16).frame(width: 364, height: 170).background(Ink.ground).clipShape(.rect(cornerRadius: 22))
            StatusWidgetView(entry: e, forcedFamily: .accessoryRectangular).frame(width: 172, height: 76).foregroundStyle(.white)
                .padding(8).background(Color.gray.opacity(0.35)).clipShape(.rect(cornerRadius: 12))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(white: 0.25))
    }
}
