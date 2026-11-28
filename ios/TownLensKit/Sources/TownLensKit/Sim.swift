import Foundation

// Port of web/src/lib/sim.ts (where does water from here go?) plus the boat route.
// Both are deliberately simple and say so in the UI: they show where water tends to go and where a boat can pass,
// not a hydrological model, and never depth.

/// Min-heap of (cost, index).
struct Heap {
    var k: [Double] = []
    var v: [Int32] = []
    var isEmpty: Bool { k.isEmpty }

    mutating func push(_ key: Double, _ val: Int) {
        k.append(key); v.append(Int32(val))
        var i = k.count - 1
        while i > 0 {
            let p = (i - 1) >> 1
            if k[p] <= key { break }
            k[i] = k[p]; v[i] = v[p]; i = p
        }
        k[i] = key; v[i] = Int32(val)
    }

    mutating func pop() -> Int {
        let top = Int(v[0])
        let key = k.removeLast(), val = v.removeLast()
        if k.isEmpty { return top }
        var i = 0
        let n = k.count
        while true {
            var c = 2 * i + 1
            if c >= n { break }
            if c + 1 < n && k[c + 1] < k[c] { c += 1 }
            if k[c] >= key { break }
            k[i] = k[c]; v[i] = v[c]; i = c
        }
        k[i] = key; v[i] = val
        return top
    }
}

private let N8: [(Int, Int, Double)] = [(-1, -1, 2.0.squareRoot()), (0, -1, 1), (1, -1, 2.0.squareRoot()), (-1, 0, 1), (1, 0, 1),
                                        (-1, 1, 2.0.squareRoot()), (0, 1, 1), (1, 1, 2.0.squareRoot())]

/** Water that is there most years (JRC occurrence ≥ 50%): the lagoon, the Río Frío and the permanent channels. */
public let mostlyWet: UInt8 = 50

public struct FlowEvent: Hashable, Sendable {
    public enum Kind: String, Sendable { case start, floodplain, rise, water, edge }
    public let km: Double
    public let m: Double
    public let kind: Kind
}

public struct ProfilePoint: Hashable, Sendable {
    public let km: Double
    public let m: Double
    public let occ: UInt8
}

public struct FlowResult: Sendable {
    public enum Reached: Sendable { case water, edge, already }
    public let path: [LonLat]
    public let profile: [ProfilePoint]
    public let km: Double
    public let startM: Double
    public let endM: Double
    public let dropM: Double
    /** total uphill the route crosses: DEM noise, or a real barrier such as a road embankment */
    public let climbM: Double
    public let reached: Reached
    public let events: [FlowEvent]
}

