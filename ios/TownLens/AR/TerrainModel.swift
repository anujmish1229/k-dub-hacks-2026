import CoreGraphics
import Foundation
import ImageIO
import RealityKit
import TownLensKit
import UIKit

/// Caño Negro as a table model: the ground grid (FABDEM) cropped to the refuge, about 40 cm across,
/// with the lagoon bed estimated from how often JRC saw water (max 3 m, as on the website), and water
/// meshes for each month, for the water-level simulation and for a cross-section.
final class TerrainModel: @unchecked Sendable {
    static let widthM: Float = 0.40 // model width on the table
    static let step = 4 // grid cells per model vertex (22 m × 4 ≈ 90 m)

    let g: Grids
    // crop on the full grid
    let c0: Int, r0: Int, w: Int, h: Int
    /** metres on the table per metre of ground, horizontally */
    let k: Float
    /** vertical exaggeration on top of k */
    let vex: Float = 32
    let bed: [Float] // on the model grid
    let surf: [Float] // the DEM's surface (the water surface where there is water)
    let occ: [UInt8]
    let baseM: Float
    let lagoonM: Float

    init(g: Grids) {
        self.g = g
        let west = Geo.refugeSW.lon - 0.004, east = Geo.refugeNE.lon + 0.004
        let south = Geo.refugeSW.lat - 0.004, north = Geo.refugeNE.lat + 0.004
        c0 = max(0, Int((west - g.west) / g.cellDeg))
        r0 = max(0, Int((g.north - north) / g.cellDeg))
        let c1 = min(g.w - 1, Int((east - g.west) / g.cellDeg))
        let r1 = min(g.h - 1, Int((g.north - south) / g.cellDeg))
        w = (c1 - c0) / Self.step + 1
        h = (r1 - r0) / Self.step + 1
        let widthGroundM = Float(Double(c1 - c0) * g.cellDeg * Geo.kmPerDegLon * 1000)
        k = Self.widthM / widthGroundM
        var bed = [Float](repeating: 0, count: w * h), surf = bed
        var occ = [UInt8](repeating: 0, count: w * h)
        let maxDepth = Float(g.meta.maxEstimatedDepthM)
        for r in 0..<h {
            for c in 0..<w {
                let src = (r0 + r * Self.step) * g.w + (c0 + c * Self.step)
                let e = g.elev[src], o = g.occ[src]
                surf[r * w + c] = e
                occ[r * w + c] = o
                // the DEM records the water surface; estimate the bed from how often water was there
                bed[r * w + c] = o > 0 ? e - Float(o) / 100 * maxDepth : e
            }
        }
        self.bed = bed
        self.surf = surf
        self.occ = occ
        baseM = (bed.min() ?? 30) - 5
        lagoonM = Float(g.meta.lagoonSurfaceM)
    }

    var depthM: Float { Float(h - 1) / Float(w - 1) * Self.widthM }

    func x(_ c: Int) -> Float { Float(c) / Float(w - 1) * Self.widthM - Self.widthM / 2 }
    func z(_ r: Int) -> Float { Float(r) / Float(h - 1) * depthM - depthM / 2 }
    func y(_ m: Float) -> Float { (m - baseM) * k * vex }

    /** lon/lat of a model-grid cell centre */
    func lonLat(c: Int, r: Int) -> LonLat {
        LonLat(g.west + (Double(c0 + c * Self.step) + 0.5) * g.cellDeg, g.north - (Double(r0 + r * Self.step) + 0.5) * g.cellDeg)
    }

    // MARK: meshes

    /// The ground: top surface over columns 0...cut, plus walls on every side (the cut face shows the strata).
    func terrainMesh(cut: Int? = nil) throws -> MeshResource {
        let cw = min(w - 1, cut ?? (w - 1)) + 1
        var pos: [SIMD3<Float>] = [], nrm: [SIMD3<Float>] = [], uv: [SIMD2<Float>] = []
        var idx: [UInt32] = []
        pos.reserveCapacity(cw * h + 8 * (cw + h))
        for r in 0..<h {
            for c in 0..<cw {
                let i = r * w + c
                pos.append([x(c), y(bed[i]), z(r)])
                uv.append([Float(c0 + c * Self.step) / Float(g.w), 1 - Float(r0 + r * Self.step) / Float(g.h)])
                // normal from neighbours
                let l = bed[r * w + max(0, c - 1)], rr = bed[r * w + min(w - 1, c + 1)]
                let u = bed[max(0, r - 1) * w + c], d = bed[min(h - 1, r + 1) * w + c]
                let dx = (rr - l) * k * vex / (2 * Self.widthM / Float(w - 1))
                let dz = (d - u) * k * vex / (2 * depthM / Float(h - 1))
                nrm.append(simd_normalize(SIMD3<Float>(-dx, 1, -dz)))
            }
        }
        for r in 0..<(h - 1) {
            for c in 0..<(cw - 1) {
                let a = UInt32(r * cw + c), b = a + 1, cc = UInt32((r + 1) * cw + c), d = cc + 1
                idx += [a, cc, b, b, cc, d]
            }
        }
        var top = MeshDescriptor(name: "ground")
        top.positions = MeshBuffers.Positions(pos)
        top.normals = MeshBuffers.Normals(nrm)
        top.textureCoordinates = MeshBuffers.TextureCoordinates(uv)
        top.primitives = .triangles(idx)
        return try MeshResource.generate(from: [top, wallDescriptor(cw: cw, cut: cut != nil && cw < w)])
    }

