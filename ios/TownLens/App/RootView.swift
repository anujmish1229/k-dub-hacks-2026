import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang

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
