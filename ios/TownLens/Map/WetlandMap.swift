import ImageIO
import MapKit
import SwiftUI
import TownLensKit

/// A pin on the map: a saved field check, the spot being read, or a place label.
struct MapPin: Identifiable, Equatable {
    enum Kind: Equatable { case check(agrees: Bool?), spot, place(String), label(String) }
    let id: String
    let at: LonLat
    let kind: Kind
}

struct RouteLine: Equatable {
    enum Style: Equatable { case flow, passable, uncertain, dry }
    let style: Style
    let points: [LonLat]
}

/// The satellite map with the water layer, the refuge outline, rivers, flags, pins and routes (MapKit).
struct WetlandMap: UIViewRepresentable {
    var image: CGImage?
    var showFlags: Bool
    var focusFlag: String?
    var pins: [MapPin]
    var routes: [RouteLine]
    var bottomInset: CGFloat = 0
    var onLongPress: (LonLat) -> Void = { _ in }
    var onTapPin: (MapPin) -> Void = { _ in }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MKMapView {
        let m = MKMapView()
        m.preferredConfiguration = MKImageryMapConfiguration(elevationStyle: .flat)
        m.pointOfInterestFilter = .excludingAll
        m.showsCompass = false
        m.showsScale = true
        m.overrideUserInterfaceStyle = .dark
        m.backgroundColor = .black
        m.delegate = context.coordinator
        m.isPitchEnabled = false
        m.isRotateEnabled = false
        m.accessibilityIdentifier = "wetlandMap"

        let box = MKMapRect.from(LonLat(PipelineGrid.west, PipelineGrid.south), LonLat(PipelineGrid.east, PipelineGrid.north))
        m.cameraBoundary = MKMapView.CameraBoundary(mapRect: box.insetBy(dx: -box.width * 0.15, dy: -box.height * 0.15))
        m.cameraZoomRange = MKMapView.CameraZoomRange(minCenterCoordinateDistance: 900, maxCenterCoordinateDistance: 40_000)
        let refuge = MKMapRect.from(Geo.refugeSW, Geo.refugeNE)
        m.setVisibleMapRect(refuge, edgePadding: UIEdgeInsets(top: 20, left: 12, bottom: 20 + bottomInset, right: 12), animated: false)

        // the bundled Sentinel-2 photo of the refuge, so the map works with no signal
        let photo = ImageOverlay(rect: MKMapRect.from(Basemap.sw, Basemap.ne))
        photo.pendingImage = Basemap.image
        photo.isBasemap = true
        m.addOverlay(photo, level: .aboveLabels)

        // dim the photo so the evidence reads on top
        // outside the bundled photo, MapKit's own imagery is muted so the edge between the two doesn't read as a strip
        let wideRing = [Basemap.sw, LonLat(Basemap.ne.lon, Basemap.sw.lat), Basemap.ne, LonLat(Basemap.sw.lon, Basemap.ne.lat)].map(\.coordinate)
        let hole = MKPolygon(coordinates: wideRing, count: 4)
        let outer = MKPolygon(coordinates: [LonLat(-85.5, 10.2), LonLat(-84.0, 10.2), LonLat(-84.0, 11.6), LonLat(-85.5, 11.6)].map(\.coordinate),
                              count: 4, interiorPolygons: [hole])
        outer.title = "dimOutside"
        m.addOverlay(outer, level: .aboveLabels)
        let dim = MKPolygon(coordinates: wideRing, count: 4)
        dim.title = "dim"
        m.addOverlay(dim, level: .aboveLabels)

        let water = ImageOverlay(rect: box)
        context.coordinator.water = water
        m.addOverlay(water, level: .aboveLabels)

        for r in GeoData.rivers where r.count > 1 {
            let l = MKPolyline(coordinates: r.map(\.coordinate), count: r.count)
            l.title = "river"
            m.addOverlay(l, level: .aboveLabels)
        }
        if GeoData.refuge.count > 2 {
            let b = MKPolyline(coordinates: GeoData.refuge.map(\.coordinate), count: GeoData.refuge.count)
            b.title = "refuge"
            m.addOverlay(b, level: .aboveLabels)
        }
        let press = UILongPressGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.longPress(_:)))
        press.minimumPressDuration = 0.35
        m.addGestureRecognizer(press)
        return m
    }

    func updateUIView(_ m: MKMapView, context: Context) {
        let c = context.coordinator
        c.parent = self
        if let r = c.waterRenderer, r.image !== image {
            r.image = image
            r.setNeedsDisplay()
        } else {
            c.water?.pendingImage = image
        }

        // flags
        let wantFlags = showFlags ? Flag.samples : []
        if c.flagIDs != wantFlags.map(\.id) {
            m.removeOverlays(m.overlays.filter { ($0 as? MKPolygon)?.title?.hasPrefix("PD") == true })
            for f in wantFlags {
                let p = MKPolygon(coordinates: f.ring.map(\.coordinate), count: f.ring.count)
                p.title = f.id
                m.addOverlay(p, level: .aboveLabels)
            }
            c.flagIDs = wantFlags.map(\.id)
        }
        if let id = focusFlag, c.focused != id, let f = Flag.samples.first(where: { $0.id == id }) {
            c.focused = id
            let r = MKMapRect.from(LonLat(f.centroid.lon - 0.02, f.centroid.lat - 0.02), LonLat(f.centroid.lon + 0.02, f.centroid.lat + 0.02))
            m.setVisibleMapRect(r, edgePadding: UIEdgeInsets(top: 20, left: 20, bottom: 20 + bottomInset, right: 20), animated: true)
        }

        // routes
        if c.routes != routes {
            m.removeOverlays(m.overlays.filter { $0 is RoutePolyline })
            for r in routes where r.points.count > 1 {
                let l = RoutePolyline(coordinates: r.points.map(\.coordinate), count: r.points.count)
                l.style = r.style
                m.addOverlay(l, level: .aboveLabels)
            }
            c.routes = routes
        }

        // pins
        if c.pins != pins {
            m.removeAnnotations(m.annotations.filter { $0 is PinAnnotation })
            m.addAnnotations(pins.map(PinAnnotation.init))
            c.pins = pins
        }
    }

    final class Coordinator: NSObject, MKMapViewDelegate {
        var parent: WetlandMap
        var water: ImageOverlay?
        var waterRenderer: ImageOverlayRenderer?
        var flagIDs: [String] = []
        var focused: String?
        var routes: [RouteLine] = []
        var pins: [MapPin] = []

        init(_ p: WetlandMap) { parent = p }

        @objc func longPress(_ g: UILongPressGestureRecognizer) {
            guard g.state == .began, let m = g.view as? MKMapView else { return }
            let c = m.convert(g.location(in: m), toCoordinateFrom: m)
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            parent.onLongPress(LonLat(c))
        }

        func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            if let o = overlay as? ImageOverlay, o.isBasemap {
                let r = ImageOverlayRenderer(overlay: o)
                r.image = o.pendingImage
                r.smooth = true
                return r
            }
            if let o = overlay as? ImageOverlay {
                let r = ImageOverlayRenderer(overlay: o)
                r.image = o.pendingImage ?? parent.image
                waterRenderer = r
                return r
            }
            if let l = overlay as? RoutePolyline {
                let r = MKPolylineRenderer(polyline: l)
                switch l.style {
                case .flow:
                    r.strokeColor = UIColor(Ink.waterInk); r.lineWidth = 3
                case .passable:
                    r.strokeColor = UIColor(Ink.water); r.lineWidth = 5
                case .uncertain:
                    r.strokeColor = UIColor(Ink.veg); r.lineWidth = 4; r.lineDashPattern = [6, 4]
                case .dry:
                    r.strokeColor = UIColor(Ink.dry); r.lineWidth = 4; r.lineDashPattern = [2, 4]
                }
                r.lineCap = .butt
                return r
            }
            if let p = overlay as? MKPolygon, p.title == "dimOutside" {
                let r = MKPolygonRenderer(polygon: p)
                r.fillColor = UIColor(red: 0x1C / 255, green: 0x24 / 255, blue: 0x20 / 255, alpha: 0.55)
                return r
            }
            if let p = overlay as? MKPolygon, p.title == "dim" {
                let r = MKPolygonRenderer(polygon: p)
                r.fillColor = UIColor.black.withAlphaComponent(0.18)
                return r
            }
            if let p = overlay as? MKPolygon {
                return HatchRenderer(polygon: p)
            }
            if let l = overlay as? MKPolyline {
                let r = MKPolylineRenderer(polyline: l)
                if l.title == "refuge" {
                    r.strokeColor = UIColor(Ink.bone).withAlphaComponent(0.9)
                    r.lineWidth = 1.2
                    r.lineDashPattern = [3, 3]
                } else {
                    r.strokeColor = UIColor(Ink.water).withAlphaComponent(0.75)
                    r.lineWidth = 1
                }
                return r
            }
            return MKOverlayRenderer(overlay: overlay)
        }

        func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
            guard let a = annotation as? PinAnnotation else { return nil }
            let v = MKAnnotationView(annotation: a, reuseIdentifier: nil)
            v.canShowCallout = false
            switch a.pin.kind {
            case .check(let agrees):
                v.image = squareMarker(fill: UIColor(Ink.bone), ring: agrees == false ? UIColor(Ink.amber) : .black, size: 11)
            case .spot:
                v.image = ringMarker(size: 26)
                v.isEnabled = false
                v.isUserInteractionEnabled = false
            case .place(let name), .label(let name):
                let italic = if case .label = a.pin.kind { true } else { false }
                v.image = labelImage(name, italic: italic, dot: !italic)
                // the place name reads to the west of its dot, clear of the refuge boundary to the east
                v.centerOffset = italic ? .zero : CGPoint(x: -((v.image?.size.width ?? 0) / 2 - 5), y: 0)
                // labels must not swallow a press-and-hold on the lagoon
                v.isEnabled = false
                v.isUserInteractionEnabled = false
            }
            return v
        }

        func mapView(_ mapView: MKMapView, didSelect annotation: MKAnnotation) {
            if let a = annotation as? PinAnnotation { parent.onTapPin(a.pin) }
            mapView.deselectAnnotation(annotation, animated: false)
        }
    }
}

