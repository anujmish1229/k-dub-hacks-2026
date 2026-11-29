import SwiftUI
import TownLensKit

/// First launch: the same choice as the website's entry screen, stacked for a phone.
/// The everyday view on top (today's water in plain words), the detailed view below (the numbers in view).
struct ChooserScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var showSignIn = false

    var body: some View {
        let pass = model.store.latest
        let f = pass.figures
        let plain = model.plain(pass)
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text("Town Lens").font(Typo.panel(20))
                Spacer()
                // the field office's crew and residents sign in here too (demo accounts)
                Button(LO.crewEntry.in(lang)) { showSignIn = true }
                    .buttonStyle(QuietButtonStyle())
                    .accessibilityIdentifier("chooseSignIn")
            }
            .padding(.horizontal, 20)
            .frame(height: 44)

            // everyday
            Button { model.choose(detailed: false) } label: {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .center, spacing: 12) {
                        LagoonPicture(today: model.store.waterMap(for: pass),
                                      normal: model.store.normalMap(forMonth: Int(pass.date.dropFirst(5).prefix(2)) ?? 11),
                                      key: "chooser", label: false)
                            .frame(width: 92, height: 92)
                        Text(plain.sentence).font(Typo.panel(17)).foregroundStyle(Pal.ink)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(12)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Pal.rule, lineWidth: 1))
                    Text(L.chooseSimpleQ.in(lang)).font(Typo.panel(28, relativeTo: .title)).foregroundStyle(Pal.ink)
                    Text(L.chooseSimpleLine.in(lang)).font(.body).foregroundStyle(Pal.ink2)
                    Label(L.chooseSimpleButton.in(lang), systemImage: "arrow.right")
                        .labelStyle(TrailingIcon())
                        .font(.headline).foregroundStyle(.white)
                        .padding(.horizontal, 20).frame(minHeight: 48)
                        .background(Pal.green, in: Capsule())
                }
                .padding(20)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .background(Pal.sand)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityIdentifier("chooseSimple")

            // detailed
            Button { model.choose(detailed: true) } label: {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        Text("\(f.pctVsNormal > 0 ? "+" : f.pctVsNormal < 0 ? "−" : "")\(abs(f.pctVsNormal))%")
                            .font(.system(size: 40, weight: .regular, design: .monospaced))
                            .foregroundStyle(f.verdict == .drier ? Pal.dry : f.verdict == .wetter ? Pal.waterInk : Pal.ink)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(lang == .es ? "agua abierta vs. lo normal" : "open water vs normal").font(.subheadline).foregroundStyle(Pal.ink2)
                            Text("NISAR \(pass.date), \(lang.num(f.openWaterHa)) + \(lang.num(f.vegWaterHa)) ha")
                                .font(.caption.monospacedDigit()).foregroundStyle(Pal.ink3)
                        }
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Pal.paperDim, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Pal.rule, lineWidth: 1))
                    Text(L.chooseDetailedQ.in(lang)).font(Typo.panel(28, relativeTo: .title)).foregroundStyle(Pal.ink)
                    Text(L.chooseDetailedLine.in(lang)).font(.body).foregroundStyle(Pal.ink2)
                    Label(L.chooseDetailedButton.in(lang), systemImage: "arrow.right")
                        .labelStyle(TrailingIcon())
                        .font(.headline).foregroundStyle(Pal.ink)
                        .padding(.horizontal, 20).frame(minHeight: 48)
                        .overlay(Capsule().stroke(Pal.ink, lineWidth: 2))
                }
                .padding(20)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .background(Pal.paper)
                .overlay(alignment: .top) { Hairline() }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityIdentifier("chooseDetailed")

            Text(L.chooseLater.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                .frame(maxWidth: .infinity).padding(.vertical, 10)
                .background(Pal.paper)
        }
        .background(Pal.sand)
        .modifier(TownLensBase())
        .environment(\.lang, lang)
        .sheet(isPresented: $showSignIn) {
            NavigationStack {
                SignInScreen { role in
                    showSignIn = false
                    // let the sheet go before the menu itself closes
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(400))
                        model.choose(detailed: false)
                        model.tab = role == "crew" ? .work : .check
                    }
                }
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(L.close.in(lang)) { showSignIn = false } }
                }
            }
            .modifier(TownLensBase())
            .environment(\.lang, lang)
        }
    }
}

/// Text first, then the icon (an arrow after the words, like the website's buttons).
struct TrailingIcon: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 8) { configuration.title; configuration.icon }
    }
}
