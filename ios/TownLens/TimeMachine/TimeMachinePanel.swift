import SwiftUI
import TownLensKit

/// The time machine (web/src/components/TimePanel.tsx): the selected date's numbers, a bar for every date,
/// play and drag to scrub, Water / Change / How often, and the outlook after the last month.
struct TimeMachinePanel: View {
    @Environment(\.lang) var lang
    @Bindable var tm: TimeMachine

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Segmented(items: [(TimeFrame.Source.month, L.monthly.in(lang)), (.pass, L.radarPasses.in(lang))], value: $tm.source, size: 15)
                .padding(.horizontal, 20)
            if let o = tm.outlookIndex, let ol = tm.outlook, ol.months.indices.contains(o) {
                outlookReadout(ol, ol.months[o])
            } else if let f = tm.frame {
                readout(f)
            }
            bars
            HStack(spacing: 0) {
                Button { tm.playing.toggle() } label: {
                    Image(systemName: tm.playing ? "pause" : "play")
                        .font(.system(size: 15, weight: .light))
                        .frame(width: 40, height: 32)
                        .overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityLabel((tm.playing ? L.pause : L.play).in(lang))
                Spacer(minLength: 12)
                Segmented(items: [(TimeMachine.Show.water, L.showWater.in(lang)), (.change, L.showChange.in(lang)), (.often, L.showOften.in(lang))],
                          value: $tm.show, size: 14)
            }
            .padding(.horizontal, 20)
            .padding(.top, 10)
            legend
                .padding(.horizontal, 20)
                .padding(.top, 8)
        }
        .padding(.top, 14)
        .padding(.bottom, 12)
    }

    func readout(_ f: TimeFrame) -> some View {
        let below = f.belowNormal
        let tone = below ? Ink.dry : Ink.waterInk
        return VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline) {
                Text(f.source == .month ? lang.monthName(f.label) : lang.date(f.label))
                    .font(Typo.serif(17, italic: true))
                if f.sample { SampleLabel() }
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(lang.num(f.ha))
                    .font(Typo.serif(44))
                    .kerning(-1)
                    .contentTransition(.numericText(value: Double(f.ha)))
                    .animation(.settle, value: f.id)
                Text("ha").font(Typo.serif(21, italic: true))
                Spacer()
                if tm.show == .change, let c = tm.change {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("+\(lang.num(c.gainedHa)) ha").font(Typo.mono(12.5)).foregroundStyle(Ink.waterInk)
                        Text("−\(lang.num(c.lostHa)) ha").font(Typo.mono(12.5)).foregroundStyle(Ink.dry)
                    }
                }
            }
            .foregroundStyle(tone)
            Group {
                Text(L.ofOpenWater.in(lang)) + Text(f.vegHa.map { L.plusVeg(lang, ["ha": lang.num($0)]) } ?? "")
            }
            .font(Typo.serif(15.5))
            .foregroundStyle(Ink.muted)
            if let n = f.normal, let v = f.vsNormal {
                (Text(lang.pct(v)).foregroundStyle(below ? Ink.dry : Ink.bone) +
                    Text(" \(L.againstNormal.in(lang)) (\(lang.num(n.lowHa))–\(lang.num(n.highHa)) ha)").foregroundStyle(Ink.muted))
                    .font(Typo.serif(15.5))
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 10)
        .frame(height: 122, alignment: .top)
    }

    func outlookReadout(_ ol: Outlook, _ m: OutlookMonth) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(L.outlook.in(lang)), \(lang.monthName(m.month))").font(Typo.serif(17, italic: true))
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("~\(lang.num(m.expectedHa))").font(Typo.serif(44)).kerning(-1)
                Text("ha").font(Typo.serif(21, italic: true))
                Text(L.outlookExpected.in(lang)).font(Typo.serif(15.5, italic: true)).foregroundStyle(Ink.muted)
            }
            Text("\(lang.num(m.lowHa))–\(lang.num(m.highHa)) ha. \(L.usual.in(lang)) \(lang.num(m.normalHa)) ha")
                .font(Typo.serif(15.5)).foregroundStyle(Ink.muted)
            Text(L.outlookNote.in(lang)).font(Typo.serif(13, italic: true)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 20)
        .padding(.top, 10)
        .frame(height: 122, alignment: .top)
    }

    var bars: some View {
        let frames = tm.frames
        let ol = tm.source == .month ? (tm.outlook?.months ?? []) : []
        let maxHa = Double(max(1, (frames.map { max($0.compareHa, $0.normal?.highHa ?? 0) } + ol.map(\.highHa)).max() ?? 1))
        let H: CGFloat = 70
        let colW: CGFloat = tm.source == .month ? 10 : 11
        return VStack(spacing: 0) {
            Hairline().padding(.top, 8)
            // every bar fits the phone's width, so dragging across them scrubs
                    HStack(alignment: .bottom, spacing: 2) {
                        ForEach(Array(frames.enumerated()), id: \.element.id) { i, f in
                            let sel = i == tm.index && tm.outlookIndex == nil
                            let tick = tm.source == .month ? (f.label.hasSuffix("-01") || i == 0) : (i == 0 || frames[i - 1].label.prefix(7) != f.label.prefix(7))
                            VStack(spacing: 3) {
                                ZStack(alignment: .bottom) {
                                    if let n = f.normal {
                                        Rectangle().fill(Ink.hairlineStrong).frame(width: colW, height: 1).offset(y: -CGFloat(Double(n.lowHa) / maxHa) * H)
                                        Rectangle().fill(Ink.hairlineStrong).frame(width: colW, height: 1).offset(y: -CGFloat(Double(n.highHa) / maxHa) * H)
                                    }
                                    Rectangle().fill(f.belowNormal ? Ink.dry : Ink.water)
                                        .frame(width: sel ? 6 : 3, height: max(2, CGFloat(Double(f.compareHa) / maxHa) * H))
                                }
                                .frame(width: colW, height: H, alignment: .bottom)
                                .background(sel ? Ink.selected : .clear)
                                Text(tick ? (tm.source == .month && f.label.hasSuffix("-01") ? String(f.label.prefix(4)) : lang.monthName(f.label, short: true)) : " ")
                                    .font(Typo.serif(11, italic: true)).foregroundStyle(Ink.faint)
                                    .fixedSize().frame(width: colW, alignment: .leading)
                            }
                            .contentShape(Rectangle())
                            .onTapGesture { tm.playing = false; tm.outlookIndex = nil; tm.index = i }
                            .id(f.id)
                        }
                        ForEach(Array(ol.enumerated()), id: \.offset) { k, m in
                            let sel = tm.outlookIndex == k
                            VStack(spacing: 3) {
                                ZStack(alignment: .bottom) {
                                    // the range as an outlined bar, the expected value as a tick
                                    Rectangle().stroke(Ink.muted, lineWidth: 1)
                                        .frame(width: 7, height: max(2, CGFloat(Double(m.highHa - m.lowHa) / maxHa) * H))
                                        .offset(y: -CGFloat(Double(m.lowHa) / maxHa) * H)
                                    Rectangle().fill(Ink.bone).frame(width: 8, height: 1.5)
                                        .offset(y: -CGFloat(Double(m.expectedHa) / maxHa) * H)
                                }
                                .frame(width: colW + 4, height: H, alignment: .bottom)
                                .background(sel ? Ink.selected : .clear)
                                Text(k == 0 ? L.outlook.in(lang).prefix(5) + "." : " ")
                                    .font(Typo.serif(11, italic: true)).foregroundStyle(Ink.faint)
                                    .fixedSize().frame(width: colW + 4, alignment: .leading)
                            }
                            .contentShape(Rectangle())
                            .onTapGesture { tm.playing = false; tm.outlookIndex = k }
                            .id("ol-\(k)")
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 0).onChanged { g in
                        let i = Int((g.location.x - 20) / (colW + 2))
                        if i >= 0 && i < frames.count { tm.playing = false; tm.outlookIndex = nil; tm.index = i }
                        else if i >= frames.count && i - frames.count < ol.count { tm.outlookIndex = i - frames.count }
                    })
        }
    }

    @ViewBuilder var legend: some View {
        HStack(spacing: 12) {
            switch tm.show {
            case .water:
                HStack(spacing: 5) { Swatch(kind: .open, size: 10); Text(L.openWater.in(lang)) }
                if tm.source == .pass { HStack(spacing: 5) { Swatch(kind: .veg, size: 10); Text(L.vegWater.in(lang)) } }
            case .change:
                HStack(spacing: 5) { Swatch(kind: .open, size: 10); Text(L.changeGained.in(lang)) }
                HStack(spacing: 5) { Swatch(kind: .dry, size: 10); Text(L.changeLost.in(lang)) }
            case .often:
                Text(L.oftenNote.in(lang))
            }
            Spacer(minLength: 0)
        }
        .font(Typo.serif(13, italic: true))
        .foregroundStyle(Ink.muted)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
}
