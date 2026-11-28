import Foundation
import SwiftData
import TownLensKit

/// A field check saved on the phone.
@Model
final class FieldCheckRecord {
    var id: UUID
    var date: Date
    var lat: Double
    var lon: Double
    var observation: String
    var note: String
    /** what the latest pass said at the spot when the check was saved */
    var radarReading: String
    var agreement: String
    var passDate: String
    var passCode: String
    var simulatedLocation: Bool
    @Attribute(.externalStorage) var photo: Data?

    init(date: Date = .now, lat: Double, lon: Double, observation: FieldObservation, note: String, radarReading: String,
         agreement: Agreement, passDate: String, passCode: String, simulatedLocation: Bool, photo: Data?) {
        id = UUID()
        self.date = date
        self.lat = lat
        self.lon = lon
        self.observation = observation.rawValue
        self.note = note
        self.radarReading = radarReading
        self.agreement = agreement.rawValue
        self.passDate = passDate
        self.passCode = passCode
        self.simulatedLocation = simulatedLocation
        self.photo = photo
    }

    var obs: FieldObservation { FieldObservation(rawValue: observation) ?? .water }
    var agree: Agreement { Agreement(rawValue: agreement) ?? .notComparable }
    var lonLat: LonLat { LonLat(lon, lat) }
}