final class RoutePolyline: MKPolyline {
    var style: RouteLine.Style = .flow
}

final class PinAnnotation: NSObject, MKAnnotation {
    let pin: MapPin
    var coordinate: CLLocationCoordinate2D { pin.at.coordinate }
    init(_ p: MapPin) { pin = p }
}

/// The water layer: one image on the pipeline grid.
final class ImageOverlay: NSObject, MKOverlay {
    let boundingMapRect: MKMapRect
    var pendingImage: CGImage?
    var isBasemap = false
    var coordinate: CLLocationCoordinate2D { MKMapPoint(x: boundingMapRect.midX, y: boundingMapRect.midY).coordinate }
    init(rect: MKMapRect) { boundingMapRect = rect }
}

final class ImageOverlayRenderer: MKOverlayRenderer {
    var image: CGImage?
    var smooth = false

    override func draw(_ mapRect: MKMapRect, zoomScale: MKZoomScale, in ctx: CGContext) {
        guard let image else { return }
        let r = rect(for: overlay.boundingMapRect)
        ctx.interpolationQuality = smooth ? .high : .none
        ctx.translateBy(x: r.minX, y: r.maxY)
        ctx.scaleBy(x: 1, y: -1)
        ctx.draw(image, in: CGRect(origin: .zero, size: r.size))
    }
}