/// The route water from `start` most likely takes to water that is there most years.
/// Least-effort search: each step costs its length, and every metre of climb costs as much as ~1 km of walking
/// downhill, so the route follows the slope and only crosses rises it cannot go around.
public func flowPath(_ g: Grids, from start: LonLat) -> FlowResult? {
    guard let s = g.index(start) else { return nil }
    let km = g.cellKm
    let climbCost = 45.0
    let n = g.w * g.h
    var cost = [Double](repeating: .infinity, count: n)
    var from = [Int32](repeating: -1, count: n)
    var heap = Heap()
    cost[s] = 0
    heap.push(0, s)
    var end = -1
    var reached = FlowResult.Reached.water
    if g.occ[s] >= mostlyWet { end = s; reached = .already }
    while end < 0 && !heap.isEmpty {
        let i = heap.pop()
        let ci = cost[i]
        if g.occ[i] >= mostlyWet { end = i; break }
        let c = i % g.w, r = i / g.w
        if c == 0 || r == 0 || c == g.w - 1 || r == g.h - 1 { end = i; reached = .edge; break }
        let e = Double(g.elev[i])
        for (dc, dr, d) in N8 {
            let j = i + dr * g.w + dc
            let nc = ci + d + climbCost * max(0, Double(g.elev[j]) - e)
            if nc < cost[j] { cost[j] = nc; from[j] = Int32(i); heap.push(nc, j) }
        }
    }
    guard end >= 0 else { return nil }

    var cells: [Int] = []
    var i = end
    while i >= 0 { cells.append(i); i = Int(from[i]) }
    cells.reverse()

    var profile: [ProfilePoint] = []
    var events: [FlowEvent] = []
    var dist = 0.0, climb = 0.0
    var floodplain = false
    for (k, i) in cells.enumerated() {
        if k > 0 {
            let p = cells[k - 1]
            let diag = abs(i % g.w - p % g.w) + abs(i / g.w - p / g.w) == 2
            dist += (diag ? 2.0.squareRoot() : 1) * km
            let rise = Double(g.elev[i] - g.elev[p])
            if rise > 0 { climb += rise }
        }
        profile.append(ProfilePoint(km: dist, m: Double(g.elev[i]), occ: g.occ[i]))
        if k == 0 { events.append(FlowEvent(km: 0, m: Double(g.elev[i]), kind: .start)) }
        if !floodplain && k > 0 && g.occ[i] > 0 && g.occ[i] < mostlyWet {
            floodplain = true
            events.append(FlowEvent(km: dist, m: Double(g.elev[i]), kind: .floodplain))
        }
    }
    // the biggest single rise along the way, if it is more than DEM noise
    var worst = 0.0, worstAt = 0
    if profile.count > 1 {
        for k in 1..<profile.count {
            var lo = profile[k - 1].m
            for j in stride(from: k - 1, through: max(0, k - 20), by: -1) { lo = min(lo, profile[j].m) }
            let up = profile[k].m - lo
            if up > worst { worst = up; worstAt = k }
        }
    }
    if worst >= 0.8 { events.append(FlowEvent(km: profile[worstAt].km, m: profile[worstAt].m, kind: .rise)) }
    let last = profile[profile.count - 1]
    if reached != .already { events.append(FlowEvent(km: last.km, m: last.m, kind: reached == .edge ? .edge : .water)) }
    events.sort { $0.km < $1.km }

    let path = cells.enumerated().filter { $0.offset % 2 == 0 || $0.offset == cells.count - 1 }.map { g.lonLat($0.element) }
    return FlowResult(path: path, profile: profile, km: dist, startM: profile[0].m, endM: last.m, dropM: profile[0].m - last.m,
                      climbM: (climb * 10).rounded() / 10, reached: reached, events: events)
}

// MARK: - Boat route

public struct BoatSegment: Hashable, Sendable {
    public enum Kind: String, Sendable {
        /** open water on the latest pass */
        case passable
        /** water under vegetation, or the radar couldn't tell */
        case uncertain
        /** no water on the latest pass */
        case dry
    }
    public let kind: Kind
    public let points: [LonLat]
}

public struct BoatRoute: Sendable {
    public let segments: [BoatSegment]
    public let km: Double
    public let passableKm: Double
    public let uncertainKm: Double
    public let dryKm: Double
}

