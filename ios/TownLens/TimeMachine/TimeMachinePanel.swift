import SwiftUI
import TownLensKit

/// The time machine: a bar for every date, play or drag to scrub, and the outlook after the last month.
struct TimeMachinePanel: View {
    @Environment(\.lang) var lang
    @Bindable var tm: TimeMachine
    var onClose: () -> Void = {}

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text(L.timeMachine.in(lang)).font(Typo.headline)
                    Spacer()
                    Button(L.close.in(lang), action: onClose).buttonStyle(QuietButtonStyle())
                }
                Picker("", selection: $tm.source) {
                    Text(L.monthly.in(lang)).tag(TimeFrame.Source.month)
                    Text(L.radarPasses.in(lang)).tag(TimeFrame.Source.pass)
                }
                .pickerStyle(.segmented)

                if let o = tm.outlookIndex, let ol = tm.outlook, ol.months.indices.contains(o) {
                    outlookReadout(ol.months[o])
                } else if let f = tm.frame {
                    readout(f)
                }
                bars
                Button { tm.playing.toggle() } label: {
                    Label((tm.playing ? L.pause : L.play).in(lang), systemImage: tm.playing ? "pause.fill" : "play.fill")
                        .frame(maxWidth: .infinity)
                        .transaction { $0.animation = nil }
                }
                .buttonStyle(OutlineButtonStyle())
                Picker("", selection: $tm.show) {
                    Text(L.showWater.in(lang)).tag(TimeMachine.Show.water)
                    Text(L.showChange.in(lang)).tag(TimeMachine.Show.change)
                    Text(L.showOften.in(lang)).tag(TimeMachine.Show.often)
                }
                .pickerStyle(.segmented)
                legend
            }
            .padding(20)
        }
    }

    func readout(_ f: TimeFrame) -> some View {
        let below = f.belowNormal
        return VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(f.source == .month ? lang.monthName(f.label) : lang.longDate(f.label)).font(.headline)
                if f.sample { SampleLabel() }
            }
            if let v = f.vsNormal {
                Text(sentence(v)).font(Typo.panel(22)).foregroundStyle(below ? Pal.dry : Pal.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .contentTransition(.opacity)
                    .animation(.settle, value: f.id)
            }
            DetailsDisclosure {
                Text("\(lang.num(f.ha)) ha \(L.ofOpenWater.in(lang))")
                if let n = f.normal { Text("\(L.normalRange.in(lang)): \(lang.num(n.lowHa))–\(lang.num(n.highHa)) ha") }
                if tm.show == .change, let c = tm.change {
                    Text("\(L.changeGained.in(lang)): +\(lang.num(c.gainedHa)) ha. \(L.changeLost.in(lang)): −\(lang.num(c.lostHa)) ha")
                }
            }
        }
        .frame(minHeight: 96, alignment: .top)
    }

    /// The same plain wording as the Today screen.
    func sentence(_ v: Double) -> String {
        let r = v + 1
        switch r {
        case ..<0.42: return lang == .es ? "Mucho menos agua de lo normal" : "Much less water than normal"
        case ..<0.85: return lang == .es ? "Menos agua de lo normal" : "Less water than normal"
        case ...1.15: return lang == .es ? "Agua normal para el mes" : "Normal water for the month"
        default: return lang == .es ? "Más agua de lo normal" : "More water than normal"
        }
    }

    func outlookReadout(_ m: OutlookMonth) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(L.outlook.in(lang)), \(lang.monthName(m.month))").font(.headline)
            Text(m.expectedHa < Int(Double(m.normalHa) * 0.85) ? (lang == .es ? "Probablemente menos agua de lo normal" : "Probably less water than normal")
                                                               : (lang == .es ? "Probablemente cerca de lo normal" : "Probably close to normal"))
                .font(Typo.panel(22))
            Text(L.notForecast.in(lang)).font(.subheadline).foregroundStyle(Pal.ink2)
            DetailsDisclosure {
                Text("~\(lang.num(m.expectedHa)) ha (\(lang.num(m.lowHa))–\(lang.num(m.highHa))). \(L.usual.in(lang)) \(lang.num(m.normalHa)) ha")
            }
        }
        .frame(minHeight: 96, alignment: .top)
    }

    var bars: some View {
        let frames = tm.frames
        let ol = tm.source == .month ? (tm.outlook?.months ?? []) : []
        let maxHa = Double(max(1, (frames.map { max($0.compareHa, $0.normal?.highHa ?? 0) } + ol.map(\.highHa)).max() ?? 1))
        let H: CGFloat = 70
        let colW: CGFloat = tm.source == .month ? 10 : 11
        // every bar fits the phone's width, so dragging across them scrubs
        return HStack(alignment: .bottom, spacing: 2) {
            ForEach(Array(frames.enumerated()), id: \.element.id) { i, f in
                let sel = i == tm.index && tm.outlookIndex == nil
                let tick = tm.source == .month ? (f.label.hasSuffix("-01") || i == 0) : (i == 0 || frames[i - 1].label.prefix(7) != f.label.prefix(7))
                VStack(spacing: 3) {
                    ZStack(alignment: .bottom) {
                        if let n = f.normal {
                            Rectangle().fill(Pal.ruleStrong).frame(width: colW, height: 1).offset(y: -CGFloat(Double(n.lowHa) / maxHa) * H)
                            Rectangle().fill(Pal.ruleStrong).frame(width: colW, height: 1).offset(y: -CGFloat(Double(n.highHa) / maxHa) * H)
                        }
                        RoundedRectangle(cornerRadius: 1).fill(f.belowNormal ? Pal.dry : Pal.water)
                            .frame(width: sel ? 6 : 3, height: max(2, CGFloat(Double(f.compareHa) / maxHa) * H))
                    }
                    .frame(width: colW, height: H, alignment: .bottom)
                    .background(sel ? Pal.greenWash : .clear, in: RoundedRectangle(cornerRadius: 2))
                    Text(tick ? (tm.source == .month && f.label.hasSuffix("-01") ? String(f.label.prefix(4)) : lang.monthName(f.label, short: true)) : " ")
                        .font(.caption2).foregroundStyle(Pal.ink3)
                        .fixedSize().frame(width: colW, alignment: .leading)
                }
            }
            ForEach(Array(ol.enumerated()), id: \.offset) { k, m in
                let sel = tm.outlookIndex == k
                VStack(spacing: 3) {
                    ZStack(alignment: .bottom) {
                        RoundedRectangle(cornerRadius: 1).stroke(Pal.ink3, style: StrokeStyle(lineWidth: 1, dash: [2, 2]))
                            .frame(width: 7, height: max(2, CGFloat(Double(m.highHa - m.lowHa) / maxHa) * H))
                            .offset(y: -CGFloat(Double(m.lowHa) / maxHa) * H)
                        Rectangle().fill(Pal.ink).frame(width: 9, height: 2)
                            .offset(y: -CGFloat(Double(m.expectedHa) / maxHa) * H)
                    }
                    .frame(width: colW + 4, height: H, alignment: .bottom)
                    .background(sel ? Pal.greenWash : .clear, in: RoundedRectangle(cornerRadius: 2))
                    Text(k == 0 ? "?" : " ").font(.caption2.weight(.bold)).foregroundStyle(Pal.ink3)
                        .fixedSize().frame(width: colW + 4, alignment: .leading)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 0).onChanged { g in
            let i = Int(g.location.x / (colW + 2))
            if i >= 0 && i < frames.count { tm.playing = false; tm.outlookIndex = nil; tm.index = i }
            else if i >= frames.count && i - frames.count < ol.count { tm.outlookIndex = i - frames.count }
        })
        .accessibilityElement()
        .accessibilityLabel(L.timeMachine.in(lang))
        .accessibilityValue(tm.frame.map { $0.source == .month ? lang.monthName($0.label) : lang.longDate($0.label) } ?? "")
        .accessibilityAdjustableAction { d in
            tm.playing = false
            tm.outlookIndex = nil
            tm.index = max(0, min(frames.count - 1, tm.index + (d == .increment ? 1 : -1)))
        }
    }

    @ViewBuilder var legend: some View {
        HStack(spacing: 12) {
            switch tm.show {
            case .water:
                HStack(spacing: 5) { Swatch(kind: .open, size: 12); Text(L.openWater.in(lang)) }
                if tm.source == .pass { HStack(spacing: 5) { Swatch(kind: .veg, size: 12); Text(L.vegWater.in(lang)) } }
            case .change:
                HStack(spacing: 5) { Swatch(kind: .open, size: 12); Text(L.changeGained.in(lang)) }
                HStack(spacing: 5) { Swatch(kind: .dry, size: 12); Text(L.changeLost.in(lang)) }
            case .often:
                Text(L.oftenNote.in(lang))
            }
            Spacer(minLength: 0)
        }
        .font(.footnote)
        .foregroundStyle(Pal.ink2)
    }
}
