import CoreGraphics
import Foundation
import TownLensKit

/// Water maps drawn in the dot grammar (square cells on the fixed grid, hatching so colour is never the only signal),
/// as images laid over the map on the pipeline grid.
enum WaterImages {
    typealias RGBA = (UInt8, UInt8, UInt8, UInt8)
    static let water: RGBA = (47, 138, 214, 235)
    static let veg: RGBA = (127, 176, 255, 255)
    static let dry: RGBA = (210, 154, 78, 235)

    static func make(w: Int, h: Int, _ paint: (Int, Int, Int) -> RGBA?) -> CGImage? {
        var buf = [UInt8](repeating: 0, count: w * h * 4)
        for y in 0..<h {
            for x in 0..<w {
                let i = y * w + x
                guard let c = paint(i, x, y) else { continue }
                // premultiplied
                let a = Double(c.3) / 255
                buf[i * 4] = UInt8(Double(c.0) * a)
                buf[i * 4 + 1] = UInt8(Double(c.1) * a)
                buf[i * 4 + 2] = UInt8(Double(c.2) * a)
                buf[i * 4 + 3] = c.3
            }
        }
        let data = Data(buf) as CFData
        guard let provider = CGDataProvider(data: data), let srgb = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        return CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
                       space: srgb,
                       bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                       provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    }

    /// Open water solid; water under vegetation as sparse dots.
    static func water(_ m: WaterMap) -> CGImage? {
        make(w: m.w, h: m.h) { i, x, y in
            switch m.cls[i] {
            case .open: water
            case .veg: (x + y) % 2 == 0 ? veg : nil
            case .none: nil
            }
        }
    }

    /// New water solid blue, water lost in ochre 45° hatching, unchanged water faint.
    static func change(_ c: ChangeMap) -> CGImage? {
        make(w: c.w, h: c.h) { i, x, y in
            switch c.cells[i] {
            case .gained: (47, 138, 214, 240)
            case .lost: (210, 154, 78, (x + y) % 4 < 2 ? 235 : 70)
            case .same: (47, 138, 214, 55)
            case .none: nil
            }
        }
    }

    /// How often: denser dots where water is more often (1 in 4, 1 in 2, 3 in 4, every cell). No smooth heatmap.
    static func often(w: Int, h: Int, share: [Float]) -> CGImage? {
        make(w: w, h: h) { i, x, y in
            let s = share[i]
            guard s > 0 else { return nil }
            let on = s >= 0.75 ? true : s >= 0.5 ? (x + y) % 4 != 0 : s >= 0.25 ? (x + y) % 2 == 0 : (x % 2 == 0 && y % 2 == 0)
            return on ? (47, 138, 214, s >= 0.75 ? 245 : 200) : nil
        }
    }
}
