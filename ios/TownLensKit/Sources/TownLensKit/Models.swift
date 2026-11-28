import Foundation

// The same JSON the website reads (web/src/data/passes.json, web/public/data/history.json).

public struct Pass: Codable, Identifiable, Hashable, Sendable {
    public struct Normal: Codable, Hashable, Sendable {
        public let lowHa: Int
        public let medianHa: Int
        public let highHa: Int
        public let dates: Int
    }
    public struct Check: Codable, Hashable, Sendable {
        public let operaDate: String
        public let precision: Double
        public let recall: Double
        public let f1: Double
        public let pixels: Int
    }
    public struct Measured: Codable, Hashable, Sendable {
        public let openWaterHa: Int
        public let vegWaterHa: Int
        public let coverage: Double
        public let openThresholdDb: Double
        public let normal: Normal?
        public let pctOpenVsNormal: Int?
        public let check: Check?
        public let overlay: String
    }
    public struct Sample: Codable, Hashable, Sendable {
        public let openWaterHa: Int
        public let vegWaterHa: Int
        public let normalHa: Int
        public let normalLowHa: Int
        public let normalHighHa: Int
    }

    public let id: String
    public let n: Int
    public let cycle: Int
    public let track: Int
    public let direction: String
    public let frame: Int
    public let date: String
    public let time: String
    public let crid: String
    public let collection: String
    public let measured: Measured?
    public let sample: Sample

    public var isAscending: Bool { direction == "ascending" }
    /** e.g. 105A */
    public var code: String { String(format: "%03d", track) + (isAscending ? "A" : "D") }
}

/// One view of a pass's numbers: measured when available, sample otherwise (figures() in web/src/data/index.ts).
public struct Figures: Hashable, Sendable {
    public let isSample: Bool
    public let openWaterHa: Int
    public let vegWaterHa: Int
    public let compareHa: Int
    public let normalHa: Int
    public let normalLowHa: Int
    public let normalHighHa: Int
    public let f1: Double?
    public let overlay: String?
    public let comparesOpenOnly: Bool

    public var totalHa: Int { openWaterHa + vegWaterHa }
    /** water vs normal, whole percent */
    public var pctVsNormal: Int { pct(compareHa) }
    public var lowPct: Int { pct(normalLowHa) }
    public var highPct: Int { pct(normalHighHa) }
    /** percent above or below the normal median; 0 when there is no usable normal */
    private func pct(_ ha: Int) -> Int { normalHa > 0 ? jsRound((Double(ha) / Double(normalHa) - 1) * 100) : 0 }

    public enum Verdict: Sendable { case drier, normal, wetter }
    public var verdict: Verdict { pctVsNormal < lowPct ? .drier : pctVsNormal > highPct ? .wetter : .normal }
}

/// Math.round from JavaScript (halves round up), so numbers match the website exactly.
/// Non-finite or out-of-range input gives 0 rather than trapping in `Int(_:)`.
public func jsRound(_ x: Double) -> Int {
    let r = (x + 0.5).rounded(.down)
    guard r.isFinite, abs(r) < 9e15 else { return 0 }
    return Int(r)
}

extension Pass {
    public var figures: Figures {
        if let m = measured, let nm = m.normal {
            return Figures(isSample: false, openWaterHa: m.openWaterHa, vegWaterHa: m.vegWaterHa,
                           compareHa: m.openWaterHa, normalHa: nm.medianHa, normalLowHa: nm.lowHa, normalHighHa: nm.highHa,
                           f1: m.check?.f1, overlay: m.overlay, comparesOpenOnly: true)
        }
        let s = sample
        return Figures(isSample: true, openWaterHa: s.openWaterHa, vegWaterHa: s.vegWaterHa,
                       compareHa: s.openWaterHa + s.vegWaterHa, normalHa: s.normalHa, normalLowHa: s.normalLowHa,
                       normalHighHa: s.normalHighHa, f1: nil, overlay: nil, comparesOpenOnly: false)
    }
}

public struct HistoryFrame: Codable, Hashable, Sendable {
    public let month: String
    public let date: String
    public let openWaterHa: Int
    public let coverage: Double
    public let png: String
}

public struct MonthNormal: Codable, Hashable, Sendable {
    public let lowHa: Int
    public let medianHa: Int
    public let highHa: Int
    public let dates: Int
}

public struct History: Codable, Sendable {
    public let source: String
    public let frames: [HistoryFrame]
    public let normal: [String: MonthNormal]
}

