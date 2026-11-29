import SwiftUI
import TownLensKit

/// The panel's illustration: the lagoon and its surroundings, normal water for the month in pale cells,
/// the satellite's water in solid cells on top. Water is always drawn in whole cells, the satellite's own grain.
/// When the pass changes, today's water fills in from the lagoon outward.
struct LagoonPicture: View {
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    @Environment(\.lang) var lang
    let today: WaterMap?
    let normal: WaterMap?
    let key: String
    /** the village label; off for small previews */
    var label = true
    /** drawn over the residents' sky hero: cyan water on the usual extent in translucent white, white linework */
    var onDark = false

    // the window on the pipeline grid: the lagoon, the village and the channels around them
    static let c0 = 175, c1 = 545, r0 = 255, r1 = 625
    static let step = 2
    static let cyan = Color(hex: 0x8FE4F6)

    @State private var start = Date.distantPast
    @State private var cells: Cells?

    var aspect: CGFloat { CGFloat(Self.c1 - Self.c0) / CGFloat(Self.r1 - Self.r0) }

    var body: some View {
        TimelineView(.animation(paused: progress(at: .now) >= 1)) { tl in
            Canvas { ctx, size in
                draw(&ctx, size, progress(at: tl.date))
            }
        }
        .aspectRatio(aspect, contentMode: .fit)
        .background(onDark ? Color.clear : Pal.land)
        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
        .overlay(alignment: .topLeading) { if label { placeLabel.dynamicTypeSize(...DynamicTypeSize.xLarge) } }
        .task(id: key) {
            let t = today, n = normal
            let c = await Task.detached(priority: .userInitiated) { Cells(today: t, normal: n) }.value
            cells = c
            start = reduceMotion ? .distantPast : .now
        }
        .accessibilityElement()
        .accessibilityLabel(lang == .es ? "Mapa de la laguna: el agua de hoy sobre el agua normal del mes" : "Map of the lagoon: today's water over the month's normal water")
    }

    func progress(at d: Date) -> Double {
        let t = min(1, max(0, d.timeIntervalSince(start) / 1.1))
        return 1 - pow(1 - t, 3)
    }

    var placeLabel: some View {
        GeometryReader { g in
            let p = point(Geo.village, g.size)
            // the village dot sits on the village; its name reads to the west, clear of the refuge line
            if onDark {
                Circle().fill(.white).frame(width: 7, height: 7).position(p)
                Text("Caño Negro").font(.caption.weight(.bold)).foregroundStyle(.white)
                    .fixedSize()
                    .position(x: p.x - 46, y: p.y - 11)
            } else {
                RoundedRectangle(cornerRadius: 1.5).fill(Pal.ink).frame(width: 8, height: 8)
                    .overlay(RoundedRectangle(cornerRadius: 1.5).stroke(.white, lineWidth: 1.5))
                    .position(p)
                Text("Caño Negro").font(.caption.weight(.bold)).foregroundStyle(Pal.ink)
                    .padding(.horizontal, 4).background(Pal.paper.opacity(0.9), in: RoundedRectangle(cornerRadius: 3))
                    .fixedSize()
                    .position(x: p.x - 50, y: p.y - 13)
            }
        }
        .accessibilityHidden(true)
    }

    func point(_ ll: LonLat, _ size: CGSize) -> CGPoint { Self.point(ll, size) }

    static func point(_ ll: LonLat, _ size: CGSize) -> CGPoint {
        let c = (ll.lon - PipelineGrid.west) / PipelineGrid.cellDeg - Double(Self.c0)
        let r = (PipelineGrid.north - ll.lat) / PipelineGrid.cellDeg - Double(Self.r0)
        return CGPoint(x: c / Double(Self.c1 - Self.c0) * size.width, y: r / Double(Self.r1 - Self.r0) * size.height)
    }