/// A boat route through water on one pass, from `a` to `b`, on the pipeline grid.
/// Open water costs 1 per cell, water under vegetation 4, and dry ground 80 (so the route only crosses dry ground
/// it cannot go around, and says so). Radar can't measure depth, so the result is passable / uncertain / dry, never "deep".
/// `channels` marks known channels (OSM rivers, see channelMask): a channel the radar reads as dry is usually
/// narrower than a radar cell, so it counts as uncertain (cost 6), not dry.
public func boatRoute(map: WaterMap, channels: [Bool]? = nil, from a: LonLat, to b: LonLat) -> BoatRoute? {
    guard let (ac, ar) = PipelineGrid.cell(a, w: map.w, h: map.h), let (bc, br) = PipelineGrid.cell(b, w: map.w, h: map.h) else { return nil }
    let w = map.w, h = map.h
    let s = ar * w + ac, t = br * w + bc
    let n = w * h
    var cost = [Double](repeating: .infinity, count: n)
    var from = [Int32](repeating: -1, count: n)
    var heap = Heap()
    cost[s] = 0
    heap.push(0, s)
    let tc = Double(bc), tr = Double(br)
    while !heap.isEmpty {
        let i = heap.pop()
        if i == t { break }
        let c = i % w, r = i / w
        // A* with a straight-line lower bound (cheapest cell costs 1)
        let ci = cost[i]
        for (dc, dr, d) in N8 {
            let nc = c + dc, nr = r + dr
            guard nc >= 0, nr >= 0, nc < w, nr < h else { continue }
            let j = nr * w + nc
            let step: Double = switch map.cls[j] {
            case .open: 1
            case .veg: 4
            case .none: (channels?[j] ?? false) ? 6 : 80
            }
            let g = ci + d * step
            if g < cost[j] {
                cost[j] = g
                from[j] = Int32(i)
                let hx = Double(nc) - tc, hy = Double(nr) - tr
                heap.push(g + (hx * hx + hy * hy).squareRoot(), j)
            }
        }
    }
    guard cost[t].isFinite else { return nil }
    var cells: [Int] = []
    var i = t
    while i >= 0 { cells.append(i); i = Int(from[i]) }
    cells.reverse()

    func kind(_ i: Int) -> BoatSegment.Kind {
        switch map.cls[i] {
        case .open: .passable
        case .veg: .uncertain
        case .none: (channels?[i] ?? false) ? .uncertain : .dry
        }
    }
    // smooth single-cell flickers so the colours read as stretches, not noise
    var kinds = cells.map(kind)
    if kinds.count > 4 {
        for k in 2..<(kinds.count - 2) where kinds[k - 1] == kinds[k + 1] && kinds[k] != kinds[k - 1] { kinds[k] = kinds[k - 1] }
    }
    let km = PipelineGrid.cellDeg * (Geo.kmPerDegLon * Geo.kmPerDegLat).squareRoot()
    var segs: [BoatSegment] = []
    var dists: [BoatSegment.Kind: Double] = [:]
    var cur: [LonLat] = []
    var curKind = kinds[0]
    for (k, cell) in cells.enumerated() {
        let p = PipelineGrid.lonLat(c: cell % w, r: cell / w)
        if k > 0 {
            let prev = cells[k - 1]
            let diag = abs(cell % w - prev % w) + abs(cell / w - prev / w) == 2
            dists[kinds[k], default: 0] += (diag ? 2.0.squareRoot() : 1) * km
        }
        if kinds[k] != curKind {
            cur.append(p)
            segs.append(BoatSegment(kind: curKind, points: cur))
            cur = [p]
            curKind = kinds[k]
        } else if k % 3 == 0 || k == cells.count - 1 {
            cur.append(p)
        }
    }
    if cur.count > 1 { segs.append(BoatSegment(kind: curKind, points: cur)) }
    let p = dists[.passable] ?? 0, u = dists[.uncertain] ?? 0, d = dists[.dry] ?? 0
    return BoatRoute(segments: segs, km: p + u + d, passableKm: p, uncertainKm: u, dryKm: d)
}

/// River lines drawn onto the pipeline grid (with one cell either side), for the boat route.
public func channelMask(_ lines: [[LonLat]], w: Int = PipelineGrid.width, h: Int = PipelineGrid.height) -> [Bool] {
    var m = [Bool](repeating: false, count: w * h)
    func mark(_ c: Int, _ r: Int) {
        for dr in -1...1 { for dc in -1...1 {
            let cc = c + dc, rr = r + dr
            if cc >= 0, rr >= 0, cc < w, rr < h { m[rr * w + cc] = true }
        } }
    }
    for line in lines where line.count > 1 {
        for k in 1..<line.count {
            let a = line[k - 1], b = line[k]
            let steps = max(1, Int(max(abs(b.lon - a.lon), abs(b.lat - a.lat)) / (PipelineGrid.cellDeg / 2)))
            for s in 0...steps {
                let t = Double(s) / Double(steps)
                let p = LonLat(a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t)
                if let (c, r) = PipelineGrid.cell(p, w: w, h: h) { mark(c, r) }
            }
        }
    }
    return m
}