/// Possible drainage: ochre 45° hatching and an ochre edge (the Hatch Rule).
final class HatchRenderer: MKPolygonRenderer {
    override func draw(_ mapRect: MKMapRect, zoomScale: MKZoomScale, in ctx: CGContext) {
        guard let path else { return }
        let lw = 1.5 / zoomScale, gap = 6 / zoomScale
        ctx.saveGState()
        ctx.addPath(path)
        ctx.clip()
        let b = path.boundingBox
        ctx.setStrokeColor(UIColor(Ink.dry).cgColor)
        ctx.setLineWidth(lw)
        var o = b.minX - b.height
        while o < b.maxX {
            ctx.move(to: CGPoint(x: o, y: b.maxY))
            ctx.addLine(to: CGPoint(x: o + b.height, y: b.minY))
            o += gap
        }
        ctx.strokePath()
        ctx.restoreGState()
        ctx.addPath(path)
        ctx.setStrokeColor(UIColor(Ink.dry).cgColor)
        ctx.setLineWidth(1.2 / zoomScale)
        ctx.strokePath()
    }
}

extension MKMapRect {
    static func from(_ sw: LonLat, _ ne: LonLat) -> MKMapRect {
        let a = MKMapPoint(sw.coordinate), b = MKMapPoint(ne.coordinate)
        return MKMapRect(x: min(a.x, b.x), y: min(a.y, b.y), width: abs(b.x - a.x), height: abs(b.y - a.y))
    }
}

