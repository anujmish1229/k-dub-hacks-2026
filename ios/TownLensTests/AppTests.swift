import CoreLocation
import CoreGraphics
import SwiftData
import SwiftUI
import TownLensKit
import XCTest
@testable import TownLens

/// Runs inside the app, so it exercises the app's own code: Siri, alerts, report PDF, AR meshes, map images, storage.
@MainActor
final class AppTests: XCTestCase {
    var store: TownLensKit.DataStore { AppModel.shared.store }

    func testSiriIntentSpeaksTheStatus() async throws {
        AppModel.shared.langSetting = "en"
        let text = spokenSummary(store, store.latest, .en)
        XCTAssertEqual(text, "The lagoon has almost half the water it usually has in November. Going down since November 12.")
        _ = try await CanoNegroStatusIntent().perform()
        let es = spokenSummary(store, store.latest, .es)
        XCTAssertEqual(es, "La laguna tiene casi la mitad del agua que suele tener en noviembre. Va bajando desde el 12 de noviembre.")
    }

    func testPlainAnswers() {
        let p = Plain(store: store, pass: store.latest, boat: nil, lang: .es)
        XCTAssertEqual(p.drainCount, 2)
        XCTAssertEqual(p.wellsHigh, 6)
        XCTAssertEqual(p.next, "En diciembre la laguna suele crecer. Este año probablemente quede por debajo de lo normal.")
        let n = store.normalMap(forMonth: 11)
        XCTAssertNotNil(n)
        XCTAssertGreaterThan(n!.wetCount, 1000)
    }

    func testAlertText() {
        let c = Alerts.content(store, store.latest, lang: .en)
        XCTAssertEqual(c.title, "New radar pass, Nov 24")
        XCTAssertEqual(c.body, "The lagoon lost 133 ha since Nov 12. Now −53% against normal.")
        let es = Alerts.content(store, store.latest, lang: .es)
        XCTAssertTrue(es.body.hasPrefix("La laguna perdió 133 ha desde el 12 nov"), es.body)
    }

    func testReportPDFHasSummaryAndCheckPages() throws {
        let container = try ModelContainer(for: FieldCheckRecord.self, configurations: .init(isStoredInMemoryOnly: true))
        let checks = (0..<3).map { i in
            FieldCheckRecord(lat: 10.88, lon: -84.774, observation: .dry, note: "test \(i)", radarReading: "dry", agreement: .agrees,
                             passDate: "2026-11-24", passCode: "105A", simulatedLocation: true, photo: nil)
        }
        checks.forEach { container.mainContext.insert($0) }
        let pages = ReportPages.pages(store: store, pass: store.latest, checks: checks, lang: .en)
        XCTAssertEqual(pages.count, 3) // summary + 2 checks per page
        let url = try XCTUnwrap(ReportPages.renderPDF(pages, name: "test-report"))
        let doc = try XCTUnwrap(CGPDFDocument(url as CFURL))
        XCTAssertEqual(doc.numberOfPages, 3)
        XCTAssertGreaterThan(try Data(contentsOf: url).count, 20_000)
    }

    func testARMeshesBuild() throws {
        let g = try XCTUnwrap(store.grids())
        let m = TerrainModel(g: g)
        XCTAssertGreaterThan(m.w, 100)
        XCTAssertNoThrow(try m.terrainMesh())
        XCTAssertNoThrow(try m.terrainMesh(cut: m.w / 2))
        let dec = try XCTUnwrap(store.waterMap("/data/history/2024-12.png"))
        let apr = try XCTUnwrap(store.waterMap("/data/history/2025-04.png"))
        XCTAssertNotNil(try m.waterMesh(map: dec))
        // a wet December puts far more water on the table than a dry April
        XCTAssertGreaterThan(dec.wetCount, apr.wetCount * 10)
        XCTAssertGreaterThan(m.levelHa(deltaM: 2), m.levelHa(deltaM: 0))
        XCTAssertNotNil(TerrainModel.photoTexture(store.root.appendingPathComponent("basemap.jpg")))
        XCTAssertNotNil(TerrainModel.coverTexture(store.root.appendingPathComponent("landcover.png")))
    }

    func testMapImagesAndGeoData() throws {
        let m = try XCTUnwrap(store.waterMap(for: store.latest))
        XCTAssertEqual(WaterImages.water(m)?.width, 800)
        let prev = try XCTUnwrap(store.waterMap(for: store.passes[store.passes.count - 2]))
        let c = change(before: prev, after: m)
        XCTAssertNotNil(WaterImages.change(c))
        XCTAssertGreaterThan(GeoData.refuge.count, 10)
        XCTAssertGreaterThan(GeoData.rivers.count, 5)
        XCTAssertNotNil(Basemap.image)
    }

