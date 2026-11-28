import SwiftUI
import TownLensKit
import WidgetKit

struct StatusEntry: TimelineEntry {
    let date: Date
    let status: Status?
}

/// The widget as a small refuge panel: green band, the plain sentence, the recent photos as bars.
struct StatusWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: StatusEntry
    var forcedFamily: WidgetFamily?
    let lang = Lang.system

    var body: some View {
        if let s = entry.status {
            switch forcedFamily ?? family {
            case .accessoryInline: Text("Caño Negro: \(short(s))")
            case .accessoryCircular: circular(s)
            case .accessoryRectangular: rectangular(s)
            case .systemMedium: medium(s)
            default: small(s)
            }
        } else {
            Text("Town Lens").font(Typo.panel(16))
        }
    }

    var store: TownLensKit.DataStore? {
        Bundle.main.url(forResource: "Data", withExtension: nil).flatMap { try? TownLensKit.DataStore(root: $0) }
    }

    func sentence(_ s: Status) -> String {
        guard let store else { return short(s) }
        return Plain(store: store, pass: s.pass, boat: nil, lang: lang).sentence
    }

    /** "la mitad de lo normal" style, for the tight families */
    func short(_ s: Status) -> String {
        let r = Double(s.figures.compareHa) / Double(max(1, s.figures.normalHa))
        switch r {
        case ..<0.42: return lang == .es ? "mucho menos agua de lo normal" : "much less water than normal"
        case ..<0.6: return lang == .es ? "la mitad del agua normal" : "half its normal water"
        case ..<0.85: return lang == .es ? "menos agua de lo normal" : "less water than normal"
        case ...1.15: return lang == .es ? "agua normal" : "normal water"
        default: return lang == .es ? "más agua de lo normal" : "more water than normal"
        }
    }

    var tone: (Status) -> Color { { $0.figures.verdict == .drier ? Pal.dry : $0.figures.verdict == .wetter ? Pal.waterInk : Pal.ink } }

    func band(_ s: Status) -> some View {
        HStack(spacing: 6) {
            Image(systemName: "water.waves").font(.caption.weight(.bold))
            Text("Caño Negro").font(Typo.panel(13))
            Spacer(minLength: 0)
            Text(lang.date(s.pass.date, year: false)).font(.caption2.weight(.semibold))
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Pal.green, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
    }

    func small(_ s: Status) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            band(s)
            Text(sentence(s))
                .font(Typo.panel(15))
                .foregroundStyle(Pal.ink)
                .minimumScaleFactor(0.7)
                .frame(maxHeight: .infinity, alignment: .topLeading)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    func medium(_ s: Status) -> some View {
        HStack(alignment: .top, spacing: 14) {
            small(s)
            VStack(alignment: .leading, spacing: 4) {
                Bars(recent: s.recent).frame(maxHeight: .infinity)
                if let d = s.deltaHa, let p = s.previous {
                    Label(d < 0 ? (lang == .es ? "Bajó desde el \(lang.date(p.date, year: false))" : "Down since \(lang.date(p.date, year: false))")
                                : (lang == .es ? "Subió desde el \(lang.date(p.date, year: false))" : "Up since \(lang.date(p.date, year: false))"),
                          systemImage: d < 0 ? "arrow.down.right" : "arrow.up.right")
                        .font(.caption2.weight(.semibold)).foregroundStyle(d < 0 ? Pal.dry : Pal.waterInk)
                }
            }
            .frame(width: 120)
        }
    }

    func rectangular(_ s: Status) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("Caño Negro").font(Typo.panel(14))
            Text(short(s).prefix(1).uppercased() + short(s).dropFirst()).font(.system(size: 13)).lineLimit(2)
            Bars(recent: s.recent, mono: true).frame(height: 12)
        }
        .widgetAccentable()
    }

    func circular(_ s: Status) -> some View {
        let p = s.figures.pctVsNormal
        return ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Image(systemName: "water.waves").font(.system(size: 11, weight: .bold))
                Text("\(p > 0 ? "+" : p < 0 ? "−" : "")\(abs(p))%").font(Typo.panel(14)).minimumScaleFactor(0.6)
            }
        }
    }
}

/// The last photos as bars: blue, terracotta when below normal.
struct Bars: View {
    let recent: [Figures]
    var mono = false
    var body: some View {
        GeometryReader { g in
            let maxHa = Double(recent.map { max($0.compareHa, $0.normalHighHa) }.max() ?? 1)
            HStack(alignment: .bottom, spacing: mono ? 2 : 5) {
                ForEach(Array(recent.enumerated()), id: \.offset) { i, f in
                    RoundedRectangle(cornerRadius: 1)
                        .fill(mono ? Color.primary.opacity(i == recent.count - 1 ? 1 : 0.55) : (f.compareHa < f.normalLowHa ? Pal.dry : Pal.water))
                        .frame(width: mono ? nil : (i == recent.count - 1 ? 6 : 4), height: max(2, g.size.height * Double(f.compareHa) / maxHa))
                }
            }
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
    }
}
