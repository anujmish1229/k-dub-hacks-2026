import Foundation
import Testing
@testable import TownLensKit

// Bad or unexpected data must degrade (nil, 0, a skipped map), never crash the app.

private func meta(width: Int = 4, height: Int = 3, bounds: [Double] = [-84.85, 10.79, -84.69, 10.97]) -> ModelMeta {
    ModelMeta(width: width, height: height, bounds: bounds, cellDeg: 0.0002, elevationScale: 0.1, minM: 0, maxM: 1,
              lagoonSurfaceM: 0, maxEstimatedDepthM: 0, sources: [])
}

@Test func gridsAcceptExactSizes() throws {
    let e = Data([0x10, 0x27] + [UInt8](repeating: 0, count: 22)) // first cell 10000 × 0.1 = 1000 m
    let g = try #require(Grids(meta: meta(), elevation: e, occurrence: Data(count: 12)))
    #expect(g.elev.count == 12 && g.occ.count == 12)
    #expect(abs(g.elev[0] - 1000) < 0.01)
}

@Test func gridsRejectShortOrLongFiles() {
    #expect(Grids(meta: meta(), elevation: Data(count: 23), occurrence: Data(count: 12)) == nil, "truncated elevation")
    #expect(Grids(meta: meta(), elevation: Data(count: 24), occurrence: Data(count: 11)) == nil, "truncated occurrence")
    #expect(Grids(meta: meta(), elevation: Data(count: 26), occurrence: Data(count: 12)) == nil, "elevation for another size")
}

@Test func gridsRejectBadMetadata() {
    #expect(Grids(meta: meta(bounds: [1, 2, 3]), elevation: Data(count: 24), occurrence: Data(count: 12)) == nil)
    #expect(Grids(meta: meta(width: 0), elevation: Data(), occurrence: Data()) == nil)
    #expect(Grids(meta: meta(bounds: [.nan, 0, 1, 1]), elevation: Data(count: 24), occurrence: Data(count: 12)) == nil)
}

@Test func waterMapPadsOrCutsCells() {
    #expect(WaterMap(w: 3, h: 2, cls: [.open]).cls.count == 6)
    #expect(WaterMap(w: 1, h: 1, cls: [.open, .veg, .veg]).cls == [.open])
}

@Test func changeBetweenMapsOfDifferentSizes() {
    let small = WaterMap(w: 2, h: 2, cls: [.open, .none, .none, .open])
    let big = WaterMap(w: 4, h: 4, cls: [WaterClass](repeating: .open, count: 16))
    let c = change(before: small, after: big)
    #expect(c.w == 4 && c.h == 4 && c.cells.count == 16)
    #expect(c.cells.filter { $0 == .same }.count == 8)
    #expect(c.cells.filter { $0 == .gained }.count == 8)
    let back = change(before: big, after: small) // smaller after: no out-of-range read
    #expect(back.cells.count == 4)
}

@Test func howOftenWithMixedSizes() {
    let a = WaterMap(w: 2, h: 1, cls: [.open, .none])
    let b = WaterMap(w: 4, h: 2, cls: [WaterClass](repeating: .open, count: 8))
    let o = howOften([a, b])
    #expect(o.w == 2 && o.h == 1 && o.share == [1, 0.5])
    #expect(howOften([]).share.isEmpty)
}

@Test func zeroNormalDoesNotTrap() {
    let f = Figures(isSample: true, openWaterHa: 10, vegWaterHa: 0, compareHa: 10, normalHa: 0, normalLowHa: 0, normalHighHa: 0,
                    f1: nil, overlay: nil, comparesOpenOnly: false)
    #expect(f.pctVsNormal == 0 && f.lowPct == 0 && f.highPct == 0)
    #expect(f.verdict == .normal)
}

@Test func jsRoundHandlesNonFinite() {
    #expect(jsRound(.nan) == 0)
    #expect(jsRound(.infinity) == 0)
    #expect(jsRound(-.infinity) == 0)
    #expect(jsRound(2.5) == 3 && jsRound(-2.5) == -2) // still JavaScript's Math.round
}

@Test func outlookSkipsMalformedMonths() {
    let n = MonthNormal(lowHa: 1, medianHa: 2, highHa: 3, dates: 1)
    func history(_ month: String) -> History {
        History(source: "test", frames: [HistoryFrame(month: month, date: month, openWaterHa: 2, coverage: 1, png: "")],
                normal: ["1": n, "13": n])
    }
    #expect(outlook(history("abcd-01")) == nil, "no year")
    #expect(outlook(history("2026-13")) == nil, "month out of range")
    #expect(outlook(history("2026-01")) != nil)
}

@Test func monthFramesSurviveMalformedMonth() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("tl-month-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    try FileManager.default.copyItem(at: dataRoot.appendingPathComponent("passes.json"), to: dir.appendingPathComponent("passes.json"))
    let h = History(source: "t", frames: [HistoryFrame(month: "2026-xx", date: "", openWaterHa: 1, coverage: 1, png: "")],
                    normal: ["11": MonthNormal(lowHa: 1, medianHa: 2, highHa: 3, dates: 1)])
    try JSONEncoder().encode(h).write(to: dir.appendingPathComponent("history.json"))
    let frames = try DataStore(root: dir).monthFrames
    #expect(frames.count == 1 && frames[0].normal == nil)
}

@Test func emptySnapshotIsRefused() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("tl-empty-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    try Data("[]".utf8).write(to: dir.appendingPathComponent("passes.json"))
    #expect(throws: DataStore.LoadError.noPasses) { try DataStore(root: dir) }
}

@Test func bundledGridsMatchTheirMetadata() throws {
    let g = try #require(store.grids(), "the bundled model files must pass the size check")
    #expect(g.elev.count == g.w * g.h && g.occ.count == g.w * g.h)
}
