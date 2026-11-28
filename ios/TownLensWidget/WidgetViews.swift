import SwiftUI
import TownLensKit
import WidgetKit

struct StatusEntry: TimelineEntry {
    let date: Date
    let status: Status?
}

struct StatusWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: StatusEntry
    var forcedFamily: WidgetFamily?
    let lang = Lang.system

    var body: some View {
        if let s = entry.status {
            switch forcedFamily ?? family {
            case .accessoryInline: Text("Caño Negro \(pctText(s))")
            case .accessoryCircular: circular(s)
            case .accessoryRectangular: rectangular(s)
            case .systemMedium: medium(s)
            default: small(s)
            }
        } else {
            Text("Town Lens").font(Typo.serif(16, italic: true))
        }
    }

    func pctText(_ s: Status) -> String {
        let p = s.figures.pctVsNormal
        return "\(p > 0 ? "+" : p < 0 ? "−" : "")\(abs(p))%"
    }

    func tone(_ s: Status) -> Color { s.figures.verdict == .drier ? Ink.dry : s.figures.verdict == .wetter ? Ink.waterInk : Ink.bone }

    func verdict(_ s: Status) -> String {
        switch s.figures.verdict {
        case .drier: lang == .es ? "más seco de lo normal" : "drier than normal"
        case .wetter: lang == .es ? "más agua de lo normal" : "wetter than normal"
        case .normal: lang == .es ? "dentro de lo normal" : "within normal"
        }
    }

    func small(_ s: Status) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Caño Negro").font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
            Spacer(minLength: 0)
            Text(pctText(s)).font(Typo.serif(50)).kerning(-1.5).foregroundStyle(tone(s)).minimumScaleFactor(0.6).lineLimit(1)
            Text(verdict(s)).font(Typo.serif(14)).foregroundStyle(Ink.bone).lineLimit(2)
            Text("NISAR \(lang.date(s.pass.date, year: false))").font(Typo.mono(10)).foregroundStyle(Ink.faint).padding(.top, 3)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    func medium(_ s: Status) -> some View {
        HStack(spacing: 14) {
            small(s)
            VStack(alignment: .leading, spacing: 4) {
                Bars(recent: s.recent).frame(maxHeight: .infinity)
                if let d = s.deltaHa, let p = s.previous {
                    Text("\(lang.signed(d)) ha \(lang == .es ? "desde" : "since") \(lang.date(p.date, year: false))")
                        .font(Typo.mono(10.5)).foregroundStyle(d < 0 ? Ink.dry : Ink.waterInk)
                }
            }
        }
    }

    func rectangular(_ s: Status) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("Caño Negro").font(Typo.serif(14, italic: true))
                Text(pctText(s)).font(Typo.serif(17))
            }
            Text("\(verdict(s)), \(lang.date(s.pass.date, year: false))").font(Typo.serif(12.5)).lineLimit(1)
            Bars(recent: s.recent, mono: true).frame(height: 14)
        }
        .widgetAccentable()
    }

    func circular(_ s: Status) -> some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Text(pctText(s)).font(Typo.serif(15)).minimumScaleFactor(0.6)
                Image(systemName: "drop").font(.system(size: 9))
            }
        }
    }
}

/// The last passes as bars: blue, ochre when below normal.
struct Bars: View {
    let recent: [Figures]
    var mono = false
    var body: some View {
        GeometryReader { g in
            let maxHa = Double(recent.map { max($0.compareHa, $0.normalHighHa) }.max() ?? 1)
            HStack(alignment: .bottom, spacing: mono ? 2 : 6) {
                ForEach(Array(recent.enumerated()), id: \.offset) { i, f in
                    Rectangle()
                        .fill(mono ? Color.primary.opacity(i == recent.count - 1 ? 1 : 0.55) : (f.compareHa < f.normalLowHa ? Ink.dry : Ink.water))
                        .frame(width: mono ? nil : (i == recent.count - 1 ? 5 : 3), height: max(2, g.size.height * Double(f.compareHa) / maxHa))
                }
            }
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
    }
}
