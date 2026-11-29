import Foundation
import TownLensKit

/// The weather for the next 24 hours at the village, from Open-Meteo (free, no key), the same request the website
/// makes. It's the weather, not the water: it never says how deep a channel is. Cached for half an hour.
struct Forecast: Sendable, Codable {
    struct Hour: Sendable, Codable, Identifiable {
        let time: String
        let temp: Double
        let pop: Int?
        let rainMm: Double
        let code: Int
        let wind: Double
        var id: String { time }
    }
    let fetchedAt: Date
    let nowTemp: Double
    let nowCode: Int
    let nowTime: String
    let hours: [Hour]

    var rainChanceMax: Int { hours.map { $0.pop ?? 0 }.max() ?? 0 }
    var windMax: Double { hours.map(\.wind).max() ?? 0 }

    /** "Rain likely from 7 AM to 3 PM (up to 92%)" */
    func rainSpell(_ lang: Lang) -> String? {
        let wet = hours.filter { ($0.pop ?? 0) >= 50 }
        guard let a = wet.first, let b = wet.last else { return nil }
        return lang == .es
            ? "Probable lluvia de \(Forecast.clock(a.time, lang)) a \(Forecast.clock(b.time, lang)) (hasta \(rainChanceMax) %)."
            : "Rain likely from \(Forecast.clock(a.time, lang)) to \(Forecast.clock(b.time, lang)) (up to \(rainChanceMax)%)."
    }

    static func clock(_ iso: String, _ lang: Lang) -> String {
        let h = Int(iso.dropFirst(11).prefix(2)) ?? 0
        if lang == .es { return "\(h):00" }
        return h == 0 ? "12 AM" : h < 12 ? "\(h) AM" : h == 12 ? "12 PM" : "\(h - 12) PM"
    }

    static func isNight(_ iso: String) -> Bool {
        let h = Int(iso.dropFirst(11).prefix(2)) ?? 12
        return h < 6 || h >= 18
    }

    /** an SF Symbol for a WMO weather code */
    static func symbol(_ code: Int, night: Bool) -> String {
        switch code {
        case 0: night ? "moon.stars.fill" : "sun.max.fill"
        case 1, 2: night ? "cloud.moon.fill" : "cloud.sun.fill"
        case 3: "cloud.fill"
        case 45, 48: "cloud.fog.fill"
        case 51...57: "cloud.drizzle.fill"
        case 61...67, 80...82: "cloud.rain.fill"
        case 95...99: "cloud.bolt.rain.fill"
        default: "cloud.fill"
        }
    }

    static func skyWord(_ code: Int, _ lang: Lang) -> String {
        let es = lang == .es
        switch code {
        case 0: return es ? "Despejado" : "Clear"
        case 1, 2: return es ? "Parcialmente nublado" : "Partly cloudy"
        case 3: return es ? "Nublado" : "Cloudy"
        case 45, 48: return es ? "Niebla" : "Fog"
        case 51...57: return es ? "Llovizna" : "Drizzle"
        case 61...67: return es ? "Lluvia" : "Rain"
        case 80...82: return es ? "Aguaceros" : "Showers"
        case 95...99: return es ? "Tormenta" : "Storm"
        default: return es ? "Nublado" : "Cloudy"
        }
    }

    private static let key = "townlens-forecast-v1"

    @MainActor static func load() async -> Forecast? {
        if let d = UserDefaults.standard.data(forKey: key), let f = try? JSONDecoder().decode(Forecast.self, from: d),
           Date.now.timeIntervalSince(f.fetchedAt) < 30 * 60 { return f }
        guard var c = URLComponents(string: "https://api.open-meteo.com/v1/forecast") else { return nil }
        c.queryItems = [
            .init(name: "latitude", value: String(Geo.village.lat)),
            .init(name: "longitude", value: String(Geo.village.lon)),
            .init(name: "hourly", value: "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m"),
            .init(name: "current", value: "temperature_2m,weather_code"),
            .init(name: "timezone", value: "America/Costa_Rica"),
            .init(name: "forecast_days", value: "2"),
        ]
        struct Raw: Decodable {
            struct Cur: Decodable { let time: String; let temperature_2m: Double; let weather_code: Int }
            struct Hr: Decodable {
                let time: [String]; let temperature_2m: [Double]; let precipitation_probability: [Int?]
                let precipitation: [Double]; let weather_code: [Int]; let wind_speed_10m: [Double]
            }
            let current: Cur
            let hourly: Hr
        }
        guard let url = c.url, let (data, resp) = try? await URLSession.shared.data(from: url),
              (resp as? HTTPURLResponse)?.statusCode == 200, let r = try? JSONDecoder().decode(Raw.self, from: data) else {
            // offline: the last forecast we had, if it's still today's
            if let d = UserDefaults.standard.data(forKey: key), let f = try? JSONDecoder().decode(Forecast.self, from: d),
               Date.now.timeIntervalSince(f.fetchedAt) < 12 * 3600 { return f }
            return nil
        }
        let h = r.hourly
        let start = h.time.firstIndex { $0 >= String(r.current.time.prefix(13)) } ?? 0
        let hours = (start..<min(h.time.count, start + 24)).map {
            Hour(time: h.time[$0], temp: h.temperature_2m[$0], pop: h.precipitation_probability[$0], rainMm: h.precipitation[$0], code: h.weather_code[$0], wind: h.wind_speed_10m[$0])
        }
        let f = Forecast(fetchedAt: .now, nowTemp: r.current.temperature_2m, nowCode: r.current.weather_code, nowTime: r.current.time, hours: hours)
        if let d = try? JSONEncoder().encode(f) { UserDefaults.standard.set(d, forKey: key) }
        return f
    }
}
