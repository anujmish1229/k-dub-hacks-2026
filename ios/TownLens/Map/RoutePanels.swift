import SwiftUI
import TownLensKit

/// Where does water from here go? The route to water that's there most years, with the ground along it.
struct FlowPanel: View {
    @Environment(\.lang) var lang
    let result: FlowResult?
    let busy: Bool
    var onClose: () -> Void = {}

    var body: some View {
        ScrollView {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(L.whereWaterGoes.in(lang)).font(Typo.headline)
                Spacer()
                Button(L.close.in(lang), action: onClose).buttonStyle(QuietButtonStyle())
            }
            if let r = result {
                Text(reachedText(r)).font(Typo.panel(21)).fixedSize(horizontal: false, vertical: true)
                Profile(points: r.profile, events: r.events).frame(height: 70)
                DetailsDisclosure {
                    Text(lang == .es ? "Recorre \(fmt(r.km)) km y baja \(fmt(r.dropM)) m." : "It runs \(fmt(r.km)) km and drops \(fmt(r.dropM)) m.")
                    Text(L.flowNote.in(lang))
                }
            } else {
                Text(busy ? "…" : L.flowHint.in(lang)).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
            }
            Text(lang == .es ? "Una guía sencilla, no un modelo del agua." : "A simple guide, not a water model.").font(.footnote).foregroundStyle(Pal.ink3)
        }
        .padding(20)
        }
    }

    func fmt(_ m: Double) -> String { String(format: "%.1f", m).replacingOccurrences(of: ".", with: lang == .es ? "," : ".") }

    func reachedText(_ r: FlowResult) -> String {
        switch r.reached {
        case .already: L.flowAlready.in(lang)
        case .water: L.flowReaches.in(lang)
        case .edge: L.flowEdge.in(lang)
        }
    }
}

/// The ground along the route; where water is most years, the line turns blue.
struct Profile: View {
    let points: [ProfilePoint]
    let events: [FlowEvent]

    var body: some View {
        Canvas { ctx, s in
            guard let last = points.last, last.km > 0 else { return }
            let lo = (points.map(\.m).min() ?? 0) - 0.5, hi = (points.map(\.m).max() ?? 1) + 0.5
            func pt(_ km: Double, _ m: Double) -> CGPoint {
                CGPoint(x: km / last.km * s.width, y: s.height - (m - lo) / (hi - lo) * s.height)
            }
            var ground = Path()
            ground.move(to: CGPoint(x: 0, y: s.height))
            for p in points { ground.addLine(to: pt(p.km, p.m)) }
            ground.addLine(to: CGPoint(x: s.width, y: s.height))
            ctx.fill(ground, with: .color(Pal.land))
            var line = Path()
            for (i, p) in points.enumerated() {
                if i == 0 { line.move(to: pt(p.km, p.m)) } else { line.addLine(to: pt(p.km, p.m)) }
            }
            ctx.stroke(line, with: .color(Pal.ink3), lineWidth: 1.2)
            var wet = Path()
            for p in points where p.occ >= mostlyWet {
                let q = pt(p.km, p.m); wet.addRect(CGRect(x: q.x - 1.5, y: q.y - 1.5, width: 3, height: 3))
            }
            ctx.fill(wet, with: .color(Pal.water))
            for e in events where e.kind == .rise {
                let q = pt(e.km, e.m)
                ctx.fill(Path(CGRect(x: q.x - 3, y: q.y - 3, width: 6, height: 6)), with: .color(Pal.dry))
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Pal.rule, lineWidth: 1))
        .accessibilityHidden(true)
    }
}

/// Boat route on the photo shown: passable / uncertain / dry, never "deep" or "safe".
struct BoatPanel: View {
    @Environment(\.lang) var lang
    let route: BoatRoute?
    let from: LonLat
    let busy: Bool
    let pass: Pass
    var onClose: () -> Void = {}

    var body: some View {
        ScrollView {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(L.boatRoute.in(lang)).font(Typo.headline)
                Spacer()
                Button(L.close.in(lang), action: onClose).buttonStyle(QuietButtonStyle())
            }
            Text(L.boatTo(lang, ["date": lang.longDate(pass.date, weekday: false)])).font(.subheadline).foregroundStyle(Pal.ink2)
            if let r = route {
                Text(r.dryKm > 0.3 ? L.aBoatsDry.in(lang) : r.uncertainKm > r.passableKm ? L.aBoatsNarrow.in(lang) : L.aBoatsOpen.in(lang))
                    .font(Typo.panel(20)).fixedSize(horizontal: false, vertical: true)
                // the limit always shows, next to the answer
                Label(L.noDepth.in(lang), systemImage: "info.circle").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.ink2)
                    .fixedSize(horizontal: false, vertical: true)
                DetailsDisclosure {
                    row(.passable, L.boatPassable, r.passableKm)
                    row(.uncertain, L.boatUncertain, r.uncertainKm)
                    row(.dry, L.boatDry, r.dryKm)
                }
            } else {
                Text(busy ? "…" : L.boatHint.in(lang)).font(.body).foregroundStyle(Pal.ink2)
                Label(L.noDepth.in(lang), systemImage: "info.circle").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.ink2)
            }
            Text(L.boatHint.in(lang)).font(.footnote).foregroundStyle(Pal.ink3).fixedSize(horizontal: false, vertical: true)
        }
        .padding(20)
        }
    }

    func row(_ k: BoatSegment.Kind, _ label: Tr, _ km: Double) -> some View {
        HStack(alignment: .firstTextBaseline) {
            RouteSwatch(kind: k)
            Text(label.in(lang)).font(.subheadline).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
            Spacer()
            Text(String(format: "%.1f km", km).replacingOccurrences(of: ".", with: lang == .es ? "," : ".")).font(.subheadline.monospacedDigit().weight(.semibold))
        }
    }
}

struct RouteSwatch: View {
    let kind: BoatSegment.Kind
    var body: some View {
        Canvas { ctx, s in
            var p = Path()
            p.move(to: CGPoint(x: 0, y: s.height / 2)); p.addLine(to: CGPoint(x: s.width, y: s.height / 2))
            switch kind {
            case .passable: ctx.stroke(p, with: .color(Ink.water), lineWidth: 4)
            case .uncertain: ctx.stroke(p, with: .color(Ink.veg), style: StrokeStyle(lineWidth: 3, dash: [5, 3]))
            case .dry: ctx.stroke(p, with: .color(Ink.dry), style: StrokeStyle(lineWidth: 3, dash: [2, 3]))
            }
        }
        .frame(width: 22, height: 8)
        .accessibilityHidden(true)
    }
}
