import CoreLocation
import SwiftData
import SwiftUI
import TownLensKit

enum MapTool: Hashable { case time, flow, boat }
enum MapLayer: Hashable { case today, normal, change }

struct MapScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Query(sort: \FieldCheckRecord.date, order: .reverse) var checks: [FieldCheckRecord]
    @State private var tm: TimeMachine?
    @State private var layer: MapLayer = .today
    @State private var tool: MapTool?
    @State private var spot: LonLat?
    @State private var flowStart: LonLat?
    @State private var flow: FlowResult?
    @State private var boatFrom: LonLat = Geo.riverEntry
    @State private var boat: BoatRoute?
    @State private var busy = false
    /** the running flow or boat computation; a new press cancels it so an older result can't land on top of a newer one */
    @State private var job: Task<Void, Never>?
    @State private var openCheck: FieldCheckRecord?
    @State private var images: [String: CGImage] = [:]

    var body: some View {
        let pass = model.pass
        VStack(spacing: 0) {
            HeaderBand(title: L.tabMap.in(lang), subtitle: L.photoOf(lang, ["date": lang.longDate(pass.date, weekday: false)])) {
                Menu {
                    Button { openAfterMenu(.time) } label: { Label(L.timeMachine.in(lang), systemImage: "clock.arrow.circlepath") }
                    Button { openAfterMenu(.flow) } label: { Label(L.whereWaterGoes.in(lang), systemImage: "arrow.down.forward") }
                    Button { openAfterMenu(.boat) } label: { Label(L.boatRoute.in(lang), systemImage: "ferry") }
                } label: {
                    Label(L.more.in(lang), systemImage: "ellipsis")
                        .font(.headline)
                        .foregroundStyle(Pal.ink)
                        .padding(.horizontal, 16)
                        .frame(height: 44)
                        .overlay(Capsule().stroke(Pal.ink, lineWidth: 2))
                }
                .accessibilityIdentifier("mapMore")
            }
            ZStack(alignment: .top) {
                WetlandMap(image: mapImage, showFlags: true, focusFlag: model.mapFocusFlag, pins: pins, routes: routes,
                           onLongPress: longPress, onTapPin: tapPin)
                if tool == nil {
                    Picker("", selection: $layer) {
                        Text(L.showToday.in(lang)).tag(MapLayer.today)
                        Text(L.showNormalMap.in(lang)).tag(MapLayer.normal)
                        Text(L.showCompare.in(lang)).tag(MapLayer.change)
                    }
                    .pickerStyle(.segmented)
                    .padding(4)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .padding(.horizontal, 16)
                    .padding(.top, 12)
                }
            }
            .overlay(alignment: tool == nil ? .topTrailing : .top) {
                Text(Basemap.attribution).font(.system(size: 9)).foregroundStyle(.white.opacity(0.9))
                    .padding(.horizontal, 6).padding(.vertical, 2)
                    .background(.black.opacity(0.35), in: Capsule())
                    .padding(.top, tool == nil ? 62 : 6).padding(.horizontal, 16)
            }
            .overlay(alignment: .bottom) {
                VStack(spacing: 8) {
                    if let spot, tool == nil {
                        SpotCard(reading: spotReading(map: currentMap, at: spot, passDate: pass.date), at: spot) { self.spot = nil }
                            .accessibilityElement(children: .contain)
                            .accessibilityIdentifier("spotCard")
                            .transition(.move(edge: .bottom).combined(with: .opacity))
                    } else if tool == nil {
                        layerCard
                    }
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 6)
                .animation(.settle, value: spot)
            }
            .clipped()
        }
        .background(Pal.sand)
        .sheet(item: $openCheck) { c in CheckDetail(check: c).presentationDetents([.medium, .large]) }
        .sheet(isPresented: Binding(get: { tool != nil }, set: { if !$0 { closeTool() } })) {
            toolSheet
                .presentationDetents(tool == .time ? [.height(500), .large] : [.height(360), .medium, .large])
                // the map behind stays usable: tools are driven by pressing on it
                .presentationBackgroundInteraction(.enabled)
                .presentationBackground(Pal.paper)
                .modifier(TownLensBase())
                .environment(\.lang, lang)
        }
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
            if let r = model.mapRequest { openAfterMenu(r); model.mapRequest = nil }
            buildLayers()
        }
        .onChange(of: model.mapRequest) { if let r = model.mapRequest { openAfterMenu(r); model.mapRequest = nil } }
        .onChange(of: model.passIndex) { buildLayers(); if tool == .boat { computeBoat() } }
        .onChange(of: tm?.index) { if let tm, tool == .time, tm.source == .pass { model.passIndex = tm.index } }
        .onDisappear { tm?.playing = false; model.mapFocusFlag = nil }
    }

    // MARK: layers

    var mapImage: CGImage? {
        if tool == .time { return tm?.image }
        return images["\(layer)-\(model.pass.id)"]
    }

    var currentMap: WaterMap? {
        layer == .normal ? model.store.normalMap(forMonth: month) : model.store.waterMap(for: model.pass)
    }

    var month: Int { Int(model.pass.date.dropFirst(5).prefix(2)) ?? 11 }

    func buildLayers() {
        let store = model.store, pass = model.pass, m = month
        let prev = store.previousSameTrack(pass)
        Task.detached(priority: .userInitiated) {
            var out: [String: CGImage] = [:]
            if let t = store.waterMap(for: pass), let img = WaterImages.water(t) { out["\(MapLayer.today)-\(pass.id)"] = img }
            if let n = store.normalMap(forMonth: m), let img = WaterImages.water(n) { out["\(MapLayer.normal)-\(pass.id)"] = img }
            if let prev, let a = store.waterMap(for: prev), let b = store.waterMap(for: pass), let img = WaterImages.change(change(before: a, after: b)) {
                out["\(MapLayer.change)-\(pass.id)"] = img
            }
            let result = out
            await MainActor.run { images.merge(result) { $1 } }
        }
    }

    var layerCard: some View {
        let pass = model.pass
        let text: String = switch layer {
        case .today: L.mapToday(lang, ["date": lang.longDate(pass.date, weekday: false)])
        case .normal: L.mapNormal(lang, ["month": lang.monthWord(pass.date)])
        case .change: L.mapCompare(lang, ["date": lang.longDate(model.store.previousSameTrack(pass)?.date ?? pass.date, weekday: false)])
        }
        return VStack(alignment: .leading, spacing: 8) {
            Text(text).font(.headline)
            HStack(spacing: 14) {
                switch layer {
                case .today:
                    HStack(spacing: 6) { Swatch(kind: .open); Text(L.openWater.in(lang)) }
                    HStack(spacing: 6) { Swatch(kind: .veg); Text(L.vegWater.in(lang)) }
                case .normal:
                    HStack(spacing: 6) { Swatch(kind: .open); Text(L.legendNormal(lang, ["month": lang.monthWord(pass.date)])) }
                case .change:
                    HStack(spacing: 6) { Swatch(kind: .open); Text(L.changeGained.in(lang)) }
                    HStack(spacing: 6) { Swatch(kind: .dry); Text(L.changeLost.in(lang)) }
                }
            }
            .font(.subheadline).foregroundStyle(Pal.ink2)
            Text(L.mapPressHint.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
    }

    // MARK: tools

    @ViewBuilder var toolSheet: some View {
        switch tool {
        case .time: if let tm { TimeMachinePanel(tm: tm) { closeTool() } }
        case .flow: FlowPanel(result: flow, busy: busy) { closeTool() }
        case .boat: BoatPanel(route: boat, from: boatFrom, busy: busy, pass: model.pass) { closeTool() }
        case nil: EmptyView()
        }
    }

    func open(_ t: MapTool) {
        spot = nil
        tool = t
        if t == .boat && boat == nil { computeBoat() }
        if t == .time, let tm, tm.source == .pass { tm.index = model.passIndex }
    }

    /// A sheet presented while a menu (or the tab switch) is still animating away is dropped by the system,
    /// so tools open once that has finished.
    func openAfterMenu(_ t: MapTool) {
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(450))
            open(t)
        }
    }

    func closeTool() {
        tm?.playing = false
        job?.cancel(); job = nil; busy = false
        tool = nil
    }

    var pins: [MapPin] {
        var p: [MapPin] = [
            MapPin(id: "village", at: Geo.village, kind: .place("Caño Negro")),
            MapPin(id: "lagoon", at: LonLat(-84.7905, 10.8705), kind: .label(L.lagoon.in(lang))),
            MapPin(id: "frio", at: LonLat(-84.7605, 10.9265), kind: .label("Río Frío")),
        ]
        p += checks.map { MapPin(id: $0.id.uuidString, at: $0.lonLat, kind: .check(agrees: $0.agree == .agrees ? true : $0.agree == .disagrees ? false : nil)) }
        if tool == nil, let spot { p.append(MapPin(id: "spot", at: spot, kind: .spot)) }
        if tool == .flow, let flowStart { p.append(MapPin(id: "spot", at: flowStart, kind: .spot)) }
        if tool == .boat { p.append(MapPin(id: "spot", at: boatFrom, kind: .spot)) }
        return p
    }

    var routes: [RouteLine] {
        switch tool {
        case .flow: flow.map { [RouteLine(style: .flow, points: $0.path)] } ?? []
        case .boat: boat?.segments.map { s in
            RouteLine(style: s.kind == .passable ? .passable : s.kind == .uncertain ? .uncertain : .dry, points: s.points)
        } ?? []
        default: []
        }
    }

    func longPress(_ p: LonLat) {
        switch tool {
        case nil, .time:
            if tool == .time { closeTool() }
            withAnimation(.settle) { spot = p }
        case .flow:
            flowStart = p
            guard let g = model.store.grids() else { return }
            busy = true
            job?.cancel()
            job = Task {
                let r = await Task.detached(priority: .userInitiated) { flowPath(g, from: p) }.value
                guard !Task.isCancelled, flowStart == p else { return }
                flow = r; busy = false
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
        let passID = model.pass.id
        busy = true
        job?.cancel()
        job = Task {
            let r = await Task.detached(priority: .userInitiated) { boatRoute(map: m, channels: occ, from: from, to: Geo.lagoonCenter) }.value
            guard !Task.isCancelled, boatFrom == from, model.pass.id == passID else { return }
            boat = r; busy = false
        }
    }

    /// Screenshot hooks: -mapSource month, -mapShow change|often, -mapSpot lon,lat, -mapTool time|flow|boat, -mapLayer normal|change
    func applyDebugArgs(_ t: TimeMachine) {
        let a = LaunchArgs.all
        func arg(_ k: String) -> String? { a.firstIndex(of: k).flatMap { $0 + 1 < a.count ? a[$0 + 1] : nil } }
        if arg("-mapSource") == "month" { t.source = .month }
        if let i = arg("-mapIndex").flatMap(Int.init) { t.index = i }
        if arg("-mapShow") == "change" { t.show = .change }
        if arg("-mapShow") == "often" { t.show = .often }
        if let o = arg("-mapOutlook").flatMap(Int.init) { t.outlookIndex = o }
        if arg("-mapLayer") == "normal" { layer = .normal }
        if arg("-mapLayer") == "change" { layer = .change }
        switch arg("-mapTool") {
        case "time": DispatchQueue.main.async { open(.time) }
        case "flow": DispatchQueue.main.async { open(.flow) }
        case "boat": DispatchQueue.main.async { open(.boat) }
        default: break
        }
        let pt = arg("-mapSpot").map { $0.split(separator: ",").compactMap { Double($0) } }
        if let pt, pt.count == 2 {
            let p = LonLat(pt[0], pt[1])
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { longPress(p) }
        }
    }

    func tapPin(_ p: MapPin) {
        if case .check = p.kind, let c = checks.first(where: { $0.id.uuidString == p.id }) { openCheck = c }
    }
}

/// "¿Hay agua aquí?" for the photo on show: the answer as the heading, the technical reasons behind "Ver detalles".
struct SpotCard: View {
    @Environment(\.lang) var lang
    let reading: SpotReading
    let at: LonLat
    var monthFrame = false
    var onClose: () -> Void

    var body: some View {
        let spec = Self.spec(reading, monthFrame: monthFrame)
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .center, spacing: 10) {
                Swatch(kind: spec.swatch, size: 18)
                Text(spec.title.in(lang)).font(Typo.panel(23)).foregroundStyle(spec.tone)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 4)
                Button(action: onClose) {
                    Image(systemName: "xmark").font(.subheadline.weight(.bold)).foregroundStyle(Pal.ink2)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(L.close.in(lang))
                .padding(.trailing, -10)
            }
            .padding(.vertical, -6)
            if case .drained(let fl) = reading {
                Text("\(L.verify.in(lang)). \(L.since.in(lang)) \(lang.date(fl.firstSeen)).\(Flag.areExamples ? " " + L.sampleFlag.in(lang) + "." : "")")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Pal.dry)
            }
            if spec.conf != nil || !spec.reasons.isEmpty {
                DetailsDisclosure {
                    if let conf = spec.conf { Text("\(L.confidence.in(lang)): \(conf.in(lang))") }
                    ForEach(spec.reasons, id: \.en) { Text($0.in(lang)) }
                    Text(String(format: "%.4f° N, %.4f° %@", at.lat, abs(at.lon), lang == .es ? "O" : "W"))
                        .font(.caption.monospacedDigit()).foregroundStyle(Pal.ink3)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
    }

    struct Spec { let title: Tr; let conf: Tr?; let reasons: [Tr]; let tone: Color; let swatch: Swatch.Kind }

    static func spec(_ r: SpotReading, monthFrame: Bool) -> Spec {
        switch r {
        case .open: Spec(title: L.hereOpen, conf: L.high, reasons: monthFrame ? [] : [L.rDark], tone: Pal.waterInk, swatch: .open)
        case .veg: Spec(title: L.hereVeg, conf: L.medium, reasons: [L.rBright, L.rCanopy], tone: Pal.waterInk, swatch: .veg)
        case .dry: Spec(title: L.hereDry, conf: L.high, reasons: monthFrame ? [] : [L.rLand], tone: Pal.ink, swatch: .none)
        case .drained: Spec(title: L.hereDrained, conf: L.medium, reasons: [L.rDrained], tone: Pal.dry, swatch: .drained)
        case .outside: Spec(title: L.hereOutside, conf: nil, reasons: [], tone: Pal.ink2, swatch: .none)
        }
    }
}
