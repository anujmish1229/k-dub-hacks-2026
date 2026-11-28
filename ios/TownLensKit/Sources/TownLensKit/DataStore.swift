import Foundation

/// Loads the bundled data snapshot (copied from the website by scripts/sync-data.sh).
/// Paths inside the JSON look like "/data/passes/2026-11-24-105.png"; they resolve against `root`.
public final class DataStore: @unchecked Sendable {
    public let root: URL
    public let passes: [Pass]
    public let history: History?
    public let jrc: JRCStats?

    private var mapCache: [String: WaterMap] = [:]
    private var gridsCache: Grids?
    private let lock = NSLock()

    public enum LoadError: Error, Equatable { case noPasses }

    public init(root: URL) throws {
        self.root = root
        let dec = JSONDecoder()
        passes = try dec.decode([Pass].self, from: Data(contentsOf: root.appendingPathComponent("passes.json")))
            .sorted { ($0.date, $0.time) < ($1.date, $1.time) }
        // every screen shows the newest pass, so a snapshot without one is unusable
        guard !passes.isEmpty else { throw LoadError.noPasses }
        history = try? dec.decode(History.self, from: Data(contentsOf: root.appendingPathComponent("history.json")))
        jrc = try? dec.decode(JRCStats.self, from: Data(contentsOf: root.appendingPathComponent("jrc.json")))
    }

    /** never traps: init refuses a snapshot with no passes */
    public var latest: Pass { passes[passes.count - 1] }

    /// Previous pass on the same track: only same-track pairs are compared.
    public func previousSameTrack(_ p: Pass) -> Pass? {
        passes.reversed().first { $0.track == p.track && $0.date < p.date }
    }

    public func url(_ webPath: String) -> URL {
        let rel = webPath.hasPrefix("/data/") ? String(webPath.dropFirst(6)) : webPath
        return root.appendingPathComponent(rel)
    }

    public func waterMap(_ webPath: String) -> WaterMap? {
        lock.lock(); defer { lock.unlock() }
        if let m = mapCache[webPath] { return m }
        guard let m = WaterMap(pngURL: url(webPath)) else { return nil }
        mapCache[webPath] = m
        return m
    }

    public func waterMap(for p: Pass) -> WaterMap? {
        guard let o = p.figures.overlay else { return nil }
        return waterMap(o)
    }

    public func grids() -> Grids? {
        lock.lock(); defer { lock.unlock() }
        if let g = gridsCache { return g }
        let dir = root.appendingPathComponent("model")
        guard let meta = try? JSONDecoder().decode(ModelMeta.self, from: Data(contentsOf: dir.appendingPathComponent("meta.json"))),
              let e = try? Data(contentsOf: dir.appendingPathComponent("elevation.bin")),
              let o = try? Data(contentsOf: dir.appendingPathComponent("occurrence.bin")),
              let g = Grids(meta: meta, elevation: e, occurrence: o) else { return nil }
        gridsCache = g
        return g
    }

    /// A short summary for the widget, the alert and Siri.
    public func status(of p: Pass? = nil) -> Status {
        let p = p ?? latest
        let f = p.figures
        let prev = previousSameTrack(p)
        let recent = passes.filter { $0.date <= p.date }.suffix(12).map { $0.figures }
        return Status(pass: p, figures: f, previous: prev, deltaHa: prev.map { f.totalHa - $0.figures.totalHa }, recent: Array(recent))
    }
}

public struct Status: Sendable {
    public let pass: Pass
    public let figures: Figures
    public let previous: Pass?
    /** total water (open + under vegetation) change since the previous same-track pass */
    public let deltaHa: Int?
    public let recent: [Figures]
}
