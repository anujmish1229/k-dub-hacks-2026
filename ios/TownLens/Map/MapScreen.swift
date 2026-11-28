import CoreLocation
import SwiftData
import SwiftUI
import TownLensKit

enum MapTool: Hashable { case time, flow, boat }

struct MapScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Query(sort: \FieldCheckRecord.date, order: .reverse) var checks: [FieldCheckRecord]
    @State private var tm: TimeMachine?
    @State private var tool: MapTool = .time
    @State private var spot: LonLat?
    @State private var flowStart: LonLat?
    @State private var flow: FlowResult?
    @State private var boatFrom: LonLat = Geo.riverEntry
    @State private var boat: BoatRoute?
    @State private var busy = false
    @State private var openCheck: FieldCheckRecord?

    var body: some View {
        VStack(spacing: 0) {
            Header()
            ZStack(alignment: .top) {
                WetlandMap(image: tm?.image, showFlags: true, focusFlag: model.mapFocusFlag, pins: pins, routes: routes,
                           onLongPress: longPress, onTapPin: tapPin)
                    .ignoresSafeArea(edges: [])
                if let spot, tool == .time, let tm {
                    SpotCard(reading: reading(at: spot, tm), at: spot, monthFrame: tm.source == .month) { self.spot = nil }
                        .padding(.horizontal, 12)
                        .padding(.top, 10)
                        .transition(.opacity)
                        .accessibilityElement(children: .contain)
                        .accessibilityIdentifier("spotCard")
                } else {
                    hint.padding(.top, 10)
                }
            }
            .overlay(alignment: .bottomTrailing) {
                Text(Basemap.attribution).font(Typo.serif(9, italic: true)).foregroundStyle(Ink.bone.opacity(0.7))
                    .padding(.horizontal, 6).padding(.bottom, 3)
            }
            .clipped()
            VStack(spacing: 0) {
                Hairline()
                Segmented(items: [(MapTool.time, L.timeMachine.in(lang)), (.flow, L.whereWaterGoes.in(lang)), (.boat, L.boatRoute.in(lang))],
                          value: $tool, size: 14)
                    .padding(.horizontal, 20)
                    .padding(.top, 12)
                switch tool {
                case .time:
                    if let tm { TimeMachinePanel(tm: tm) }
                case .flow:
                    FlowPanel(result: flow, busy: busy)
                case .boat:
                    BoatPanel(route: boat, from: boatFrom, busy: busy, pass: model.pass)
                }
            }
            .frame(height: 396, alignment: .top)
            .background(Ink.panel)
        }
        .sheet(item: $openCheck) { c in CheckDetail(check: c).presentationDetents([.medium, .large]) }
        .onAppear {
            if tm == nil {
                let t = TimeMachine(store: model.store)
                t.index = model.passIndex
                t.warm()
                tm = t
                applyDebugArgs(t)
            } else if tm?.source == .pass {
                tm?.index = model.passIndex
            }
        }
        .onChange(of: tm?.index) { if let tm, tm.source == .pass { model.passIndex = tm.index } }
        .onChange(of: tool) {
            spot = nil
            if tool == .boat && boat == nil { computeBoat() }
        }
        .onChange(of: model.passIndex) { if tool == .boat { computeBoat() } }
        .onDisappear { tm?.playing = false; model.mapFocusFlag = nil }
    }

    var hint: some View {
        Text(tool == .time ? L.longPressHint.in(lang) : tool == .flow ? L.flowHint.in(lang) : L.boatHint.in(lang))
            .font(Typo.serif(14, italic: true))
            .foregroundStyle(Ink.muted)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(Ink.panel)
            .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
    }

    var pins: [MapPin] {
        var p: [MapPin] = [
            MapPin(id: "village", at: Geo.village, kind: .place("Caño Negro")),
            MapPin(id: "lagoon", at: LonLat(-84.7795, 10.8775), kind: .label(L.lagoon.in(lang))),
            MapPin(id: "frio", at: LonLat(-84.7605, 10.9265), kind: .label("Río Frío")),
        ]
        p += checks.map { MapPin(id: $0.id.uuidString, at: $0.lonLat, kind: .check(agrees: $0.agree == .agrees ? true : $0.agree == .disagrees ? false : nil)) }
        if tool == .time, let spot { p.append(MapPin(id: "spot", at: spot, kind: .spot)) }
        if tool == .flow, let flowStart { p.append(MapPin(id: "spot", at: flowStart, kind: .spot)) }
        if tool == .boat { p.append(MapPin(id: "spot", at: boatFrom, kind: .spot)) }
        return p
    }

    var routes: [RouteLine] {
        switch tool {
        case .time: []
        case .flow: flow.map { [RouteLine(style: .flow, points: $0.path)] } ?? []
        case .boat: boat?.segments.map { s in
            RouteLine(style: s.kind == .passable ? .passable : s.kind == .uncertain ? .uncertain : .dry, points: s.points)
        } ?? []
        }
    }

    func reading(at p: LonLat, _ tm: TimeMachine) -> SpotReading {
        spotReading(map: tm.map, at: p, passDate: tm.frame?.date ?? model.pass.date)
    }

    func longPress(_ p: LonLat) {
        switch tool {
        case .time:
            withAnimation(.settle) { spot = p }
        case .flow:
            flowStart = p
            guard let g = model.store.grids() else { return }
            busy = true
            Task.detached(priority: .userInitiated) {
                let r = flowPath(g, from: p)
                await MainActor.run { flow = r; busy = false }
            }
        case .boat:
            boatFrom = p
            computeBoat()
        }
    }

    func computeBoat() {
        guard let m = model.store.waterMap(for: model.pass) else { return }
        let from = boatFrom
        let occ = GeoData.channels
        busy = true
        Task.detached(priority: .userInitiated) {
            let r = boatRoute(map: m, channels: occ, from: from, to: Geo.lagoonCenter)
            await MainActor.run { boat = r; busy = false }
        }
    }

    /// Screenshot hooks: -mapSource month, -mapShow change|often, -mapSpot lon,lat, -mapTool flow|boat
    func applyDebugArgs(_ t: TimeMachine) {
        let a = ProcessInfo.processInfo.arguments
        func arg(_ k: String) -> String? { a.firstIndex(of: k).flatMap { $0 + 1 < a.count ? a[$0 + 1] : nil } }
        if arg("-mapSource") == "month" { t.source = .month }
        if let i = arg("-mapIndex").flatMap(Int.init) { t.index = i }
        if arg("-mapShow") == "change" { t.show = .change }
        if arg("-mapShow") == "often" { t.show = .often }
        if let o = arg("-mapOutlook").flatMap(Int.init) { t.outlookIndex = o }
        let pt = arg("-mapSpot").map { $0.split(separator: ",").compactMap { Double($0) } }
        switch arg("-mapTool") {
        case "flow": tool = .flow
        case "boat": tool = .boat
        default: break
        }
        if let pt, pt.count == 2 {
            let p = LonLat(pt[0], pt[1])
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { longPress(p) }
        }
    }

    func tapPin(_ p: MapPin) {
        if case .check = p.kind, let c = checks.first(where: { $0.id.uuidString == p.id }) { openCheck = c }
    }
}

