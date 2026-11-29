import SwiftUI
import TownLensKit

/// The residents' briefing, the same one the website builds (web/src/resident/guidance.ts): the wetland's condition
/// in a word, today's word for each activity, the roads, and a line or two of tips. The rules mirror the website's
/// on the data the app carries; where the website reads a finer map (pastures far from water, fresh mud), the app
/// uses the lagoon's level and says only what that supports.
enum RStatus: String, CaseIterable, Sendable {
    case looksOkay = "looks_okay", checkFirst = "check_first", avoidForNow = "avoid_for_now", goodToKnow = "good_to_know", noRecentData = "no_recent_data"

    var word: Tr {
        switch self {
        case .looksOkay: Tr(es: "Se ve bien", en: "Looks okay")
        case .checkFirst: Tr(es: "Revise primero", en: "Check first")
        case .avoidForNow: Tr(es: "Evite por ahora", en: "Avoid for now")
        case .goodToKnow: Tr(es: "Para saber", en: "Good to know")
        case .noRecentData: Tr(es: "Sin datos recientes", en: "No recent update")
        }
    }
    /** the status as text on light ground */
    var ink: Color {
        switch self {
        case .looksOkay: Color(hex: 0x1E5B45)
        case .checkFirst: Color(hex: 0x8A5A12)
        case .avoidForNow: Color(hex: 0xA8321F)
        case .goodToKnow: Color(hex: 0x1F5A99)
        case .noRecentData: Color(hex: 0x55605A)
        }
    }
    var wash: Color {
        switch self {
        case .looksOkay: Color(hex: 0xE4EEE8)
        case .checkFirst: Color(hex: 0xF6EBD6)
        case .avoidForNow: Color(hex: 0xF6E1DC)
        case .goodToKnow: Color(hex: 0xE3ECF6)
        case .noRecentData: Color(hex: 0xECE8DF)
        }
    }
    /** the status as text on the hero's dark sky */
    var onDark: Color {
        switch self {
        case .looksOkay: Color(hex: 0x9FE0BC)
        case .checkFirst: Color(hex: 0xF5C77E)
        case .avoidForNow: Color(hex: 0xF7A08E)
        case .goodToKnow: Color(hex: 0xA9D2F7)
        case .noRecentData: .white.opacity(0.7)
        }
    }
    var flagged: Bool { self == .checkFirst || self == .avoidForNow }
}

enum Condition: String, Sendable {
    case high, usual, low, veryLow = "very_low", stale

    var word: Tr {
        switch self {
        case .high: Tr(es: "Más alta de lo normal", en: "Higher than usual")
        case .usual: Tr(es: "Como de costumbre", en: "About usual")
        case .low: Tr(es: "Más baja de lo normal", en: "Lower than usual")
        case .veryLow: Tr(es: "Mucho más baja de lo normal", en: "Much lower than usual")
        case .stale: Tr(es: "Sin observación reciente", en: "No recent observation")
        }
    }
    /** the hero's sky: fuller and deeper with more water, warmer (more exposed shore) with less, grey without data */
    var sky: [Color] {
        switch self {
        case .high: [Color(hex: 0x0A3550), Color(hex: 0x0F5577), Color(hex: 0x1B7393)]
        case .usual: [Color(hex: 0x0B3A47), Color(hex: 0x125A63), Color(hex: 0x257571)]
        case .low: [Color(hex: 0x0E3A44), Color(hex: 0x255A5B), Color(hex: 0x5E7560)]
        case .veryLow: [Color(hex: 0x123B42), Color(hex: 0x355A55), Color(hex: 0x79775A)]
        case .stale: [Color(hex: 0x2B363C), Color(hex: 0x465258), Color(hex: 0x626C71)]
        }
    }
}

enum Activity: String, CaseIterable, Identifiable, Sendable {
    case farming, boating, fishing, livestock, home, tours
    var id: String { rawValue }

