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

    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last else { return }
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