/// "Is there water here?" for the selected date (the website's spot card).
struct SpotCard: View {
    @Environment(\.lang) var lang
    let reading: SpotReading
    let at: LonLat
    var monthFrame = false
    var onClose: () -> Void

    var body: some View {
        let spec = Self.spec(reading, monthFrame: monthFrame)
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(L.hereTitle.in(lang)).font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
                Spacer()
                Button(action: onClose) { Image(systemName: "xmark").font(.system(size: 13, weight: .light)).padding(4) }
                    .buttonStyle(.plain).foregroundStyle(Ink.faint)
                    .accessibilityLabel(L.close.in(lang))
            }
            HStack(spacing: 10) {
                Swatch(kind: spec.swatch)
                Text(spec.title.in(lang)).font(Typo.serif(21)).foregroundStyle(spec.tone)
            }
            .padding(.top, 2)
            if let conf = spec.conf {
                HStack(alignment: .firstTextBaseline) {
                    Text(L.confidence.in(lang)).font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
                    Spacer()
                    Text(conf.in(lang)).font(Typo.serif(15))
                }
                .padding(.top, 2)
            }
            if case .drained(let fl) = reading {
                HStack(alignment: .firstTextBaseline) {
                    Text(fl.id).font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
                    Spacer()
                    Text("\(fl.hectares) ha").font(Typo.mono(12.5))
                }
            }
            if !spec.reasons.isEmpty {
                Hairline().padding(.vertical, 8)
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(spec.reasons, id: \.en) { Text($0.in(lang)).font(Typo.serif(14.5)).foregroundStyle(Ink.bone.opacity(0.9)) }
                }
            }
            if case .drained(let fl) = reading {
                Text("\(L.verify.in(lang)). \(L.since.in(lang)) \(lang.date(fl.firstSeen)). \(L.sampleFlag.in(lang)).")
                    .font(Typo.serif(14, italic: true)).foregroundStyle(Ink.dry).padding(.top, 8)
            }
            Text(String(format: "%.4f° N, %.4f° %@", at.lat, abs(at.lon), lang == .es ? "O" : "W"))
                .font(Typo.recordSmall).foregroundStyle(Ink.faint).padding(.top, 8)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: 320, alignment: .leading)
        .background(Ink.panel)
        .overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1))
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    struct Spec { let title: Tr; let conf: Tr?; let reasons: [Tr]; let tone: Color; let swatch: Swatch.Kind }

    static func spec(_ r: SpotReading, monthFrame: Bool) -> Spec {
        switch r {
        case .open: Spec(title: L.hereOpen, conf: L.high, reasons: monthFrame ? [] : [L.rDark, L.rNormalWet], tone: Ink.waterInk, swatch: .open)
        case .veg: Spec(title: L.hereVeg, conf: L.medium, reasons: [L.rBright, L.rNormalWet, L.rCanopy], tone: Ink.waterInk, swatch: .veg)
        case .dry: Spec(title: L.hereDry, conf: L.high, reasons: monthFrame ? [] : [L.rLand], tone: Ink.bone, swatch: .none)
        case .drained: Spec(title: L.hereDrained, conf: L.medium, reasons: [L.rDrained, L.rCanopy], tone: Ink.dry, swatch: .drained)
        case .outside: Spec(title: L.hereOutside, conf: nil, reasons: [], tone: Ink.muted, swatch: .none)
        }
    }
}
