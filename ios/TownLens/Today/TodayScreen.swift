import AVFoundation
import SwiftUI
import TownLensKit

/// "La laguna hoy": one picture, one plain sentence, four fixed answers, and the numbers behind "Ver detalles".
struct TodayScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var speaker = Speaker()
    @State private var details = false
    @State private var showWells = false

    var body: some View {
        let pass = model.pass
        let plain = model.plain(pass)
        let month = pass.date
        VStack(spacing: 0) {
            HeaderBand(title: L.lagoonToday.in(lang), subtitle: L.photoOf(lang, ["date": lang.longDate(pass.date, weekday: false)])) {
                Button { model.showSettings = true } label: {
                    Image(systemName: "gearshape").font(.system(size: 19, weight: .semibold)).foregroundStyle(.white.opacity(0.9))
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(L.settings.in(lang))
            } action: {
                Button { speaker.toggle(plain.spoken, lang: lang) } label: {
                    Label((speaker.speaking ? L.stopReading : L.listen).in(lang), systemImage: speaker.speaking ? "stop.fill" : "speaker.wave.2.fill")
                        .font(.headline)
                        .foregroundStyle(Pal.green)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 44)
                        .background(Pal.paper, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    PanelCard(padding: 12) {
                        VStack(alignment: .leading, spacing: 8) {
                            LagoonPicture(today: model.store.waterMap(for: pass),
                                          normal: model.store.normalMap(forMonth: Int(month.dropFirst(5).prefix(2)) ?? 11),
                                          key: pass.id)
                            PictureLegend(month: lang.monthWord(month))
                            Text(plain.sentence)
                                .font(Typo.sentence)
                                .foregroundStyle(Pal.ink)
                                .fixedSize(horizontal: false, vertical: true)
                                .padding(.top, 2)
                                .contentTransition(.opacity)
                                .animation(.settle, value: pass.id)
                            if let t = plain.trendText, let tr = plain.trend {
                                Label {
                                    Text(t).font(.body)
                                } icon: {
                                    Image(systemName: tr == .down ? "arrow.down.right" : tr == .up ? "arrow.up.right" : "arrow.right")
                                        .font(.body.weight(.bold))
                                }
                                .foregroundStyle(tr == .down ? Pal.dry : tr == .up ? Pal.waterInk : Pal.ink2)
                            }
                        }
                    }

                    VStack(spacing: 0) {
                        AnswerRow(symbol: "ferry.fill", question: L.qBoats.in(lang),
                                  answer: pass.id == model.store.latest.id ? (plain.boats ?? "…") : L.boatHint.in(lang),
                                  note: L.noDepth.in(lang)) {
                            model.mapRequest = .boat
                            model.tab = .map
                        }
                        Hairline().padding(.leading, 64)
                        AnswerRow(symbol: "exclamationmark.triangle.fill", question: L.qDrain.in(lang),
                                  answer: plain.drainCount > 0 ? L.aDrain(lang, ["n": "\(plain.drainCount)"]) : L.aDrainNone.in(lang),
                                  note: plain.drainCount > 0 ? L.drainExample.in(lang) : nil, tone: plain.drainCount > 0 ? Pal.dry : Pal.green) {
                            model.mapFocusFlag = Flag.samples.first?.id
                            model.tab = .map
                        }
                        Hairline().padding(.leading, 64)
                        AnswerRow(symbol: "spigot.fill", question: L.qWells.in(lang),
                                  answer: plain.wellsHigh.map { L.aWells(lang, ["n": "\($0)"]) } ?? L.wellsAdvice.in(lang),
                                  note: L.wellsAdvice.in(lang)) { showWells = true }
                        if let next = plain.next {
                            Hairline().padding(.leading, 64)
                            AnswerRow(symbol: "calendar", question: L.qNext.in(lang), answer: next, note: L.notForecast.in(lang)) {
                                model.mapRequest = .time
                                model.tab = .map
                            }
                        }
                    }
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))

                    HowWeKnow(pass: pass)

                    Button { model.showReport = true } label: {
                        Label(L.sendReport.in(lang), systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(OutlineButtonStyle())

                    DetailsSection(pass: pass, open: $details)

                    Text(L.footnote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(Pal.sand)
        }
        .background(Pal.sand)
        .sheet(isPresented: $showWells) { WellsSheet().presentationDetents([.medium, .large]) }
        .onDisappear { speaker.stop() }
    }

}

/// One fixed answer: pictogram, the question people ask, a one-sentence answer. Rows never move between passes.
struct AnswerRow: View {
    let symbol: String
    let question: String
    let answer: String
    var note: String?
    var tone: Color = Pal.green
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 14) {
                Roundel(symbol: symbol, tone: tone, size: 36)
                VStack(alignment: .leading, spacing: 4) {
                    Text(question).font(.headline).foregroundStyle(Pal.ink)
                    Text(answer).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                        .contentTransition(.opacity)
                    if let note { Text(note).font(.footnote).foregroundStyle(Pal.ink3) }
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Pal.ruleStrong).padding(.top, 4)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 14)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// The panel's "how we know" box.
struct HowWeKnow: View {
    @Environment(\.lang) var lang
    let pass: Pass
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Roundel(symbol: "antenna.radiowaves.left.and.right")
            VStack(alignment: .leading, spacing: 6) {
                Text(L.howTitle.in(lang)).font(Typo.title)
                Text(L.howBody.in(lang)).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                Text(L.nextPhoto(lang, ["date": lang.longDate(lang.addDays(pass.date, 6), weekday: false)]))
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Pal.green)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.greenWash, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}

/// Drinking water: what the risk map says, where, and what to do.
struct WellsSheet: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text(L.qWells.in(lang)).font(Typo.headline)
                    Spacer()
                    Button(L.close.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle())
                }
                if let r = WaterRisk.shared {
                    Text(L.aWells(lang, ["n": "\(r.counts.high)"])).font(.body).fixedSize(horizontal: false, vertical: true)
                    Text(L.wellsAdvice.in(lang)).font(.headline).foregroundStyle(Pal.green).fixedSize(horizontal: false, vertical: true)
                    Text(lang == .es ? "Es un mapa de riesgo, no mide la calidad del agua." : "This is a risk map; it doesn't measure water quality.")
                        .font(.subheadline).foregroundStyle(Pal.ink2)
                    RiskPicture()
                    HStack(spacing: 16) {
                        HStack(spacing: 6) { Circle().fill(Pal.alert).frame(width: 10, height: 10); Text(lang == .es ? "Riesgo alto" : "High risk") }
                        HStack(spacing: 6) { Circle().fill(Pal.dry).frame(width: 10, height: 10); Text(lang == .es ? "Riesgo medio" : "Medium risk") }
                    }
                    .font(.subheadline).foregroundStyle(Pal.ink2)
                }
                Text(lang == .es ? "Hecho con dónde ha llegado el agua desde 1984, la altura del terreno y los cultivos cercanos." : "Built from where water has reached since 1984, ground height and nearby farms.")
                    .font(.footnote).foregroundStyle(Pal.ink3)
            }
            .padding(20)
        }
        .background(Pal.paper)
        .modifier(TownLensBase())
        .presentationBackground(Pal.paper)
    }
}

