import Foundation
import MapKit
import TownLensKit

/// The OSM outlines the map draws: refuge boundary, rivers, places.
enum GeoData {
    static let refuge: [LonLat] = ring(file: "osm-refuge.geojson")
    static let rivers: [[LonLat]] = lines(file: "osm-rivers.geojson")
    static let channels: [Bool] = channelMask(rivers)
    static let places: [(name: String, kind: String, at: LonLat)] = points(file: "osm-places.geojson")

    private static func json(_ file: String) -> [String: Any]? {
        guard let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent(file),
              let d = try? Data(contentsOf: url) else { return nil }
        return try? JSONSerialization.jsonObject(with: d) as? [String: Any]
    }

    private static func features(_ file: String) -> [[String: Any]] { (json(file)?["features"] as? [[String: Any]]) ?? [] }

    private static func pts(_ a: Any?) -> [LonLat] {
        ((a as? [[Double]]) ?? []).compactMap { $0.count >= 2 ? LonLat($0[0], $0[1]) : nil }
    }

    private static func ring(file: String) -> [LonLat] {
        guard let g = features(file).first?["geometry"] as? [String: Any] else { return [] }
        if g["type"] as? String == "Polygon" { return pts((g["coordinates"] as? [Any])?.first) }
        if g["type"] as? String == "MultiPolygon" { return pts(((g["coordinates"] as? [Any])?.first as? [Any])?.first) }
        return []
    }

    private static func lines(file: String) -> [[LonLat]] {
        features(file).flatMap { f -> [[LonLat]] in
            guard let g = f["geometry"] as? [String: Any] else { return [] }
            switch g["type"] as? String {
            case "LineString": return [pts(g["coordinates"])]
            case "MultiLineString": return ((g["coordinates"] as? [Any]) ?? []).map { pts($0) }
            default: return []
            }
        }
    }

    private static func points(file: String) -> [(String, String, LonLat)] {
        features(file).compactMap { f in
            guard let g = f["geometry"] as? [String: Any], let c = g["coordinates"] as? [Double], c.count >= 2,
                  let p = f["properties"] as? [String: Any], let name = p["name"] as? String else { return nil }
            return (name, (p["kind"] as? String) ?? "", LonLat(c[0], c[1]))
        }
    }
}

extension LonLat {
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }
    init(_ c: CLLocationCoordinate2D) { self.init(c.longitude, c.latitude) }
}
