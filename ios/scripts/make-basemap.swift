// usage: swift make-basemap.swift <tiles dir> <out.jpg> [west south east north]
// Stitches Sentinel-2 cloudless 2023 (EOX, CC BY-NC-SA 4.0) tiles over the pipeline bbox into one image on the grid.
import Foundation; import CoreGraphics; import ImageIO; import UniformTypeIdentifiers
// bounds from the command line (west south east north), the pipeline grid by default
func fail(_ msg: String) -> Never { FileHandle.standardError.write(Data((msg + "\n").utf8)); exit(1) }
let a = CommandLine.arguments
guard a.count >= 3 else { fail("usage: swift make-basemap.swift <tiles dir> <out.jpg> [west south east north]") }
let b = a.count >= 7 ? a[3...6].compactMap(Double.init) : [-84.85, 10.79, -84.69, 10.97]
guard b.count == 4, b[0] < b[2], b[1] < b[3] else { fail("bounds must be four numbers: west south east north") }
let W = b[0], S = b[1], E = b[2], N = b[3], z = 15
let tilesDir = a[1], out = a[2]
func tx(_ lon: Double) -> Double { (lon + 180) / 360 * pow(2, Double(z)) }
func ty(_ lat: Double) -> Double { let r = lat * .pi / 180; return (1 - log(tan(r) + 1 / cos(r)) / .pi) / 2 * pow(2, Double(z)) }
let x0 = Int(tx(W)), x1 = Int(tx(E)), y0 = Int(ty(N)), y1 = Int(ty(S))
print("tiles", (x1 - x0 + 1) * (y1 - y0 + 1))
// output on the pipeline grid at 2.5 px per cell: 2000 x 2250
let ow = Int(((E - W) / 0.0002 * 2.5).rounded()), oh = Int(((N - S) / 0.0002 * 2.5).rounded())
guard let srgb = CGColorSpace(name: CGColorSpace.sRGB),
      let ctx = CGContext(data: nil, width: ow, height: oh, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
else { fail("could not create a \(ow)x\(oh) drawing context") }
ctx.interpolationQuality = .high
let sem = DispatchSemaphore(value: 0)
for x in x0...x1 { for y in y0...y1 {
    let f = "\(tilesDir)/\(z)-\(x)-\(y).jpg"
    if !FileManager.default.fileExists(atPath: f) {
        guard let u = URL(string: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/\(z)/\(y)/\(x).jpg") else { fail("bad tile URL") }
        var req = URLRequest(url: u); req.setValue("basemap-fetch/1.0", forHTTPHeaderField: "User-Agent")
        // cache only a real JPEG: an error page saved as .jpg would be reused on every later run
        URLSession.shared.dataTask(with: req) { d, resp, err in
            defer { sem.signal() }
            let http = resp as? HTTPURLResponse
            let type = http?.value(forHTTPHeaderField: "Content-Type") ?? ""
            guard err == nil, let d, http?.statusCode == 200, type.hasPrefix("image/") else {
                print("skip tile \(x),\(y): status \(http?.statusCode ?? -1) \(type) \(err?.localizedDescription ?? "")")
                return
            }
            do { try d.write(to: URL(fileURLWithPath: f)) } catch { print("could not cache \(f): \(error)") }
        }.resume(); sem.wait()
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
guard let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, UTType.jpeg.identifier as CFString, 1, nil),
      let image = ctx.makeImage() else { fail("could not create \(out)") }
CGImageDestinationAddImage(d, image, [kCGImageDestinationLossyCompressionQuality: 0.72] as CFDictionary)
guard CGImageDestinationFinalize(d) else { fail("could not write \(out)") }
print("ok")
