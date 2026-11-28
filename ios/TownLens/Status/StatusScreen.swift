import AVFoundation
import SwiftUI
import TownLensKit

struct StatusScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var speaker = Speaker()

    var body: some View {
        @Bindable var model = model
        VStack(spacing: 0) {
            Header()
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    ActaCard(pass: model.pass)
                    Hairline()
                    VStack(spacing: 10) {
                        Button(L.report.in(lang)) { model.showReport = true }
                            .buttonStyle(PrimaryButtonStyle())
                        Button {
                            speaker.toggle(spokenSummary(model.store, model.pass, lang), lang: lang)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: speaker.speaking ? "stop" : "speaker.wave.2").font(.system(size: 14, weight: .light))
                                Text((speaker.speaking ? L.stopReading : L.readAloud).in(lang))
                            }
                            .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(OutlineButtonStyle())
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 16)
                    Hairline()
                    PassStrip(selection: $model.passIndex)
                    Hairline()
                    Text(L.footnote.in(lang))
                        .font(Typo.serif(14, italic: true))
                        .foregroundStyle(Ink.faint)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 14)
                }
            }
            .scrollIndicators(.hidden)
        }
        .onDisappear { speaker.stop() }
    }
}

/// The brand mark and the settings control.
struct Header: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    var trailing: AnyView? = nil

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center) {
                LensMark().frame(width: 22, height: 22)
                Text("Town Lens").font(Typo.serif(25, italic: true))
                Spacer()
                if let trailing { trailing }
                Button {
                    model.showSettings = true
                } label: {
                    Image(systemName: "gearshape").font(.system(size: 18, weight: .light)).padding(6)
                }
                .buttonStyle(.plain)
                .foregroundStyle(Ink.muted)
                .accessibilityLabel(L.settings.in(lang))
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 8)
            Hairline()
        }
        .background(Ink.ground)
    }
}

/// The mark from web/public/icon.svg: two rings and a water line.
struct LensMark: View {
    var body: some View {
        Canvas { ctx, s in
            let k = s.width / 512
            ctx.scaleBy(x: k, y: k)
            ctx.stroke(Path(ellipseIn: CGRect(x: 86, y: 86, width: 340, height: 340)), with: .color(Ink.bone), lineWidth: 26)
            ctx.stroke(Path(ellipseIn: CGRect(x: 174, y: 174, width: 164, height: 164)), with: .color(Ink.bone), lineWidth: 26)
            var w = Path()
            w.move(to: CGPoint(x: 106, y: 300))
            w.addCurve(to: CGPoint(x: 256, y: 300), control1: CGPoint(x: 156, y: 270), control2: CGPoint(x: 206, y: 270))
            w.addCurve(to: CGPoint(x: 406, y: 300), control1: CGPoint(x: 306, y: 330), control2: CGPoint(x: 356, y: 330))
            ctx.stroke(w, with: .color(Ink.water), style: StrokeStyle(lineWidth: 30, lineCap: .round))
        }
        .accessibilityHidden(true)
    }
}

