import SwiftUI
import TownLensKit

struct SettingsScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.dismiss) var dismiss
    @State private var alertsOn = false
    @State private var demoNote: String?
    @State private var showDemo = false

    var body: some View {
        @Bindable var model = model
        let lang = model.lang
        VStack(spacing: 0) {
            HStack {
                Text(L.settings.in(lang)).font(Typo.headline)
                Spacer()
                Button(L.done.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle(italic: false))
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 14)
            Hairline()
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    section(L.language.in(lang)) {
                        Segmented(items: [("", L.followPhone.in(lang)), ("es", "Español"), ("en", "English")], value: $model.langSetting, size: 15)
                    }
                    Hairline()
                    section(L.alerts.in(lang)) {
                        Text(L.alertsBody.in(lang)).font(Typo.serif(16))
                        if alertsOn {
                            Text(L.alertsEnabled.in(lang)).font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
                        } else {
                            Button(L.alertsOn.in(lang)) {
                                Task { alertsOn = await Alerts.requestPermission() }
                            }
                            .buttonStyle(PrimaryButtonStyle())
                        }
                    }
                    Hairline()
                    section(L.about.in(lang)) {
                        Text(L.aboutBody.in(lang)).font(Typo.serif(16))
                        Text(L.footnote.in(lang)).font(Typo.serif(14, italic: true)).foregroundStyle(Ink.faint)
                    }
                    Hairline()
                    // hidden behind a long press so it doesn't read as a product feature
                    VStack(alignment: .leading, spacing: 10) {
                        Text(L.demoTools.in(lang))
                            .font(Typo.serif(15, italic: true))
                            .foregroundStyle(Ink.faint)
                            .onLongPressGesture(minimumDuration: 0.6) { withAnimation(.settle) { showDemo.toggle() } }
                            .onTapGesture(count: 3) { withAnimation(.settle) { showDemo.toggle() } }
                        if showDemo || ProcessInfo.processInfo.arguments.contains("-demo") {
                            Button(L.simulatePass(lang, ["date": lang.date(model.store.latest.date, year: false)])) {
                                Task {
                                    let ok = await Alerts.simulateLatest(model.store, lang: lang)
                                    demoNote = ok ? L.simulated.in(lang) : L.alertsOn.in(lang)
                                }
                            }
                            .buttonStyle(OutlineButtonStyle())
                            Text(demoNote ?? L.simulateNote.in(lang)).font(Typo.serif(14, italic: true)).foregroundStyle(Ink.muted)
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 16)
                }
            }
        }
        .background(Ink.ground)
        .modifier(TownLensBase())
        .environment(\.lang, lang)
        .presentationBackground(Ink.ground)
        .task { alertsOn = await Alerts.authorized() }
    }

    func section<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(Typo.title)
            c()
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 16)
    }
}
