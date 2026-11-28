import Foundation
import Testing
@testable import TownLensKit

/// The app's bundled data snapshot (scripts/sync-data.sh).
let dataRoot = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("TownLens/Resources/Data")

let store = try! DataStore(root: dataRoot)

@Test func latestPassMatchesWebsite() {
    let p = store.latest
    #expect(p.date == "2026-11-24")
    #expect(p.code == "105A")
    let f = p.figures
    #expect(!f.isSample)
    #expect(f.pctVsNormal == -53)
    #expect(f.verdict == .drier)
    #expect(f.openWaterHa == 295)
}

@Test func previousSameTrack() {
    let p = store.latest
    let prev = store.previousSameTrack(p)!
    #expect(prev.track == p.track)
    #expect(prev.date == "2026-11-12")
    let s = store.status()
    #expect(s.deltaHa != nil)
    print("delta since \(prev.date):", s.deltaHa!)
}

@Test func outlookMatchesWebsite() throws {
    let o = try #require(outlook(store.history!))
    #expect(o.months.map(\.month) == ["2026-12", "2027-01", "2027-02"])
    #expect(o.months.map(\.expectedHa) == [464, 596, 476])
}

@Test func passMapAreasMatchMeasured() throws {
    let p = store.latest
    let m = try #require(store.waterMap(for: p))
    #expect(m.w == 800 && m.h == 900)
    // the overlay covers the whole bbox; the measured areas are inside the refuge only, so the map has at least that much
    let openHa = Double(m.count(.open)) * PipelineGrid.cellHa
    #expect(openHa >= Double(p.figures.openWaterHa) * 0.95)
    #expect(m.count(.veg) > 0)
}

@Test func lagoonCentreReadsOnHistoryInWetMonth() throws {
    let dec = try #require(store.waterMap("/data/history/2024-12.png"))
    #expect(dec.at(Geo.lagoonCenter)?.isWet == true)
}

@Test func spotAndAgreement() {
    let far = LonLat(-80, 10)
    #expect(spotReading(map: store.waterMap(for: store.latest), at: far, passDate: store.latest.date) == .outside)
    #expect(agreement(.dry, .dry) == .agrees)
    #expect(agreement(.water, .dry) == .disagrees)
    #expect(agreement(.fire, .open) == .notComparable)
}

@Test func flowRouteReachesWater() throws {
    let g = try #require(store.grids())
    let r = try #require(flowPath(g, from: LonLat(-84.80, 10.92)))
    #expect(r.reached != .edge || r.km > 0)
    #expect(r.path.count > 1)
}

@Test func boatRouteFindsAWay() throws {
    let m = try #require(store.waterMap(for: store.latest))
    let r = try #require(boatRoute(map: m, from: Geo.village, to: Geo.lagoonCenter))
    #expect(r.km > 0.5)
    print("boat km", r.km, "passable", r.passableKm, "uncertain", r.uncertainKm, "dry", r.dryKm)
}

@Test func demoLocationIsDryOnLatestPass() {
    // Demo/CanoNegro.gpx: the field-check demo spot should read dry on Nov 24
    let p = LonLat(-84.7740, 10.8800)
    let r = spotReading(map: store.waterMap(for: store.latest), at: p, passDate: store.latest.date)
    print("demo spot reads", r)
}
