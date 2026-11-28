import SwiftUI
import TownLensKit

/// Settings as a standard grouped form.
struct SettingsScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.dismiss) var dismiss
    @State private var alertsOn = false
    @State private var demoNote: String?
    @State private var showDemo = ProcessInfo.processInfo.arguments.contains("-demo")

    var body: some View {
        @Bindable var model = model
        let lang = model.lang
        NavigationStack {
            Form {
                Section(L.language.in(lang)) {
                    Picker(L.language.in(lang), selection: $model.langSetting) {
                        Text(L.followPhone.in(lang)).tag("")
                        Text("Español").tag("es")
                        Text("English").tag("en")
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Pal.paper)
                }
                Section {
                    if alertsOn {
                        Label(L.alertsEnabled.in(lang), systemImage: "bell.badge.fill").foregroundStyle(Pal.green)
                    } else {
                        Button {
                            Task { alertsOn = await Alerts.requestPermission() }
                        } label: {
                            Label(L.alertsOn.in(lang), systemImage: "bell")
                        }
                    }
                } header: {
                    Text(L.alerts.in(lang))
                } footer: {
                    Text(L.alertsBody.in(lang))
                }
                .listRowBackground(Pal.paper)
                Section(L.about.in(lang)) {
                    Text(L.aboutBody.in(lang))
                    Button { dismiss(); model.showIntro = true } label: { Label(L.howTitle.in(lang), systemImage: "questionmark.circle") }
                    Text(L.footnote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                }
                .listRowBackground(Pal.paper)
                Section {
                    if showDemo {
                        Button(L.simulatePass(lang, ["date": lang.date(model.store.latest.date, year: false)])) {
                            Task {
                                let ok = await Alerts.simulateLatest(model.store, lang: lang)
                                demoNote = ok ? L.simulated.in(lang) : L.alertsOn.in(lang)
                            }
                        }
                        Text(demoNote ?? L.simulateNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                    }
                } header: {
                    // hidden behind a long press so it doesn't read as a product feature
                    Text(L.demoTools.in(lang))
                        .onLongPressGesture(minimumDuration: 0.6) { withAnimation(.settle) { showDemo.toggle() } }
                        .accessibilityAddTraits(.isButton)
                        .accessibilityAction { showDemo.toggle() }
                }
                .listRowBackground(Pal.paper)
            }
            .scrollContentBackground(.hidden)
            .background(Pal.sand)
            .navigationTitle(L.settings.in(lang))
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button(L.done.in(lang)) { dismiss() }.fontWeight(.semibold) }
            }
        }
        .modifier(TownLensBase())
        .environment(\.lang, lang)
        .task { alertsOn = await Alerts.authorized() }
    }
}
