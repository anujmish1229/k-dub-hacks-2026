import CoreGraphics
import Foundation
import ImageIO

/// The pipeline grid: pipeline/townlens/config.py BBOX at 0.0002°, 800 × 900 cells, row 0 at the north edge.
public enum PipelineGrid {
    public static let west = -84.85, south = 10.79, east = -84.69, north = 10.97
    public static let cellDeg = 0.0002
    public static let width = 800, height = 900
    /** hectares in one cell at the refuge's latitude (GRID_CELL_HA in web/src/lib/frames.ts) */
    public static let cellHa = 0.0002 * 111.32 * cos(10.88 * .pi / 180) * 0.0002 * 110.6 * 100

    public static func cell(_ p: LonLat, w: Int = width, h: Int = height) -> (c: Int, r: Int)? {
        let cell = (east - west) / Double(w)
        let c = Int(((p.lon - west) / cell).rounded(.down))
        let r = Int(((north - p.lat) / cell).rounded(.down))
        guard c >= 0, r >= 0, c < w, r < h else { return nil }
        return (c, r)
    }

    public static func lonLat(c: Int, r: Int) -> LonLat {
        LonLat(west + (Double(c) + 0.5) * cellDeg, north - (Double(r) + 0.5) * cellDeg)
    }

    public static func contains(_ p: LonLat) -> Bool { cell(p) != nil }
}

/// What the radar (or OPERA) map says about one cell.
public enum WaterClass: UInt8, Sendable, Codable {
    case none = 0, open = 1, veg = 2
    public var isWet: Bool { self != .none }
}

/// A water map decoded from one of the pipeline's PNG overlays.
/// Pass overlays: open water (47,138,214,235), under vegetation (127,176,255,170). History: open water only.
public struct WaterMap: Sendable {
    public let w: Int
    public let h: Int
    public let cls: [WaterClass]

    /// `cls` must hold `w × h` cells; a short array is padded with dry cells and a long one is cut, so indexing never traps.
    public init(w: Int, h: Int, cls: [WaterClass]) {
        let w = max(0, w), h = max(0, h), n = w * h
        self.w = w; self.h = h
        self.cls = cls.count == n ? cls : Array(cls.prefix(n)) + [WaterClass](repeating: .none, count: max(0, n - cls.count))
    }

    /// This map on a `w × h` grid over the same area (nearest cell), so maps exported at different sizes still compare.
    public func resampled(w tw: Int, h th: Int) -> WaterMap {
        if tw == w && th == h { return self }
        guard w > 0, h > 0, tw > 0, th > 0 else { return WaterMap(w: tw, h: th, cls: []) }
        var out = [WaterClass](repeating: .none, count: tw * th)
        for r in 0..<th {
            let sr = min(h - 1, r * h / th)
            for c in 0..<tw { out[r * tw + c] = cls[sr * w + min(w - 1, c * w / tw)] }
        }
        return WaterMap(w: tw, h: th, cls: out)
    }

    public init?(pngURL: URL) {
        guard let src = CGImageSourceCreateWithURL(pngURL as CFURL, nil),
              let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return nil }
        self.init(image: img)
    }

    public init?(image img: CGImage) {
        let w = img.width, h = img.height
        var raw = [UInt8](repeating: 0, count: w * h * 4)
        let ok = raw.withUnsafeMutableBytes { buf -> Bool in
            guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        guard ok else { return nil }
        var cls = [WaterClass](repeating: .none, count: w * h)
        for i in 0..<(w * h) {
            let a = raw[i * 4 + 3]
            // alpha tells the classes apart (colour is premultiplied here)
            if a > 0 { cls[i] = a >= 200 ? .open : .veg }
        }
        self.init(w: w, h: h, cls: cls)
    }

    public func at(_ p: LonLat) -> WaterClass? {
        guard let (c, r) = PipelineGrid.cell(p, w: w, h: h) else { return nil }
        return cls[r * w + c]
    }

    public func count(_ cls: WaterClass) -> Int { self.cls.reduce(0) { $0 + ($1 == cls ? 1 : 0) } }
    public var wetCount: Int { cls.reduce(0) { $0 + ($1.isWet ? 1 : 0) } }
}

/// The ground grids for the 3D model, the water route and the boat route (web/public/data/model).
public struct Grids: Sendable {
    public let w: Int
    public let h: Int
    public let west: Double
    public let north: Double
    public let cellDeg: Double
    /** ground (or water surface) height, metres */
    public let elev: [Float]
    /** JRC occurrence, 0 to 100 % of months with water, 1984 to 2021 */
    public let occ: [UInt8]
    public let meta: ModelMeta

    /// Fails (nil) unless the files match the metadata exactly: 4 bounds, positive size,
    /// 2 bytes of elevation and 1 byte of occurrence per cell. A truncated file must not become a map of zeros.
    public init?(meta: ModelMeta, elevation: Data, occurrence: Data) {
        guard meta.bounds.count >= 4, meta.width > 0, meta.height > 0, meta.cellDeg > 0,
              meta.bounds.allSatisfy(\.isFinite) else { return nil }
        let n = meta.width * meta.height
        guard elevation.count == n * 2, occurrence.count == n else { return nil }
        self.meta = meta
        w = meta.width
        h = meta.height
        west = meta.bounds[0]
        north = meta.bounds[3]
        cellDeg = meta.cellDeg
        var e = [Float](repeating: 0, count: n)
        let scale = Float(meta.elevationScale)
        elevation.withUnsafeBytes { buf in
            for i in 0..<n {
                let lo = UInt16(buf[i * 2]), hi = UInt16(buf[i * 2 + 1])
                e[i] = Float(lo | hi << 8) * scale
            }
        }
        elev = e
        occ = [UInt8](occurrence)
    }

    public func index(_ p: LonLat) -> Int? {
        let c = Int(((p.lon - west) / cellDeg).rounded(.down))
        let r = Int(((north - p.lat) / cellDeg).rounded(.down))
        guard c >= 0, r >= 0, c < w, r < h else { return nil }
        return r * w + c
    }

    public func lonLat(_ i: Int) -> LonLat {
        LonLat(west + (Double(i % w) + 0.5) * cellDeg, north - (Double(i / w) + 0.5) * cellDeg)
    }

    public var cellKm: Double { (cellDeg * Geo.kmPerDegLon * cellDeg * Geo.kmPerDegLat).squareRoot() }
    public var cellHa: Double { cellDeg * Geo.kmPerDegLon * cellDeg * Geo.kmPerDegLat * 100 }
}