// MARK: - Marker images

private func squareMarker(fill: UIColor, ring: UIColor, size: CGFloat) -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: size + 2, height: size + 2)).image { c in
        ring.setFill(); c.fill(CGRect(x: 0, y: 0, width: size + 2, height: size + 2))
        fill.setFill(); c.fill(CGRect(x: 1.5, y: 1.5, width: size - 1, height: size - 1))
    }
}

private func ringMarker(size: CGFloat) -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: size, height: size)).image { c in
        let r = CGRect(x: 1, y: 1, width: size - 2, height: size - 2)
        c.cgContext.setStrokeColor(UIColor.black.withAlphaComponent(0.6).cgColor)
        c.cgContext.setLineWidth(3)
        c.cgContext.strokeEllipse(in: r)
        c.cgContext.setStrokeColor(UIColor.white.cgColor)
        c.cgContext.setLineWidth(1.2)
        c.cgContext.strokeEllipse(in: r)
        UIColor.white.setFill()
        c.fill(CGRect(x: size / 2 - 1, y: size / 2 - 1, width: 2, height: 2))
    }
}

private func labelImage(_ text: String, italic: Bool, dot: Bool) -> UIImage {
    let font = UIFont(name: italic ? "AtkinsonHyperlegible-Regular" : "AtkinsonHyperlegible-Bold", size: italic ? 13 : 14) ?? .systemFont(ofSize: 14)
    let shadow = NSShadow()
    shadow.shadowColor = UIColor.black.withAlphaComponent(0.9)
    shadow.shadowBlurRadius = 3
    shadow.shadowOffset = CGSize(width: 0, height: 1)
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor.white.withAlphaComponent(italic ? 0.9 : 1), .shadow: shadow]
    let s = (text as NSString).size(withAttributes: attrs)
    let pad: CGFloat = dot ? 12 : 0
    return UIGraphicsImageRenderer(size: CGSize(width: s.width + pad + 4, height: s.height + 4)).image { c in
        if dot {
            let x = s.width + 4 + pad - 9
            UIColor.black.withAlphaComponent(0.6).setFill(); c.fill(CGRect(x: x, y: s.height / 2 - 2.5, width: 9, height: 9))
            UIColor.white.setFill(); c.fill(CGRect(x: x + 1, y: s.height / 2 - 1.5, width: 7, height: 7))
        }
        (text as NSString).draw(at: CGPoint(x: 0, y: 2), withAttributes: attrs)
    }
}

/// Sentinel-2 cloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023), CC BY-NC-SA 4.0,
/// cut to the pipeline grid by scripts/make-basemap.swift.
enum Basemap {
    static let attribution = "Sentinel-2 cloudless 2023 by EOX (Copernicus Sentinel data), CC BY-NC-SA 4.0"
    /** the map's photo is wider than the pipeline grid, so the imagery stays one continuous field at any zoom the map allows */
    static let sw = LonLat(-84.93, 10.73), ne = LonLat(-84.61, 11.03)
    static let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("basemap-wide.jpg")
    static let image: CGImage? = {
        guard let url, let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(src, 0, nil)
    }()
}
