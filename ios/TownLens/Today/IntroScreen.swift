import SwiftUI
import TownLensKit

/// First launch: three panels. What the app watches, how the satellite sees, what you can do.
struct IntroScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var page = 0

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                Button { model.finishIntro() } label: {
                    Text(L.skip.in(lang)).font(.body.weight(.semibold)).foregroundStyle(Pal.ink2)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .padding(.horizontal, 20)
            }
            .frame(height: 44)

            TabView(selection: $page) {
                panel(art: AnyView(LagoonPicture(today: model.store.waterMap(for: model.store.latest),
                                                 normal: model.store.normalMap(forMonth: 11), key: "intro")),
                      title: L.intro1T, body: L.intro1B).tag(0)
                panel(art: AnyView(SatelliteArt()), title: L.intro2T, body: L.intro2B).tag(1)
                panel(art: AnyView(HelpArt()), title: L.intro3T, body: L.intro3B).tag(2)
            }
            .tabViewStyle(.page(indexDisplayMode: .never))

            HStack(spacing: 8) {
                ForEach(0..<3) { i in
                    Capsule().fill(i == page ? Pal.green : Pal.ruleStrong).frame(width: i == page ? 22 : 8, height: 8)
                }
            }
            .animation(.settle, value: page)
            .accessibilityHidden(true)
            .padding(.vertical, 14)

            Group {
                if page < 2 {
                    Button(L.next.in(lang)) { withAnimation(.settle) { page += 1 } }
                } else {
                    Button(L.start.in(lang)) {
                        Task { _ = await Alerts.requestPermission(); model.finishIntro() }
                    }
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .padding(.horizontal, 20)
            .padding(.bottom, 12)
        }
        .background(Pal.sand)
        .modifier(TownLensBase())
        .environment(\.lang, lang)
    }

    func panel(art: AnyView, title: Tr, body: Tr) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                art
                    .frame(maxWidth: .infinity)
                    .padding(14)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
                Text(title.in(lang)).font(Typo.display).fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                Text(body.in(lang)).font(.title3).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
        }
    }
}

/// The satellite above the clouds, its beam passing through to the lagoon.
struct SatelliteArt: View {
    var body: some View {
        Canvas { ctx, s in
            let w = s.width, h = s.height
            ctx.fill(Path(CGRect(x: 0, y: 0, width: w, height: h)), with: .color(Pal.paper))
            // ground and lagoon cells
            ctx.fill(Path(CGRect(x: 0, y: h * 0.78, width: w, height: h * 0.22)), with: .color(Pal.land))
            let cell = max(6, w / 40)
            var lagoon = Path()
            for i in 0..<9 { for j in 0..<2 {
                lagoon.addRect(CGRect(x: w * 0.36 + CGFloat(i) * cell, y: h * 0.82 + CGFloat(j) * cell, width: cell - 1, height: cell - 1))
            } }
            ctx.fill(lagoon, with: .color(Pal.water))
            // beam
            var beam = Path()
            beam.move(to: CGPoint(x: w * 0.5, y: h * 0.16))
            beam.addLine(to: CGPoint(x: w * 0.33, y: h * 0.82))
            beam.addLine(to: CGPoint(x: w * 0.7, y: h * 0.82))
            beam.closeSubpath()
            ctx.fill(beam, with: .color(Pal.water.opacity(0.12)))
            // clouds
            for (x, y, r) in [(0.22, 0.48, 0.13), (0.5, 0.5, 0.16), (0.78, 0.46, 0.12), (0.36, 0.55, 0.1), (0.64, 0.56, 0.11)] {
                ctx.fill(Path(ellipseIn: CGRect(x: w * x - w * r, y: h * y - h * r * 0.55, width: w * r * 2, height: h * r * 1.1)),
                         with: .color(Color.white))
                ctx.stroke(Path(ellipseIn: CGRect(x: w * x - w * r, y: h * y - h * r * 0.55, width: w * r * 2, height: h * r * 1.1)),
                           with: .color(Pal.ruleStrong), lineWidth: 1)
            }
            // the satellite: a body and two solar wings, drawn in the panel's green
            let cx = w * 0.5, cy = h * 0.13, u = max(6, w / 40)
            ctx.fill(Path(roundedRect: CGRect(x: cx - u, y: cy - u * 0.8, width: u * 2, height: u * 1.6), cornerRadius: 2), with: .color(Pal.green))
            for side in [-1.0, 1.0] {
                let x0 = side < 0 ? cx - u * 1.3 - u * 3.2 : cx + u * 1.3
                ctx.fill(Path(CGRect(x: x0, y: cy - u * 0.55, width: u * 3.2, height: u * 1.1)), with: .color(Pal.greenDeep))
                var grid = Path()
                for k in 1..<4 { grid.move(to: CGPoint(x: x0 + u * 0.8 * CGFloat(k), y: cy - u * 0.55)); grid.addLine(to: CGPoint(x: x0 + u * 0.8 * CGFloat(k), y: cy + u * 0.55)) }
                ctx.stroke(grid, with: .color(.white.opacity(0.7)), lineWidth: 1)
                var arm = Path(); arm.move(to: CGPoint(x: cx + side * u, y: cy)); arm.addLine(to: CGPoint(x: cx + side * u * 1.3, y: cy))
                ctx.stroke(arm, with: .color(Pal.green), lineWidth: 2)
            }
        }
        .aspectRatio(1.3, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// Alerts and reports, as the panel's pictograms.
/// What helping looks like: a report and the satellite's answer, as the Reportar tab shows them.
struct HelpArt: View {
    @Environment(\.lang) var lang
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Swatch(kind: .dry, size: 18)
                Text(L.obsDryLong.in(lang)).font(.headline)
                Spacer()
                Text(lang == .es ? "hace 2 min" : "2 min ago").font(.caption).foregroundStyle(Pal.ink3)
            }
            Hairline()
            Label(L.satAgrees.in(lang), systemImage: "checkmark.circle.fill")
                .font(Typo.panel(19))
                .foregroundStyle(Pal.green)
            Text(lang == .es ? "Va en el informe para SINAC, con fecha y lugar." : "It goes in the report for SINAC, with date and place.")
                .font(.subheadline).foregroundStyle(Pal.ink2)
        }
        .padding(18)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Pal.rule, lineWidth: 1))
        .padding(.vertical, 16)
        .accessibilityHidden(true)
    }
}
