import SwiftUI
import TownLensKit

/// Settings as a standard grouped form.
struct SettingsScreen: View {
    @Environment(AppModel.self) var model
    @Environment(OpsModel.self) var ops
    @Environment(\.dismiss) var dismiss
    @State private var alertsOn = false
    @State private var demoNote: String?
    @State private var showDemo = LaunchArgs.all.contains("-demo")
    @AppStorage("demoLocation") private var demoLocation = false
    @State private var speaker = Speaker()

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
                    NavigationLink {
                        SignInScreen().environment(\.lang, lang)
                    } label: {
                        if let me = ops.me {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(me.shortName).font(.body.weight(.semibold))
                                Text(LO.role(me.role).in(lang)).font(.subheadline).foregroundStyle(Pal.ink2)
                            }
                        } else {
                            Label(LO.signIn.in(lang) + " (demo)", systemImage: "person.badge.key")
                        }
                    }
                    .accessibilityIdentifier("opsSignIn")
                } header: {
                    Text(LO.office.in(lang))
                } footer: {
                    Text(LO.officeFooter.in(lang))
                }
                .listRowBackground(Pal.paper)
                Section {
                    Picker(L.viewTitle.in(lang), selection: $model.viewMode) {
                        Text(L.viewSimple.in(lang)).tag("simple")
                        Text(L.viewDetailed.in(lang)).tag("detailed")
                    }
                    .pickerStyle(.segmented)
                    // the first-load menu again, with both views side by side
                    Button { dismiss(); model.showChooser = true } label: { Label(L.chooseAgain.in(lang), systemImage: "rectangle.split.1x2") }
                        .accessibilityIdentifier("chooseAgain")
                } header: {
                    Text(L.viewTitle.in(lang))
                } footer: {
                    Text(L.viewNote.in(lang))
                }
                .listRowBackground(Pal.paper)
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
                Section {
                    LabeledContent(L.voiceNow.in(lang), value: lang == .es ? "Sharvard (Piper)" : "LibriTTS-R (Piper)")
                    Button {
                        speaker.toggle(L.voiceSample.in(lang), lang: lang)
                    } label: {
                        Label((speaker.speaking ? L.stopReading : L.voiceTry).in(lang), systemImage: speaker.speaking ? "stop.fill" : "speaker.wave.2")
                    }
                } header: {
                    Text(L.voice.in(lang))
                } footer: {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(L.voiceCredit.in(lang))
                        if Voices.canImprove(lang) { Text(L.voiceHint.in(lang)) }
                    }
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
                        Toggle(L.demoLocation.in(lang), isOn: $demoLocation).tint(Pal.green)
                        Text(L.demoLocationNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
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
        .onDisappear { speaker.stop() }
    }
}
