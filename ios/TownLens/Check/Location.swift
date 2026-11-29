import CoreLocation
import Observation

/// The phone's position for field checks. Says when the position is simulated (the Xcode GPX on stage).
@MainActor
@Observable
final class Location: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    var location: CLLocation?
    var status: CLAuthorizationStatus = .notDetermined
    var failed = false

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        status = manager.authorizationStatus
    }

    /// Demo tools: a fixed spot at the lagoon edge, for presenting far from Costa Rica. Always labelled simulated.
    static var demoOn: Bool { UserDefaults.standard.bool(forKey: "demoLocation") }
    static let demoSpot = CLLocation(coordinate: CLLocationCoordinate2D(latitude: 10.8800, longitude: -84.7740), altitude: 35,
                                     horizontalAccuracy: 5, verticalAccuracy: 5, timestamp: .now)

    func start() {
        if Self.demoOn { location = Self.demoSpot; return }
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        manager.startUpdatingLocation()
    }

    func stop() { manager.stopUpdatingLocation() }

    var isSimulated: Bool { Self.demoOn || (location?.sourceInformation?.isSimulatedBySoftware ?? false) }

    /** a field check needs a position within this many metres */
    static let maxAccuracyM: CLLocationAccuracy = 100
    /** and no older than this */
    static let maxAgeS: TimeInterval = 120

    /// Whether a fix is good enough to record as evidence: a real accuracy, within 100 m, under two minutes old.
    nonisolated static func isUsable(_ l: CLLocation, now: Date = .now) -> Bool {
        l.horizontalAccuracy >= 0 && l.horizontalAccuracy <= maxAccuracyM && abs(now.timeIntervalSince(l.timestamp)) <= maxAgeS
    }

    /// The position a field check may be saved with, or nil while there is none (never 0,0).
    var usableFix: CLLocation? {
        guard let l = location else { return nil }
        if Self.demoOn { return l }
        return Self.isUsable(l) ? l : nil
    }

    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        // ignore cached, invalid or coarse fixes: a stale position would be stored as evidence
        guard let l = locs.last(where: { Location.isUsable($0) }) else { return }
        Task { @MainActor in
            if Location.demoOn { return }
            self.location = l; self.failed = false
        }
    }

    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.failed = true }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let s = m.authorizationStatus
        Task { @MainActor in
            self.status = s
            if s == .authorizedWhenInUse || s == .authorizedAlways { self.manager.startUpdatingLocation() }
        }
    }
}