    /// Walls down to the base on all four sides.
    private func wallDescriptor(cw: Int, cut: Bool) -> MeshDescriptor {
        var pos: [SIMD3<Float>] = [], nrm: [SIMD3<Float>] = [], idx: [UInt32] = []
        let yb = y(baseM)
        func wall(_ pts: [(Float, Float, Float)], normal: SIMD3<Float>) {
            let start = UInt32(pos.count)
            for p in pts {
                pos.append([p.0, p.2, p.1]); nrm.append(normal)
                pos.append([p.0, yb, p.1]); nrm.append(normal)
            }
            for i in 0..<(pts.count - 1) {
                let a = start + UInt32(i * 2), b = a + 1, c = a + 2, d = a + 3
                idx += [a, b, c, c, b, d]
            }
        }
        // north (r = 0) and south (r = h-1)
        wall((0..<cw).map { (x($0), z(0), y(bed[$0])) }.reversed(), normal: [0, 0, -1])
        wall((0..<cw).map { (x($0), z(h - 1), y(bed[(h - 1) * w + $0])) }, normal: [0, 0, 1])
        // west (c = 0) and east (c = cw-1, the cut face when cutting)
        wall((0..<h).map { (x(0), z($0), y(bed[$0 * w])) }, normal: [-1, 0, 0])
        wall((0..<h).map { (x(cw - 1), z($0), y(bed[$0 * w + cw - 1])) }.reversed(), normal: [1, 0, 0])
        // bottom
        let s = UInt32(pos.count)
        for p in [(x(0), z(0)), (x(cw - 1), z(0)), (x(0), z(h - 1)), (x(cw - 1), z(h - 1))] { pos.append([p.0, yb, p.1]); nrm.append([0, -1, 0]) }
        idx += [s, s + 1, s + 2, s + 2, s + 1, s + 3]
        var d = MeshDescriptor(name: "walls")
        d.positions = MeshBuffers.Positions(pos)
        d.normals = MeshBuffers.Normals(nrm)
        d.primitives = .triangles(idx)
        d.materials = .allFaces(1)
        return d
    }

    /// Water as square cells (the dot grammar, at model scale) for one month's map, at the DEM's water surface.
    func waterMesh(map: WaterMap, cut: Int? = nil) throws -> MeshResource? {
        let cw = min(w - 1, cut ?? (w - 1)) + 1
        return try cells(cw: cw) { c, r in
            let gc = c0 + c * Self.step, gr = r0 + r * Self.step
            // wet if most of the block is wet
            var n = 0
            for dy in 0..<Self.step { for dx in 0..<Self.step where gc + dx < map.w && gr + dy < map.h && map.cls[(gr + dy) * map.w + gc + dx].isWet { n += 1 } }
            guard n * 3 >= Self.step * Self.step else { return nil }
            let i = r * w + c
            return max(surf[i], bed[i] + 0.15)
        }
    }

    /// Water-level simulation: every cell that holds water some years and sits below the level, at that level.
    func levelMesh(deltaM: Float, cut: Int? = nil) throws -> MeshResource? {
        let level = lagoonM + deltaM
        let cw = min(w - 1, cut ?? (w - 1)) + 1
        return try cells(cw: cw) { c, r in
            let i = r * w + c
            return (occ[i] > 0 || surf[i] < level) && bed[i] < level ? level : nil
        }
    }

    /// Area under water in the level simulation, hectares.
    func levelHa(deltaM: Float) -> Int {
        let level = lagoonM + deltaM
        var n = 0
        for i in 0..<(w * h) where (occ[i] > 0 || surf[i] < level) && bed[i] < level { n += 1 }
        return jsRound(Double(n) * g.cellHa * Double(Self.step * Self.step))
    }

    private func cells(cw: Int, _ height: (Int, Int) -> Float?) throws -> MeshResource? {
        var pos: [SIMD3<Float>] = [], idx: [UInt32] = []
        let hx = Self.widthM / Float(w - 1) / 2, hz = depthM / Float(h - 1) / 2
        for r in 0..<h {
            for c in 0..<cw {
                guard let m = height(c, r) else { continue }
                let yy = y(m), cx = x(c), cz = z(r)
                let s = UInt32(pos.count)
                pos += [[cx - hx, yy, cz - hz], [cx + hx, yy, cz - hz], [cx - hx, yy, cz + hz], [cx + hx, yy, cz + hz]]
                idx += [s, s + 2, s + 1, s + 1, s + 2, s + 3]
            }
        }
        guard !pos.isEmpty else { return nil }
        var d = MeshDescriptor(name: "water")
        d.positions = MeshBuffers.Positions(pos)
        d.normals = MeshBuffers.Normals([SIMD3<Float>](repeating: [0, 1, 0], count: pos.count))
        d.primitives = .triangles(idx)
        return try MeshResource.generate(from: [d])
    }

    // MARK: textures

    /// The Sentinel-2 photo (basemap.jpg), on the same grid.
    static func photoTexture(_ url: URL) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }

    /// Land cover (ESA WorldCover) composited on a dark ground so the semi-transparent PNG reads as solid.
    static func coverTexture(_ url: URL) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return nil }
        guard let srgb = CGColorSpace(name: CGColorSpace.sRGB),
              let ctx = CGContext(data: nil, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: srgb, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        ctx.setFillColor(UIColor(white: 0.16, alpha: 1).cgColor)
        ctx.fill(CGRect(x: 0, y: 0, width: img.width, height: img.height))
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
        return ctx.makeImage()
    }
}