/// Where the high and medium-risk places are, on the same panel picture as the lagoon.
struct RiskPicture: View {
    struct Place { let at: LonLat; let high: Bool }
    static let places: [Place] = {
        guard let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("water-risk.geojson"),
              let d = try? Data(contentsOf: url),
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let fs = j["features"] as? [[String: Any]] else { return [] }
        return fs.compactMap { f in
            guard let g = f["geometry"] as? [String: Any], let c = g["coordinates"] as? [Double], c.count >= 2,
                  let p = f["properties"] as? [String: Any], let risk = p["risk"] as? String, risk != "low" else { return nil }
            return Place(at: LonLat(c[0], c[1]), high: risk == "high")
        }
    }()

    var body: some View {
        LagoonPicture(today: nil, normal: AppModel.shared.store.normalMap(forMonth: 11), key: "risk")
            .overlay {
                GeometryReader { g in
                    ForEach(Array(Self.places.enumerated()), id: \.offset) { _, p in
                        Circle().fill(p.high ? Pal.alert : Pal.dry)
                            .frame(width: p.high ? 11 : 8, height: p.high ? 11 : 8)
                            .overlay(Circle().stroke(.white, lineWidth: 1.5))
                            .position(LagoonPicture.point(p.at, g.size))
                    }
                }
            }
    }
}

// MARK: - Read aloud

func spokenSummary(_ store: TownLensKit.DataStore, _ p: Pass, _ lang: Lang) -> String {
    Plain(store: store, pass: p, boat: nil, lang: lang).spoken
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
        if !Quiet.on { try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio) }
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: lang.voice)
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 0.92
        if Quiet.on { u.volume = 0 }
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