/// The acta for the phone (web/src/components/Acta.tsx).
struct ActaCard: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    let pass: Pass
    @State private var details = false

    var body: some View {
        let f = pass.figures
        let pct = f.pctVsNormal
        let tone: Color = f.verdict == .drier ? Ink.dry : f.verdict == .wetter ? Ink.waterInk : Ink.bone
        let prev = model.store.previousSameTrack(pass)
        let flags = Flag.samples.filter { $0.firstSeen <= pass.date }

        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline) {
                    Text("\(L.record.in(lang)) \(pass.n)").font(Typo.title)
                    if f.isSample { SampleLabel() }
                    Spacer()
                    Text(lang.date(pass.date)).font(Typo.serif(15)).foregroundStyle(Ink.muted)
                }
                (Text("\(L.radarTrack.in(lang)) ") + Text(pass.code).font(Typo.mono(12.5)) +
                    Text(" \((pass.isAscending ? L.ascending : L.descending).in(lang)), \(pass.time) UTC"))
                    .font(Typo.serif(15))
                    .foregroundStyle(Ink.muted)
                    .padding(.top, 2)

                Text("\(pct > 0 ? "+" : pct < 0 ? "−" : "")\(abs(pct))%")
                    .font(Typo.display)
                    .kerning(-3.5)
                    .foregroundStyle(tone)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .padding(.top, 6)
                    .frame(height: 104, alignment: .bottom)
                    .contentTransition(.numericText(value: Double(pct)))
                    .animation(.settle, value: pass.id)
                    .accessibilityLabel("\(pct) %")
                Text((f.comparesOpenOnly ? L.vsNormalOpen : L.vsNormal).in(lang))
                    .font(Typo.serif(16))
                    .foregroundStyle(Ink.muted)
                Meter(pct: pct, low: f.lowPct, high: f.highPct).padding(.top, 10)
                Text(verdictText(f.verdict).in(lang))
                    .font(Typo.serif(18))
                    .padding(.top, 8)
            }
            .padding(.horizontal, 20)
            .padding(.top, 14)
            .padding(.bottom, 12)

            Hairline()
            VStack(spacing: 0) {
                LedgerRow(L.openWater.in(lang), "\(lang.num(f.openWaterHa)) ha")
                LedgerRow(L.vegWater.in(lang), "\(lang.num(f.vegWaterHa)) ha")
                LedgerRow(L.normalRange.in(lang), "\(lang.num(f.normalLowHa))–\(lang.num(f.normalHighHa)) ha")
                if let jrc = model.store.jrc { LedgerRow(L.jrcEver.in(lang), "\(lang.num(jrc.refuge.everWaterHa)) ha") }
                LedgerRow(key: L.validation.in(lang)) {
                    if let f1 = f.f1 { Text(String(format: "F1 %.2f", f1)) } else {
                        Text((f.isSample ? L.pending : L.noCheck).in(lang)).font(Typo.serif(14, italic: true)).foregroundStyle(Ink.muted)
                    }
                }
                if let prev {
                    let d = f.totalHa - prev.figures.totalHa
                    LedgerRow("\(L.sincePrev.in(lang)) (\(lang.date(prev.date, year: false)))", "\(lang.signed(d)) ha",
                              tone: d < 0 ? Ink.dry : Ink.waterInk)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 8)

            Hairline()
            VStack(alignment: .leading, spacing: 2) {
                if flags.isEmpty {
                    Text("\(L.flags.in(lang)): 0").font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
                } else {
                    ForEach(flags) { fl in
                        Button {
                            model.mapFocusFlag = fl.id
                            model.tab = .map
                        } label: {
                            HStack(alignment: .firstTextBaseline, spacing: 12) {
                                Text(fl.id).font(Typo.mono(12)).foregroundStyle(Ink.dry)
                                Text(L.flags.in(lang)).font(Typo.serif(16))
                                Spacer()
                                Text("\(fl.hectares) ha").font(Typo.mono(12.5)).foregroundStyle(Ink.muted)
                            }
                            .padding(.vertical, 2)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    Text(L.sampleFlag.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint).padding(.top, 3)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 10)

            Hairline()
            VStack(alignment: .leading, spacing: 0) {
                Button((details ? L.close : L.sourcesLimits).in(lang)) {
                    withAnimation(.settle) { details.toggle() }
                }
                .font(Typo.serif(15, italic: true))
                .underline()
                .buttonStyle(.plain)
                if details {
                    VStack(alignment: .leading, spacing: 10) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(L.sources.in(lang)).font(Typo.serif(14, italic: true)).foregroundStyle(Ink.muted)
                            Text(pass.id).font(Typo.recordSmall).foregroundStyle(Ink.faint)
                            Text("NASA ASF DAAC, \(pass.crid), \(pass.collection)").font(Typo.recordSmall).foregroundStyle(Ink.faint)
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(L.limits.in(lang)).font(Typo.serif(14, italic: true)).foregroundStyle(Ink.muted)
                            ForEach([L.limitDepth, L.limitDrain, L.limitGap, L.limitTruth], id: \.en) { Text($0.in(lang)).font(Typo.serif(15)) }
                        }
                    }
                    .padding(.top, 10)
                    .transition(.opacity)
                }
                Text(f.isSample ? "\(L.sampleBadge.in(lang)). \(L.sampleNote.in(lang))" : L.measuredNote.in(lang))
                    .font(Typo.serif(13.5, italic: true))
                    .foregroundStyle(Ink.faint)
                    .padding(.top, 10)
            }
            .padding(.horizontal, 20)
            .padding(.top, 8)
            .padding(.bottom, 14)
        }
    }

    func verdictText(_ v: Figures.Verdict) -> Tr {
        switch v {
        case .drier: L.verdictDrier
        case .normal: L.verdictNormal
        case .wetter: L.verdictWetter
        }
    }
}

