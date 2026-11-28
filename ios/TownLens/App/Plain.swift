import Foundation
import TownLensKit

/// The pass's numbers said the way a neighbour would say them. Every sentence comes from the same figures
/// the details show; nothing here adds a claim the data doesn't make.
struct Plain {
    enum Trend { case down, up, same }

    let pass: Pass
    let ratio: Double
    let sentence: String
    let trend: Trend?
    let trendText: String?
    let boats: String?
    let drainCount: Int
    let wellsHigh: Int?
    let next: String?

    init(store: TownLensKit.DataStore, pass p: Pass, boat: BoatRoute?, lang: Lang) {
        pass = p
        let f = p.figures
        ratio = Double(f.compareHa) / Double(max(1, f.normalHa))
        let month = lang.monthWord(p.date)
        let t: Tr = switch ratio {
        case ..<0.2: L.ratioTiny
        case ..<0.3: L.ratioQuarter
        case ..<0.42: L.ratioThird
        case ..<0.5: L.ratioHalf
        case ..<0.6: L.ratioOverHalf
        case ..<0.85: L.ratioLess
        case ...1.15: L.ratioNormal
        case ...1.5: L.ratioMore
        default: L.ratioMuchMore
        }
        sentence = t(lang, ["month": month])

        if let prev = store.previousSameTrack(p) {
            let a = Double(f.totalHa), b = Double(prev.figures.totalHa)
            let change = b > 0 ? a / b - 1 : 0
            let tr: Trend = change < -0.05 ? .down : change > 0.05 ? .up : .same
            trend = tr
            let d = lang.longDate(prev.date, weekday: false)
            trendText = (tr == .down ? L.trendDown : tr == .up ? L.trendUp : L.trendSame)(lang, ["date": d])
        } else {
            trend = nil
            trendText = nil
        }

        if let r = boat {
            boats = (r.dryKm > 0.3 ? L.aBoatsDry : r.uncertainKm > r.passableKm ? L.aBoatsNarrow : L.aBoatsOpen).in(lang)
        } else {
            boats = nil
        }
        drainCount = Flag.samples.filter { $0.firstSeen <= p.date }.count
        wellsHigh = WaterRisk.shared?.high

        if let h = store.history, let o = outlook(h), let m = o.months.first {
            let monthName = lang.monthWord(m.month + "-01")
            let usualGrows = m.normalHa >= o.basisNormalHa
            let low = m.expectedHa < m.lowHa || m.expectedHa < Int(Double(m.normalHa) * 0.85)
            next = (low ? L.aNextLow : L.aNextOk)(lang, ["month": monthName,
                                                         "verb": (usualGrows ? L.grow : L.shrink).es,
                                                         "verbEn": (usualGrows ? L.grow : L.shrink).en])
        } else {
            next = nil
        }
    }

    /// What Siri and "Escuchar" say.
    var spoken: String { [sentence, trendText].compactMap { $0 }.joined(separator: " ") }
}

/// Drinking-water risk counts (web/public/data/water-risk.json).
struct WaterRisk: Decodable {
    struct Counts: Decodable { let high: Int; let medium: Int; let low: Int }
    let places: Int
    let counts: Counts
    var high: Int { counts.high }

    static let shared: WaterRisk? = {
        guard let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("water-risk.json"),
              let d = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(WaterRisk.self, from: d)
    }()
}

extension TownLensKit.DataStore {
    /// Where there's usually water in this calendar month: cells wet in at least half of the monthly OPERA maps
    /// for that month (2024 to 2026).
    func normalMap(forMonth m: Int) -> WaterMap? {
        guard let h = history else { return nil }
        let maps = h.frames.filter { Int($0.month.suffix(2)) == m }.compactMap { waterMap($0.png) }
        guard let first = maps.first else { return nil }
        let o = howOften(maps)
        return WaterMap(w: first.w, h: first.h, cls: o.share.map { $0 >= 0.5 ? .open : .none })
    }
}

extension Lang {
    /** "noviembre" / "November" */
    func monthWord(_ iso: String) -> String {
        let m = min(12, max(1, Int(iso.dropFirst(5).prefix(2)) ?? 1))
        let es = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
        let en = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
        return (self == .es ? es : en)[m - 1]
    }

    /** "lunes 24 de noviembre" / "Monday, November 24" */
    func longDate(_ iso: String, weekday: Bool = true) -> String {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return iso }
        var c = DateComponents(); c.year = p[0]; c.month = p[1]; c.day = p[2]
        let d = Calendar(identifier: .gregorian).date(from: c) ?? .now
        let f = DateFormatter()
        f.locale = locale
        f.setLocalizedDateFormatFromTemplate(weekday ? "EEEEdMMMM" : "dMMMM")
        return f.string(from: d)
    }

    func addDays(_ iso: String, _ n: Int) -> String {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return iso }
        var c = DateComponents(); c.year = p[0]; c.month = p[1]; c.day = p[2]
        let cal = Calendar(identifier: .gregorian)
        guard let start = cal.date(from: c), let d = cal.date(byAdding: .day, value: n, to: start) else { return iso }
        let q = cal.dateComponents([.year, .month, .day], from: d)
        guard let y = q.year, let m = q.month, let day = q.day else { return iso }
        return String(format: "%04d-%02d-%02d", y, m, day)
    }
}
