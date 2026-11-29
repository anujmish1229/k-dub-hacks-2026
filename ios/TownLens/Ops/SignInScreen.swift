import SwiftUI
import TownLensKit

/// Sign in to the field office with the demo people (the judging rules ask mobile apps for demo logins).
/// Pushed from Settings > Oficina de campo.
struct SignInScreen: View {
    @Environment(AppModel.self) var model
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    @Environment(\.openURL) var openURL
    /** where to go after signing in (the first-launch menu passes its own); nil: close Settings and open the tab */
    var onSignedIn: ((String) -> Void)?
    @State private var busy: String?
    @State private var failed = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(LO.signInIntro.in(lang)).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                if let me = ops.me {
                    signedIn(me)
                } else {
                    choices
                }
                if failed {
                    Label(LO.signInFailed.in(lang), systemImage: "exclamationmark.triangle.fill")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(Pal.alert)
                }
                Text(LO.demoNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                Text("\(LO.server.in(lang)): \(OpsAPI.base.absoluteString)").font(.caption.monospacedDigit()).foregroundStyle(Pal.ink3)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 18)
        }
        .background(Pal.sand)
        .navigationTitle(LO.office.in(lang))
        .navigationBarTitleDisplayMode(.inline)
    }

    func signedIn(_ me: OpsUser) -> some View {
        PanelCard {
            VStack(alignment: .leading, spacing: 10) {
                Text(LO.signedInAs.in(lang)).font(.subheadline).foregroundStyle(Pal.ink2)
                Text(me.shortName).font(Typo.title).foregroundStyle(Pal.ink)
                Text([LO.role(me.role).in(lang), me.org].filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundStyle(Pal.ink2)
                if me.isCrew {
                    Button(LO.myWork.in(lang)) {
                        if let onSignedIn { onSignedIn("crew") } else { model.showSettings = false; model.tab = .work }
                    }
                        .buttonStyle(PrimaryButtonStyle())
                        .padding(.top, 4)
                }
                Button(LO.signOut.in(lang)) {
                    Task {
                        busy = "out"
                        await ops.logout()
                        if model.tab == .work { model.tab = .status }
                        busy = nil
                    }
                }
                .buttonStyle(OutlineButtonStyle())
                .disabled(busy != nil)
                .accessibilityIdentifier("opsSignOut")
            }
        }
    }

    var choices: some View {
        VStack(alignment: .leading, spacing: 14) {
            option(LO.asCrew, LO.asCrewNote, primary: true, id: "opsAsCrew") { await signIn("crew") }
            option(LO.asResident, LO.asResidentNote, primary: false, id: "opsAsResident") { await signIn("resident") }
            option(LO.asOffice, LO.asOfficeNote, primary: false, id: "opsAsOffice") { openURL(OpsAPI.base.appending(path: "login")) }
        }
    }

    func option(_ title: Tr, _ note: Tr, primary: Bool, id: String, _ go: @escaping () async -> Void) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Group {
                if primary {
                    Button { Task { await go() } } label: { label(title, id) }.buttonStyle(PrimaryButtonStyle())
                } else {
                    Button { Task { await go() } } label: { label(title, id).frame(maxWidth: .infinity) }.buttonStyle(OutlineButtonStyle())
                }
            }
            .disabled(busy != nil)
            .accessibilityIdentifier(id)
            Text(note.in(lang)).font(.footnote).foregroundStyle(Pal.ink3).padding(.horizontal, 4)
        }
    }

    func label(_ title: Tr, _ id: String) -> some View {
        HStack(spacing: 8) {
            if busy == id { ProgressView().tint(id == "opsAsCrew" ? Color.white : Pal.ink) }
            Text(title.in(lang)).multilineTextAlignment(.center)
        }
    }

    func signIn(_ role: String) async {
        busy = role == "crew" ? "opsAsCrew" : "opsAsResident"
        failed = false
        let ok = await ops.login(as: role)
        busy = nil
        failed = !ok
        if ok, let onSignedIn {
            onSignedIn(role)
        } else if ok && role == "crew" {
            model.showSettings = false
            model.tab = .work
        } else if ok && role == "resident" {
            model.showSettings = false
            model.tab = .check
        }
    }
}