    var name: Tr {
        switch self {
        case .farming: Tr(es: "Cultivos", en: "Farming")
        case .boating: Tr(es: "Botes", en: "Boats")
        case .fishing: Tr(es: "Pesca", en: "Fishing")
        case .livestock: Tr(es: "Ganado", en: "Cattle")
        case .home: Tr(es: "Casa y agua del pozo", en: "Home and well water")
        case .tours: Tr(es: "Aves y tours", en: "Birds and tours")
        }
    }
    var task: Tr {
        switch self {
        case .farming: Tr(es: "Trabajar en mi finca", en: "Working on my farm")
        case .boating: Tr(es: "Salir en bote", en: "Going out by boat")
        case .fishing: Tr(es: "Ir a pescar", en: "Going fishing")
        case .livestock: Tr(es: "Revisar mi ganado", en: "Checking my cattle")
        case .home: Tr(es: "Revisar mi casa o pozo", en: "Checking on my home or well")
        case .tours: Tr(es: "Llevar visitantes / ver aves", en: "Taking visitors / watching birds")
        }
    }
    var symbol: String {
        switch self {
        case .farming: "leaf"
        case .boating: "sailboat"
        case .fishing: "fish"
        case .livestock: "pawprint"
        case .home: "house"
        case .tours: "bird"
        }
    }
}

struct Guide: Sendable {
    let activity: Activity
    let status: RStatus
    let headline: Tr
    let notice: Tr
}

struct Briefing {
    let pass: Pass
    let fresh: Bool
    let ratio: Double
    let condition: Condition
    let guides: [Activity: Guide]
    let roads: (status: RStatus, line: Tr)
    let outlook: Outlook?

    init(store: TownLensKit.DataStore, pass p: Pass, boat: BoatRoute?) {
        pass = p
        let f = p.figures
        ratio = Double(f.compareHa) / Double(max(1, f.normalHa))
        let age = Briefing.days(since: p.date)
        fresh = age <= 20
        condition = !fresh ? .stale : ratio > 1.15 ? .high : ratio >= 0.85 ? .usual : ratio >= 0.6 ? .low : .veryLow
        let low = ratio < 0.85, high = ratio > 1.15
        let o: Outlook? = store.history.flatMap { TownLensKit.outlook($0) }
        outlook = o
        var nextLow = false
        if let m = o?.months.first {
            let lowLine = Int(Double(m.normalHa) * 0.85)
            nextLow = m.expectedHa < m.lowHa || m.expectedHa < lowLine
        }
        let fresh = fresh
        func stale(_ s: RStatus) -> RStatus { fresh || s == .goodToKnow ? s : .noRecentData }

        var g: [Activity: Guide] = [:]
        // boats: the same rule as the website's route check
        if let r = boat {
            let s: RStatus = r.dryKm > 0.3 ? .checkFirst : r.uncertainKm > r.passableKm * 0.5 ? .checkFirst : .looksOkay
            g[.boating] = Guide(activity: .boating, status: stale(s),
                                headline: r.dryKm > 0.3 ? Tr(es: "Posible tramo seco en la ruta", en: "Possible dry section on the route")
                                    : s == .checkFirst ? Tr(es: "Revise su ruta antes de salir", en: "Check your route before leaving")
                                    : Tr(es: "La ruta se ve abierta", en: "The route looks open"),
                                notice: s == .looksOkay ? Tr(es: "La ruta desde el Río Frío se ve abierta.", en: "The route from the Río Frío looks open.")
                                    : Tr(es: "Revise los canales angostos antes de salir.", en: "Check narrow channels before leaving."))
        } else {
            g[.boating] = Guide(activity: .boating, status: .goodToKnow,
                                headline: Tr(es: "Pregunte cómo están hoy los canales", en: "Ask about today's channels"),
                                notice: Tr(es: "Pregunte a alguien que conozca cómo están hoy los canales.", en: "Ask someone who knows today's channel conditions."))
        }
        g[.fishing] = Guide(activity: .fishing, status: stale(.goodToKnow),
                            headline: Tr(es: "Lugares que vale la pena revisar", en: "Areas worth checking"),
                            notice: low ? Tr(es: "Hay agua abierta en menos lugares de lo normal.", en: "Open water is in fewer places than usual.")
                                : Tr(es: "El agua abierta está donde suele estar.", en: "Open water is where it usually is."))
        let farm: RStatus = low || nextLow ? .checkFirst : .looksOkay
        g[.farming] = Guide(activity: .farming, status: stale(farm),
                            headline: farm == .checkFirst ? Tr(es: "Revise su acceso al agua", en: "Check your water access") : Tr(es: "El acceso al agua se ve normal", en: "Water access looks usual"),
                            notice: Tr(es: "Revise el acceso al agua de sus campos.", en: "Check water access around your fields."))
        g[.livestock] = Guide(activity: .livestock, status: stale(.looksOkay),
                              headline: Tr(es: "Los potreros se ven a su distancia normal del agua", en: "Pastures look within their usual reach of water"),
                              notice: Tr(es: "Nada nuevo para los potreros.", en: "No new concern for pastures."))
        g[.home] = Guide(activity: .home, status: stale(high ? .checkFirst : .goodToKnow),
                         headline: high ? Tr(es: "El agua está alta cerca de las casas", en: "Water is high near homes") : Tr(es: "Sin riesgo de inundación ahora", en: "No flood concern right now"),
                         notice: high ? Tr(es: "El agua está alta: proteja su pozo y su letrina.", en: "Water is high: protect your well and latrine.")
                             : Tr(es: "El agua está baja; ahora no hay riesgo de inundación.", en: "Water is low; no flood concern right now."))
        g[.tours] = Guide(activity: .tours, status: stale(.goodToKnow),
                          headline: low ? Tr(es: "Posibles lugares donde comen las aves", en: "Possible bird feeding areas") : Tr(es: "Hoy no hay barriales frescos grandes", en: "No large fresh mudflats today"),
                          notice: Tr(es: "El barro fresco en la orilla puede atraer aves zancudas.", en: "Fresh mud along the shore may draw wading birds."))
        guides = g
        roads = high
            ? (stale(.checkFirst), Tr(es: "Podría haber agua sobre algunos tramos de camino. Nunca cruce agua que corre o de profundidad desconocida.", en: "Water may be over some mapped road sections. Never drive through moving water or water of unknown depth."))
            : (stale(.looksOkay), Tr(es: "No se ve agua importante sobre los caminos mapeados. Eso no garantiza que un camino sea seguro.", en: "No significant road flooding detected on the mapped roads. That doesn't guarantee a road is safe."))
    }

