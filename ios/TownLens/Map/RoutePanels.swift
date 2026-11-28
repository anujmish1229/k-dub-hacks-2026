import SwiftUI
import TownLensKit

/// Where does water from here go? (web SimPanel): the route to water that's there most years, with its profile.
struct FlowPanel: View {
    @Environment(\.lang) var lang
    let result: FlowResult?
    let busy: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let r = result {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(String(format: "%.1f", r.km).replacingOccurrences(of: ".", with: lang == .es ? "," : "."))
                        .font(Typo.serif(44)).kerning(-1)
                    Text("km").font(Typo.serif(20, italic: true))
                    Spacer()
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("\(L.drop.in(lang)) \(fmt(r.dropM)) m").font(Typo.mono(12.5))
                        Text("\(L.climb.in(lang)) \(fmt(r.climbM)) m").font(Typo.mono(12.5)).foregroundStyle(Ink.muted)
                    }
                }
                .foregroundStyle(Ink.waterInk)
                Text(reachedText(r)).font(Typo.serif(16))
                Profile(points: r.profile, events: r.events).frame(height: 70).padding(.top, 4)
                Text(L.flowNote.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint)
            } else {
                Text(busy ? "…" : L.flowIntro.in(lang)).font(Typo.serif(16)).foregroundStyle(Ink.muted)
                Text(L.flowNote.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 14)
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

/// The ground along the route, with where it reaches the floodplain.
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
            ctx.fill(ground, with: .color(Ink.panelRaised))
            var line = Path()
            for (i, p) in points.enumerated() { i == 0 ? line.move(to: pt(p.km, p.m)) : line.addLine(to: pt(p.km, p.m)) }
            ctx.stroke(line, with: .color(Ink.muted), lineWidth: 1)
            // where water is most years, the line turns blue
            var wet = Path()
            for p in points where p.occ >= mostlyWet {
                let q = pt(p.km, p.m); wet.addRect(CGRect(x: q.x - 1, y: q.y - 1, width: 2, height: 2))
            }
            ctx.fill(wet, with: .color(Ink.water))
            for e in events where e.kind == .rise {
                let q = pt(e.km, e.m)
                ctx.fill(Path(CGRect(x: q.x - 2.5, y: q.y - 2.5, width: 5, height: 5)), with: .color(Ink.dry))
            }
        }
        .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
        .accessibilityHidden(true)
    }
}

/// Boat route on the selected pass: passable / uncertain / dry, never "deep" or "safe".
struct BoatPanel: View {
    @Environment(\.lang) var lang
    let route: BoatRoute?
    let from: LonLat
    let busy: Bool
    let pass: Pass

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(L.boatTo(lang, ["date": lang.date(pass.date)])).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
            if let r = route {
                row(.passable, L.boatPassable, r.passableKm)
                row(.uncertain, L.boatUncertain, r.uncertainKm)
                row(.dry, L.boatDry, r.dryKm)
                Hairline().padding(.vertical, 4)
                Text(r.dryKm > 0.05 ? L.boatBlocked.in(lang) : L.boatOpen.in(lang)).font(Typo.serif(16))
            } else {
                Text(busy ? "…" : L.boatHint.in(lang)).font(Typo.serif(16)).foregroundStyle(Ink.muted)
            }
            Text(L.boatNote.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint).padding(.top, 2)
        }
        .padding(.horizontal, 20)
        .padding(.top, 14)
    }

    func row(_ k: BoatSegment.Kind, _ label: Tr, _ km: Double) -> some View {
        HStack(alignment: .firstTextBaseline) {
            RouteSwatch(kind: k)
            Text(label.in(lang)).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
            Spacer()
            Text(String(format: "%.1f km", km).replacingOccurrences(of: ".", with: lang == .es ? "," : ".")).font(Typo.record)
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
