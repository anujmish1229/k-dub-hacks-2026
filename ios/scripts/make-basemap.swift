// usage: swift make-basemap.swift <tiles dir> <out.jpg> [west south east north]
// Stitches Sentinel-2 cloudless 2023 (EOX, CC BY-NC-SA 4.0) tiles over the pipeline bbox into one image on the grid.
import Foundation; import CoreGraphics; import ImageIO; import UniformTypeIdentifiers
// bounds from the command line (west south east north), the pipeline grid by default
let a = CommandLine.arguments
let b = a.count >= 7 ? a[3...6].compactMap(Double.init) : [-84.85, 10.79, -84.69, 10.97]
let W = b[0], S = b[1], E = b[2], N = b[3], z = 15
let tilesDir = CommandLine.arguments[1], out = CommandLine.arguments[2]
func tx(_ lon: Double) -> Double { (lon + 180) / 360 * pow(2, Double(z)) }
func ty(_ lat: Double) -> Double { let r = lat * .pi / 180; return (1 - log(tan(r) + 1 / cos(r)) / .pi) / 2 * pow(2, Double(z)) }
let x0 = Int(tx(W)), x1 = Int(tx(E)), y0 = Int(ty(N)), y1 = Int(ty(S))
print("tiles", (x1 - x0 + 1) * (y1 - y0 + 1))
// output on the pipeline grid at 2.5 px per cell: 2000 x 2250
let ow = Int(((E - W) / 0.0002 * 2.5).rounded()), oh = Int(((N - S) / 0.0002 * 2.5).rounded())
let ctx = CGContext(data: nil, width: ow, height: oh, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
ctx.interpolationQuality = .high
let sem = DispatchSemaphore(value: 0)
for x in x0...x1 { for y in y0...y1 {
    let f = "\(tilesDir)/\(z)-\(x)-\(y).jpg"
    if !FileManager.default.fileExists(atPath: f) {
        let u = URL(string: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/\(z)/\(y)/\(x).jpg")!
        var req = URLRequest(url: u); req.setValue("basemap-fetch/1.0", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { d, _, _ in if let d { try? d.write(to: URL(fileURLWithPath: f)) }; sem.signal() }.resume(); sem.wait()
    }
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: f) as CFURL, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { print("missing", f); continue }
    // tile corners in lon/lat, then into output pixels (linear in lat: tiny error at this size)
    func lon(_ X: Double) -> Double { X / pow(2, Double(z)) * 360 - 180 }
    func lat(_ Y: Double) -> Double { let n = Double.pi - 2 * .pi * Y / pow(2, Double(z)); return 180 / .pi * atan(0.5 * (exp(n) - exp(-n))) }
    let px0 = (lon(Double(x)) - W) / (E - W) * Double(ow), px1 = (lon(Double(x + 1)) - W) / (E - W) * Double(ow)
    let pyTop = (N - lat(Double(y))) / (N - S) * Double(oh), pyBot = (N - lat(Double(y + 1))) / (N - S) * Double(oh)
    // CG origin is bottom-left
    ctx.draw(img, in: CGRect(x: px0, y: Double(oh) - pyBot, width: px1 - px0, height: pyBot - pyTop))
}}
let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(d, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.72] as CFDictionary)
CGImageDestinationFinalize(d)
print("ok")