    static let order: [Activity] = [.farming, .boating, .fishing, .livestock, .home, .tours]

    /** what today means for people's activities: at most two tips, only where the data flags something */
    var tips: [Tr] {
        let tip: [Activity: Tr] = [
            .boating: Tr(es: "Si va a salir en bote, revise su ruta primero.", en: "If you're taking a boat out, check your route first."),
            .farming: Tr(es: "Quienes tienen cultivos quizá quieran revisar el acceso al agua de sus campos.", en: "Farmers may want to check water access around their fields."),
            .livestock: Tr(es: "Algunos potreros quedaron más lejos del agua de lo normal.", en: "Some pastures are farther from water than usual."),
            .home: Tr(es: "Esté atento al agua cerca de su casa.", en: "Keep an eye on water around your home."),
        ]
        return Briefing.order.filter { guides[$0]?.status.flagged == true }.compactMap { tip[$0] }.prefix(2).map { $0 }
    }

    /** the things to check before heading out: up to two flagged activities, then the roads */
    var checks: [(name: Tr, status: RStatus, text: Tr, activity: Activity?)] {
        let flagged = Briefing.order.compactMap { guides[$0] }.filter(\.status.flagged).prefix(2)
        return flagged.map { (name: $0.activity.name, status: $0.status, text: $0.notice, activity: Optional($0.activity)) }
            + [(name: Tr(es: "Caminos", en: "Roads"), status: roads.status, text: roads.line, activity: nil)]
    }

    static func days(since iso: String) -> Int {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        f.timeZone = TimeZone(identifier: "America/Costa_Rica")
        guard let d = f.date(from: iso) else { return 0 }
        return Calendar.current.dateComponents([.day], from: d, to: .now).day ?? 0
    }
}