/// Every pass as a column: water blue, ochre when below normal, set against the normal band.
struct PassStrip: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Binding var selection: Int

    var body: some View {
        let passes = model.store.passes
        let maxHa = Double(passes.map { max($0.figures.compareHa, $0.figures.normalHighHa) }.max() ?? 1)
        let H: CGFloat = 64
        VStack(alignment: .leading, spacing: 8) {
            Text(L.passes.in(lang)).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
            ScrollViewReader { proxy in
                ScrollView(.horizontal) {
                    HStack(alignment: .bottom, spacing: 2) {
                        ForEach(Array(passes.enumerated()), id: \.offset) { i, p in
                            let f = p.figures
                            let sel = i == selection
                            let firstOfMonth = i == 0 || passes[i - 1].date.prefix(7) != p.date.prefix(7)
                            Button {
                                withAnimation(.settle) { selection = i }
                            } label: {
                                VStack(spacing: 4) {
                                    ZStack(alignment: .bottom) {
                                        // normal band
                                        Rectangle().fill(Ink.hairlineStrong)
                                            .frame(width: 9, height: 1)
                                            .offset(y: -CGFloat(Double(f.normalLowHa) / maxHa) * H)
                                        Rectangle().fill(Ink.hairlineStrong)
                                            .frame(width: 9, height: 1)
                                            .offset(y: -CGFloat(Double(f.normalHighHa) / maxHa) * H)
                                        Rectangle()
                                            .fill(f.compareHa < f.normalLowHa ? Ink.dry : Ink.water)
                                            .frame(width: sel ? 5 : 3, height: max(2, CGFloat(Double(f.compareHa) / maxHa) * H))
                                    }
                                    .frame(width: 11, height: H, alignment: .bottom)
                                    .background(sel ? Ink.selected : .clear)
                                    Text(firstOfMonth ? lang.monthName(p.date, short: true) : " ")
                                        .font(Typo.serif(11, italic: true))
                                        .foregroundStyle(Ink.faint)
                                        .fixedSize()
                                        .frame(width: 11, alignment: .leading)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .id(i)
                            .accessibilityLabel("\(lang.date(p.date)), \(f.pctVsNormal) %")
                        }
                    }
                    .padding(.trailing, 20)
                }
                .scrollIndicators(.hidden)
                .onAppear { proxy.scrollTo(selection, anchor: .trailing) }
            }
            HStack(spacing: 14) {
                HStack(spacing: 5) { Rectangle().fill(Ink.water).frame(width: 3, height: 10); Text(L.openWater.in(lang)) }
                HStack(spacing: 5) { Rectangle().fill(Ink.dry).frame(width: 3, height: 10); Text(L.verdictDrier.in(lang).replacingOccurrences(of: ".", with: "")) }
            }
            .font(Typo.serif(13, italic: true))
            .foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 14)
    }
}

// MARK: - Read aloud

func spokenSummary(_ store: DataStore, _ p: Pass, _ lang: Lang) -> String {
    let f = p.figures
    let pct = f.pctVsNormal
    let verdict: Tr = f.verdict == .drier ? L.verdictDrier : f.verdict == .wetter ? L.verdictWetter : L.verdictNormal
    var delta = ""
    if let prev = store.previousSameTrack(p) {
        let d = f.totalHa - prev.figures.totalHa
        delta = L.spokenDelta(lang, ["date": lang.date(prev.date, year: false), "verb": (d < 0 ? L.lost : L.gained).in(lang), "ha": "\(abs(d))"])
    }
    return L.spokenSummary(lang, ["date": lang.date(p.date), "pct": "\(abs(pct))", "dir": (pct < 0 ? L.spokenBelow : L.spokenAbove).in(lang),
                                  "verdict": verdict.in(lang), "delta": delta])
}

@MainActor
@Observable
final class Speaker: NSObject, AVSpeechSynthesizerDelegate {
    private let synth = AVSpeechSynthesizer()
    var speaking = false

    override init() {
        super.init()
        synth.delegate = self
    }

    func toggle(_ text: String, lang: Lang) {
        if speaking { stop(); return }
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: lang.voice)
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 0.95
        speaking = true
        synth.speak(u)
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
        speaking = false
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
        Task { @MainActor in self.speaking = false }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) {
        Task { @MainActor in self.speaking = false }
    }
}