    /// A field check is evidence: it may only be saved with a real, recent, accurate position (never 0,0).
    @MainActor
    func testFieldCheckNeedsAUsableFix() {
        let c = CLLocationCoordinate2D(latitude: 10.88, longitude: -84.774)
        func fix(accuracy: Double, age: TimeInterval) -> CLLocation {
            CLLocation(coordinate: c, altitude: 30, horizontalAccuracy: accuracy, verticalAccuracy: 5, timestamp: Date().addingTimeInterval(-age))
        }
        XCTAssertTrue(Location.isUsable(fix(accuracy: 8, age: 1)))
        XCTAssertFalse(Location.isUsable(fix(accuracy: -1, age: 1)), "invalid fix")
        XCTAssertFalse(Location.isUsable(fix(accuracy: 500, age: 1)), "too coarse")
        XCTAssertFalse(Location.isUsable(fix(accuracy: 8, age: 600)), "stale cached fix")
        let demo = UserDefaults.standard.bool(forKey: "demoLocation")
        UserDefaults.standard.set(false, forKey: "demoLocation")
        defer { UserDefaults.standard.set(demo, forKey: "demoLocation") }
        let l = Location()
        XCTAssertNil(l.usableFix, "no position yet, so the save button stays disabled")
        l.location = fix(accuracy: 8, age: 600)
        XCTAssertNil(l.usableFix, "a fix that went stale on screen can't be saved")
        l.location = fix(accuracy: 8, age: 1)
        XCTAssertNotNil(l.usableFix)
    }

    func testCoordinatesUseTheirHemisphere() {
        XCTAssertEqual(formatCoordinate(lat: 10.88, lon: -84.774, lang: .en), "10.88000° N, 84.77400° W")
        XCTAssertEqual(formatCoordinate(lat: 10.88, lon: -84.774, lang: .es), "10.88000° N, 84.77400° O")
        XCTAssertEqual(formatCoordinate(lat: -1.5, lon: 2.25, lang: .en), "1.50000° S, 2.25000° E")
    }

    func testRenderedReportIsProtectedAndRemoved() throws {
        let url = try XCTUnwrap(ReportPages.renderPDF([AnyView(Text("x"))], name: "test-report"))
        XCTAssertTrue(url.path.hasPrefix(ReportPages.reportsDir.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: url.path))
        ReportPages.removeRenderedReports()
        XCTAssertFalse(FileManager.default.fileExists(atPath: url.path))
    }

    func testFieldCheckStorageRoundTrip() throws {
        let container = try ModelContainer(for: FieldCheckRecord.self, configurations: .init(isStoredInMemoryOnly: true))
        let r = spotReading(map: store.waterMap(for: store.latest), at: LonLat(-84.774, 10.88), passDate: store.latest.date)
        container.mainContext.insert(FieldCheckRecord(lat: 10.88, lon: -84.774, observation: .water, note: "", radarReading: r.key,
                                                      agreement: agreement(.water, r), passDate: "2026-11-24", passCode: "105A",
                                                      simulatedLocation: false, photo: Data([1, 2, 3])))
        try container.mainContext.save()
        let all = try container.mainContext.fetch(FetchDescriptor<FieldCheckRecord>())
        XCTAssertEqual(all.count, 1)
        XCTAssertEqual(all[0].agree, .disagrees) // the radar says dry there
        XCTAssertEqual(SpotReading.from(key: all[0].radarReading), .dry)
    }

    /// Writes the sentence "Escuchar" says for every pass and language, for scripts/make-narration.py.
    /// Runs only when NARRATION_OUT is set (it writes to the host disk from the Simulator).
    func testExportNarrationLines() throws {
        guard let out = ProcessInfo.processInfo.environment["NARRATION_OUT"] ?? ProcessInfo.processInfo.environment["SIMCTL_CHILD_NARRATION_OUT"] else {
            throw XCTSkip("set NARRATION_OUT to export")
        }
        var lines: [[String: String]] = []
        for p in store.passes {
            for lang in [Lang.es, .en] {
                lines.append(["id": "\(p.id)-\(lang.rawValue)", "lang": lang.rawValue, "text": Plain(store: store, pass: p, boat: nil, lang: lang).spoken])
            }
        }
        try JSONSerialization.data(withJSONObject: lines, options: [.prettyPrinted]).write(to: URL(fileURLWithPath: out))
    }

    /// Every pass has its pre-recorded narration in both languages, so Escuchar uses the clear voice offline.
    func testNarrationBundledForEveryPass() {
        for p in store.passes {
            for l in ["es", "en"] { XCTAssertNotNil(Narration.url("\(p.id)-\(l)"), "\(p.date) \(l)") }
        }
    }
}