public struct JRCStats: Codable, Sendable {
    public struct Refuge: Codable, Sendable {
        public let everWaterHa: Int
        public let permanentHa: Int
        public let seasonalHa: Int
        public let occurrence50Ha: Int
    }
    public let source: String
    public let refuge: Refuge
}

public struct ModelMeta: Codable, Sendable {
    public let width: Int
    public let height: Int
    public let bounds: [Double]
    public let cellDeg: Double
    public let elevationScale: Double
    public let minM: Double
    public let maxM: Double
    public let lagoonSurfaceM: Double
    public let maxEstimatedDepthM: Double
    public let sources: [String]
}

/// SAMPLE drainage flags, hand-placed to demonstrate the feature (sampleFlags in web/src/data/index.ts). Not findings.
public struct Flag: Hashable, Sendable, Identifiable {
    public let id: String
    public let hectares: Int
    public let firstSeen: String
    public let passesDry: Int
    public let centroid: LonLat
    public let ring: [LonLat]

    /// The flags the app shows: the pipeline's real detector output when it has been synced in
    /// (Data/flags.json from web/public/data/flags.json), otherwise the labelled examples below.
    public static let samples: [Flag] = bundled ?? examples
    /** true while the flags are hand-placed examples; every screen then labels them "Ejemplo" */
    public static let areExamples = bundled == nil

    /// flags.json: [{"id", "hectares", "firstSeen", "passesDry", "centroid": [lon, lat], "ring": [[lon, lat], ...]}]
    static let bundled: [Flag]? = {
        guard let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("flags.json"),
              let d = try? Data(contentsOf: url),
              let arr = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return nil }
        let flags = arr.compactMap { o -> Flag? in
            guard let id = o["id"] as? String, let ha = o["hectares"] as? Int, let first = o["firstSeen"] as? String,
                  let c = o["centroid"] as? [Double], c.count == 2, let ring = o["ring"] as? [[Double]] else { return nil }
            return Flag(id: id, hectares: ha, firstSeen: first, passesDry: (o["passesDry"] as? Int) ?? 0, centroid: LonLat(c[0], c[1]),
                        ring: ring.compactMap { $0.count >= 2 ? LonLat($0[0], $0[1]) : nil })
        }
        return flags
    }()

    static let examples: [Flag] = [
        Flag(id: "PD-01", hectares: 41, firstSeen: "2026-11-05", passesDry: 4, centroid: LonLat(-84.7262, 10.9148), ring: [
            LonLat(-84.7305, 10.9172), LonLat(-84.7228, 10.9179), LonLat(-84.7214, 10.9151), LonLat(-84.7231, 10.9121),
            LonLat(-84.7290, 10.9116), LonLat(-84.7312, 10.9139), LonLat(-84.7305, 10.9172),
        ]),
        Flag(id: "PD-02", hectares: 23, firstSeen: "2026-11-12", passesDry: 3, centroid: LonLat(-84.8128, 10.8362), ring: [
            LonLat(-84.8158, 10.8381), LonLat(-84.8101, 10.8384), LonLat(-84.8094, 10.8352), LonLat(-84.8127, 10.8337),
            LonLat(-84.8160, 10.8350), LonLat(-84.8158, 10.8381),
        ]),
    ]
}

public struct LonLat: Hashable, Sendable, Codable {
    public var lon: Double
    public var lat: Double
    public init(_ lon: Double, _ lat: Double) { self.lon = lon; self.lat = lat }
}

/// Ray-casting point-in-polygon, same as inside() in web/src/lib/area.ts.
public func pointInRing(_ ring: [LonLat], _ p: LonLat) -> Bool {
    var c = false
    var j = ring.count - 1
    for i in 0..<ring.count {
        let a = ring[i], b = ring[j]
        if (a.lat > p.lat) != (b.lat > p.lat), p.lon < (b.lon - a.lon) * (p.lat - a.lat) / (b.lat - a.lat) + a.lon { c.toggle() }
        j = i
    }
    return c
}

public enum Geo {
    /** Laguna Caño Negro (OSM) */
    public static let lagoonCenter = LonLat(-84.7835, 10.885)
    public static let refugeSW = LonLat(-84.835, 10.80)
    public static let refugeNE = LonLat(-84.704, 10.956)
    public static let village = LonLat(-84.78652, 10.89231)
    /** the Río Frío at the refuge's north end, on the way from Los Chiles (open water on the Nov 24 pass) */
    public static let riverEntry = LonLat(-84.7393, 10.9459)
    public static let kmPerDegLon = 111.32 * cos(10.88 * .pi / 180)
    public static let kmPerDegLat = 110.6
}