    func draw(_ ctx: inout GraphicsContext, _ size: CGSize, _ prog: Double) {
        let kx = size.width / CGFloat(Self.c1 - Self.c0), ky = size.height / CGFloat(Self.r1 - Self.r0)
        // rivers and the refuge boundary first, as the panel's linework
        var rivers = Path()
        for line in GeoData.rivers where line.count > 1 {
            rivers.move(to: point(line[0], size))
            for p in line.dropFirst() { rivers.addLine(to: point(p, size)) }
        }
        ctx.stroke(rivers, with: .color(onDark ? .white.opacity(0.28) : Pal.riverLine), lineWidth: 1.6)
        var refuge = Path()
        if let f = GeoData.refuge.first {
            refuge.move(to: point(f, size))
            for p in GeoData.refuge.dropFirst() { refuge.addLine(to: point(p, size)) }
        }
        ctx.stroke(refuge, with: .color(onDark ? .white.opacity(0.3) : Pal.cedar.opacity(0.7)), style: StrokeStyle(lineWidth: 1.2, dash: [4, 3]))

        guard let cells else { return }
        let s = CGFloat(Self.step)
        let gap: CGFloat = kx * s > 3 ? 0.6 : 0
        func rect(_ c: Cell) -> CGRect {
            CGRect(x: CGFloat(c.c) * kx, y: CGFloat(c.r) * ky, width: s * kx - gap, height: s * ky - gap)
        }
        var normal = Path()
        for c in cells.normal { normal.addRect(rect(c)) }
        ctx.fill(normal, with: .color(onDark ? .white.opacity(0.22) : Pal.waterPale))
        let reach = Float(prog) * cells.maxDist
        var open = Path(), veg = Path()
        for c in cells.today where c.d <= reach {
            if c.veg {
                let r = rect(c)
                veg.addRect(CGRect(x: r.minX + r.width * 0.2, y: r.minY + r.height * 0.2, width: r.width * 0.6, height: r.height * 0.6))
            } else {
                open.addRect(rect(c))
            }
        }
        ctx.fill(open, with: .color(onDark ? Self.cyan : Pal.water))
        ctx.fill(veg, with: .color(onDark ? Self.cyan : Pal.water))
    }

    struct Cell { let c: Int16; let r: Int16; let d: Float; let veg: Bool }

    struct Cells: Sendable {
        var today: [Cell] = []
        var normal: [Cell] = []
        var maxDist: Float = 1

        init(today: WaterMap?, normal: WaterMap?) {
            let step = LagoonPicture.step
            // Geo.lagoonCenter is a fixed point inside the grid; the fallback is the crop's centre
            let center = PipelineGrid.cell(Geo.lagoonCenter) ?? (c: (LagoonPicture.c0 + LagoonPicture.c1) / 2, r: (LagoonPicture.r0 + LagoonPicture.r1) / 2)
            func scan(_ m: WaterMap?, _ into: inout [Cell]) {
                // the crop is in pipeline-grid cells; a map of another size would index out of range
                guard let m, m.w >= LagoonPicture.c1, m.h >= LagoonPicture.r1, m.cls.count == m.w * m.h else { return }
                for r in stride(from: LagoonPicture.r0, to: LagoonPicture.r1, by: step) {
                    for c in stride(from: LagoonPicture.c0, to: LagoonPicture.c1, by: step) {
                        var wet = 0, veg = 0
                        for dy in 0..<step { for dx in 0..<step {
                            switch m.cls[(r + dy) * m.w + c + dx] {
                            case .open: wet += 1
                            case .veg: wet += 1; veg += 1
                            case .none: break
                            }
                        } }
                        guard wet * 2 >= step * step else { continue }
                        let dx = Float(c - center.c), dy = Float(r - center.r)
                        into.append(Cell(c: Int16(c - LagoonPicture.c0), r: Int16(r - LagoonPicture.r0), d: (dx * dx + dy * dy).squareRoot(), veg: veg * 2 > wet))
                    }
                }
            }
            scan(today, &self.today)
            scan(normal, &self.normal)
            // single-cell specks far from the water are noise at this scale
            func clean(_ cells: [Cell]) -> [Cell] {
                var set = Set<Int>()
                for c in cells { set.insert(Int(c.r) * 10_000 + Int(c.c)) }
                return cells.filter { c in
                    var n = 0
                    for dr in [-step, 0, step] { for dc in [-step, 0, step] where !(dr == 0 && dc == 0) {
                        if set.contains((Int(c.r) + dr) * 10_000 + Int(c.c) + dc) { n += 1 }
                    } }
                    return n >= 2
                }
            }
            self.today = clean(self.today)
            self.normal = clean(self.normal)
            maxDist = max(1, self.today.map(\.d).max() ?? 1)
        }
    }
}

/// The two-item legend under the picture.
struct PictureLegend: View {
    @Environment(\.lang) var lang
    let month: String
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 16) { items }
            VStack(alignment: .leading, spacing: 6) { items }
        }
        .font(.subheadline)
        .foregroundStyle(Pal.ink2)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1) // the sentence below is what must stay readable
    }

    @ViewBuilder var items: some View {
        HStack(spacing: 6) { Swatch(kind: .open); Text(L.legendToday.in(lang)) }
        HStack(spacing: 6) { Swatch(kind: .normal); Text(L.legendNormal(lang, ["month": month])) }
    }
}
