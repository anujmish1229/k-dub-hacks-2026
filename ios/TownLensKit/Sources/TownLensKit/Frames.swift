import Foundation

// Port of web/src/lib/frames.ts: the time machine's frames, change and how-often maps, and the outlook.

public struct TimeFrame: Identifiable, Hashable, Sendable {
    public enum Source: Sendable { case month, pass }
    public let id: String
    public let source: Source
    public let date: String
    /** YYYY-MM for months, the pass date for passes */
    public let label: String
    public let ha: Int
    public let vegHa: Int?
    /** what is compared with normal: open water when the normal is OPERA open water, else open + vegetation */
    public let compareHa: Int
    public let normal: MonthNormal?
    public let png: String?
    public let sample: Bool

    public var belowNormal: Bool { normal.map { compareHa < $0.lowHa } ?? false }
    public var vsNormal: Double? { normal.flatMap { $0.medianHa > 0 ? Double(compareHa) / Double($0.medianHa) - 1 : nil } }
}

extension DataStore {
    public var monthFrames: [TimeFrame] {
        guard let h = history else { return [] }
        return h.frames.map { f in
            TimeFrame(id: "m-\(f.month)", source: .month, date: f.date, label: f.month, ha: f.openWaterHa, vegHa: nil,
                      compareHa: f.openWaterHa, normal: Int(f.month.suffix(2)).flatMap { h.normal[String($0)] }, png: f.png, sample: false)
        }
    }

    public var passFrames: [TimeFrame] {
        passes.map { p in
            let f = p.figures
            let normal = MonthNormal(lowHa: f.normalLowHa, medianHa: f.normalHa, highHa: f.normalHighHa, dates: 0)
            return TimeFrame(id: "p-\(p.id)", source: .pass, date: p.date, label: p.date, ha: f.openWaterHa, vegHa: f.vegWaterHa,
                             compareHa: f.compareHa, normal: normal, png: f.overlay, sample: f.isSample)
        }
    }
}

public struct ChangeMap: Sendable {
    public enum Cell: UInt8, Sendable { case none, gained, lost, same }
    public let w: Int
    public let h: Int
    public let cells: [Cell]
    public let gainedHa: Int
    public let lostHa: Int
}

/// Change between two maps: new water, water lost, unchanged water.
public func change(before a0: WaterMap, after b: WaterMap) -> ChangeMap {
    let a = a0.resampled(w: b.w, h: b.h)
    var cells = [ChangeMap.Cell](repeating: .none, count: b.w * b.h)
    var gained = 0, lost = 0
    for i in 0..<(b.w * b.h) {
        let wa = a.cls[i].isWet, wb = b.cls[i].isWet
        if wb && !wa { gained += 1; cells[i] = .gained }
        else if wa && !wb { lost += 1; cells[i] = .lost }
        else if wa && wb { cells[i] = .same }
    }
    return ChangeMap(w: b.w, h: b.h, cells: cells,
                     gainedHa: jsRound(Double(gained) * PipelineGrid.cellHa), lostHa: jsRound(Double(lost) * PipelineGrid.cellHa))
}

/// How often each cell held water across the maps, 0…1.
public func howOften(_ maps: [WaterMap]) -> (w: Int, h: Int, share: [Float]) {
    guard let first = maps.first else { return (0, 0, []) }
    var count = [UInt16](repeating: 0, count: first.w * first.h)
    for m0 in maps {
        let m = m0.resampled(w: first.w, h: first.h)
        for i in 0..<count.count where m.cls[i].isWet { count[i] += 1 }
    }
    let n = Float(maps.count)
    return (first.w, first.h, count.map { Float($0) / n })
}

// MARK: - Outlook

public struct OutlookMonth: Hashable, Sendable {
    public let month: String
    public let label: Int
    public let expectedHa: Int
    public let lowHa: Int
    public let highHa: Int
    public let normalHa: Int
}

public struct Outlook: Sendable {
    public let basisMonth: String
    public let basisOpenWaterHa: Int
    public let basisNormalHa: Int
    public let anomaly: Double
    public let months: [OutlookMonth]
    /** the usual change from the basis month to the last outlook month, from the normal alone */
    public let seasonalChange: Double
}

/// How much of today's difference from normal is carried into each of the next three months.
public let outlookCarry = [0.7, 0.45, 0.25]

/// Outlook, not a weather forecast: the usual open water for each of the next three months (OPERA normal),
/// shifted by today's difference from normal with a weight that fades month by month.
public func outlook(_ h: History) -> Outlook? {
    guard let last = h.frames.last, let m0 = Int(last.month.suffix(2)), let n0 = h.normal[String(m0)], n0.medianHa > 0 else { return nil }
    guard var y = Int(last.month.prefix(4)), (1...12).contains(m0) else { return nil }
    let anomaly = Double(last.openWaterHa) / Double(n0.medianHa) - 1
    var m = m0
    var months: [OutlookMonth] = []
    for k in 0..<3 {
        m += 1
        if m > 12 { m = 1; y += 1 }
        guard let n = h.normal[String(m)] else { continue }
        let f = 1 + outlookCarry[k] * anomaly
        months.append(OutlookMonth(month: String(format: "%d-%02d", y, m), label: m,
                                   expectedHa: max(0, jsRound(Double(n.medianHa) * f)),
                                   lowHa: max(0, jsRound(Double(n.lowHa) * f)),
                                   highHa: max(0, jsRound(Double(n.highHa) * f)),
                                   normalHa: n.medianHa))
    }
    let end = months.last
    return Outlook(basisMonth: last.month, basisOpenWaterHa: last.openWaterHa, basisNormalHa: n0.medianHa, anomaly: anomaly,
                   months: months, seasonalChange: end.map { Double($0.normalHa) / Double(n0.medianHa) - 1 } ?? 0)
}
