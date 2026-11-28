import CoreGraphics
import Observation
import SwiftUI
import TownLensKit

/// The time machine's state: which frames, which one, and the water / change / how-often image for it.
@MainActor
@Observable
final class TimeMachine {
    enum Show: Hashable { case water, change, often }

    let store: DataStore
    let months: [TimeFrame]
    let passes: [TimeFrame]
    let outlook: Outlook?

    var source: TimeFrame.Source = .pass { didSet { if source != oldValue { index = frames.count - 1; outlookIndex = nil; refresh() } } }
    var index: Int = 0 { didSet { if index != oldValue { refresh() } } }
    var show: Show = .water { didSet { if show != oldValue { refresh() } } }
    /** an outlook month is selected (months only); the map keeps the last real frame */
    var outlookIndex: Int?
    var playing = false {
        didSet {
            // only a false → true change starts playback, so setting true twice can't run two loops
            if playing && !oldValue { play() }
            if !playing { playTask?.cancel(); playTask = nil }
        }
    }
    private var playTask: Task<Void, Never>?

    private(set) var image: CGImage?
    private(set) var change: ChangeMap?
    private var cache: [String: CGImage] = [:]
    private var oftenCache: [TimeFrame.Source: CGImage] = [:]
    private var task: Task<Void, Never>?

    init(store: DataStore) {
        self.store = store
        months = store.monthFrames
        passes = store.passFrames
        outlook = store.history.flatMap(TownLensKit.outlook)
        index = passes.count - 1
        refresh()
    }

    var frames: [TimeFrame] { source == .month ? months : passes }
    var frame: TimeFrame? { frames.indices.contains(index) ? frames[index] : nil }

    /** the water map for the selected frame (for "Is there water here?") */
    var map: WaterMap? { frame?.png.flatMap { store.waterMap($0) } }

    func select(pass i: Int) {
        if source != .pass { source = .pass }
        index = i
    }

    private func refresh() {
        guard let f = frame, let png = f.png else { image = nil; change = nil; return }
        let store = self.store
        let show = self.show
        let src = source
        let prev = index > 0 ? frames[index - 1].png : nil
        let all = frames.compactMap(\.png)
        let key = "\(show)-\(png)"
        if show == .often, let img = oftenCache[src] { image = img; change = nil; return }
        if show == .water, let img = cache[key] { image = img; change = nil; return }
        task?.cancel()
        task = Task.detached(priority: .userInitiated) { [weak self] in
            var img: CGImage?
            var ch: ChangeMap?
            switch show {
            case .water:
                if let m = store.waterMap(png) { img = WaterImages.water(m) }
            case .change:
                if let prev, let a = store.waterMap(prev), let b = store.waterMap(png) {
                    let c = TownLensKit.change(before: a, after: b)
                    ch = c
                    img = WaterImages.change(c)
                } else if let m = store.waterMap(png) { img = WaterImages.water(m) }
            case .often:
                let maps = all.compactMap { store.waterMap($0) }
                let o = howOften(maps)
                img = WaterImages.often(w: o.w, h: o.h, share: o.share)
            }
            if Task.isCancelled { return }
            let outImg = img, outCh = ch
            await self?.apply(outImg, outCh, show: show, key: key, src: src)
        }
    }

    private func apply(_ img: CGImage?, _ ch: ChangeMap?, show: Show, key: String, src: TimeFrame.Source) {
        image = img
        change = ch
        if show == .water, let img { cache[key] = img }
        if show == .often, let img { oftenCache[src] = img }
    }

    /// Pre-decode every frame so playback is smooth.
    func warm() {
        let store = self.store
        let pngs = (months + passes).compactMap(\.png)
        Task.detached(priority: .utility) {
            for p in pngs { _ = store.waterMap(p) }
        }
    }

    private func play() {
        if index >= frames.count - 1 { index = 0 }
        outlookIndex = nil
        playTask?.cancel()
        playTask = Task { @MainActor in
            while playing && !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(source == .month ? 650 : 450))
                guard playing, !Task.isCancelled else { break }
                if index >= frames.count - 1 { playing = false; break }
                index += 1
            }
        }
    }
}
