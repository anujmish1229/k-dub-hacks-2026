import Foundation

/// What a field checker reports seeing.
public enum FieldObservation: String, CaseIterable, Codable, Sendable {
    case water, dry, canal, fire, pollution
}

/// What the latest pass says at one spot (the website's "Is there water here?" card).
public enum SpotReading: Equatable, Sendable {
    case open, veg, dry
    case drained(Flag)
    case outside

    public var isWet: Bool { self == .open || self == .veg }
}

public func spotReading(map: WaterMap?, at p: LonLat, passDate: String) -> SpotReading {
    if let fl = Flag.samples.first(where: { $0.firstSeen <= passDate && pointInRing($0.ring, p) }) { return .drained(fl) }
    guard let map, let c = map.at(p) else { return .outside }
    switch c {
    case .open: return .open
    case .veg: return .veg
    case .none: return .dry
    }
}

/// The agree / disagree rule: a field check that agrees with the radar is evidence, not proof.
public enum Agreement: String, Codable, Sendable {
    case agrees, disagrees
    /** the radar cannot see this kind of thing (fire, pollution) or the spot is outside the map */
    case notComparable
}

public func agreement(_ o: FieldObservation, _ r: SpotReading) -> Agreement {
    if r == .outside { return .notComparable }
    switch o {
    case .water: return r.isWet ? .agrees : .disagrees
    case .dry: return r.isWet ? .disagrees : .agrees
    // a new canal drains the ground around it: dry where water is usual agrees, standing water does not rule it out
    case .canal:
        if case .drained = r { return .agrees }
        return r == .dry ? .agrees : .notComparable
    case .fire, .pollution: return .notComparable
    }
}
