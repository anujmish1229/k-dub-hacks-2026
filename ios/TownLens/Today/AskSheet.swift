import AVFoundation
import Speech
import SwiftUI
import TownLensKit

/// "Pregúntele a Town Lens", the same as on the website: say (or type) a question in your own words and get a short
/// answer built only from today's data (the satellite view, today's word for each activity, the weather), read
/// aloud. The answer is written by Gemini on the website's server (web/server/ai.ts); offline, or if that fails,
/// the guide's own answer is used, so the button never comes back empty.
struct AskSheet: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    let b: Briefing
    let plain: Plain
    let forecast: Forecast?

    @State private var q = ""
    @State private var busy = false
    @State private var answer: (q: String, text: String, ai: Bool)?
    @State private var ear = Ear()
    @State private var voice = AnswerVoice()

    static let server = URL(string: "https://town-lens.vercel.app")!

    var suggestions: [Tr] {
        [Tr(es: "¿Puedo salir en bote hoy?", en: "Can I take the boat out today?"),
         Tr(es: "¿Va a llover?", en: "Is it going to rain?"),
         Tr(es: "¿Cómo está el agua comparada con lo normal?", en: "How is the water compared with normal?"),
         Tr(es: "¿Mi ganado va a tener agua?", en: "Will my cattle have water?")]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(lang == .es ? "Pregúntele a Town Lens" : "Ask Town Lens").font(Typo.panel(28, relativeTo: .title)).foregroundStyle(Pal.ink)
                        Text(lang == .es ? "Con sus palabras. Respondemos solo con los datos de hoy." : "In your own words. We answer only from today's data.")
                            .font(.subheadline).foregroundStyle(Pal.ink2)
                    }
                    Spacer()
                    Button(L.done.in(lang)) { dismiss() }.font(.headline)
                }

                // the microphone: one big target
                VStack(spacing: 10) {
                    Button {
                        if ear.listening { ear.stop() } else {
                            voice.stop()
                            q = ""
                            ear.start(lang: lang) { q = $0 } done: { if !$0.isEmpty { ask($0) } }
                        }
                    } label: {
                        Image(systemName: ear.listening ? "stop.fill" : "mic.fill").font(.system(size: 36, weight: .semibold)).foregroundStyle(.white)
                            .frame(width: 96, height: 96)
                            .background(ear.listening ? Color(hex: 0xA8321F) : Pal.green, in: Circle())
                            .overlay { if ear.listening { Circle().stroke(Color(hex: 0xA8321F).opacity(0.35), lineWidth: 10).scaleEffect(1.15) } }
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(ear.listening ? (lang == .es ? "Dejar de escuchar" : "Stop listening") : (lang == .es ? "Hablar" : "Speak"))
                    Text(ear.listening ? (lang == .es ? "Le escucho…" : "Listening…") : ear.denied ? (lang == .es ? "Active el micrófono en Ajustes, o escriba." : "Turn on the microphone in Settings, or type.") : (lang == .es ? "Toque y hable" : "Tap and speak"))
                        .font(.headline).foregroundStyle(Pal.ink)
                }
                .frame(maxWidth: .infinity)

                HStack(spacing: 8) {
                    TextField(lang == .es ? "O escriba su pregunta" : "Or type your question", text: $q)
                        .textFieldStyle(.plain).padding(.horizontal, 16).frame(minHeight: 50)
                        .background(Pal.paper, in: Capsule()).overlay(Capsule().stroke(Pal.ruleStrong, lineWidth: 1))
                        .submitLabel(.send).onSubmit { ask(q) }
                    Button(lang == .es ? "Preguntar" : "Ask") { ask(q) }
                        .buttonStyle(PrimaryButtonStyle()).disabled(q.trimmingCharacters(in: .whitespaces).isEmpty || busy)
                }

                if answer == nil && !busy {
                    FlowLayout(spacing: 8) {
                        ForEach(suggestions, id: \.en) { s in
                            Button { ask(s.in(lang)) } label: {
                                Text(s.in(lang)).font(.subheadline.bold()).foregroundStyle(Pal.ink)
                                    .padding(.horizontal, 14).padding(.vertical, 9)
                                    .background(Pal.paper, in: Capsule()).overlay(Capsule().stroke(Pal.ruleStrong, lineWidth: 1))
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                }

                if busy { Text(lang == .es ? "Revisando los datos de hoy…" : "Checking today's data…").font(.body).foregroundStyle(Pal.ink2) }

                if let a = answer {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("“\(a.q)”").font(.subheadline.bold()).foregroundStyle(Pal.ink2)
                        Text(a.text).font(Typo.panel(22, relativeTo: .title3)).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 12) {
                            Button { voice.speaking ? voice.stop() : voice.say(a.text, lang: lang, server: Self.server) } label: {
                                Label(voice.speaking ? L.stopReading.in(lang) : (lang == .es ? "Escuchar otra vez" : "Listen again"), systemImage: voice.speaking ? "stop.fill" : "speaker.wave.2.fill")
                            }
                            .buttonStyle(OutlineButtonStyle())
                            Button(lang == .es ? "Otra pregunta" : "Another question") { answer = nil; q = "" }.font(.subheadline.bold())
                        }
                        Text(source(ai: a.ai)).font(.footnote).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .contain)
                }
            }
            .padding(22)
        }
        .background(Pal.sand)
        .onDisappear { ear.stop(); voice.stop() }
    }

    func source(ai: Bool) -> String {
        let d = lang.longDate(b.pass.date, weekday: false)
        let from = lang == .es ? "Con la vista del satélite del \(d)\(forecast == nil ? "" : " y el pronóstico de Open-Meteo"). " : "From the satellite view of \(d)\(forecast == nil ? "" : " and the Open-Meteo forecast"). "
        return from + (ai ? (lang == .es ? "Redactado por IA (Gemini) solo con esos datos; el radar no mide profundidad." : "Written by AI (Gemini) from that data only; radar doesn't measure depth.")
                       : (lang == .es ? "Respuesta de la guía de hoy." : "Answer from today's guide."))
    }

    func ask(_ question: String) {
        let text = question.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !busy else { return }
        q = text
        busy = true
        answer = nil
        Task {
            let ai = await Self.askServer(text, numbers: numbers())
            let out = ai.map { (q: text, text: $0, ai: true) } ?? (q: text, text: plainAnswer(text), ai: false)
            answer = out
            busy = false
            voice.say(out.text, lang: lang, server: Self.server)
        }
    }

    /** the page's data, in the exact shape the website's AI route accepts (web/server/ai.ts validateNumbers) */
    func numbers() -> [String: Any] {
        let p = b.pass, f = p.figures
        var n: [String: Any] = [
            "lang": lang.rawValue, "passDate": p.date,
            "satellite": "NISAR L-band, track \(p.track)\(p.isAscending ? "A" : "D")",
            "totalWaterHa": f.totalHa, "openWaterHa": f.openWaterHa, "vegWaterHa": f.vegWaterHa,
            "normalLowHa": f.normalLowHa, "normalHighHa": f.normalHighHa, "pctVsNormal": f.pctVsNormal,
            "possibleDrainage": [Any](), "sample": f.isSample,
            "activities": Dictionary(uniqueKeysWithValues: b.guides.map { ($0.key.rawValue, $0.value.status.rawValue) }),
        ]
        if let v = f.f1 { n["validationF1"] = v }
        if let fc = forecast, !fc.hours.isEmpty {
            n["forecast"] = ["hours": fc.hours.count, "rainChanceMax": fc.rainChanceMax, "windMaxKmh": Int(fc.windMax.rounded()),
                             "tempMinC": Int((fc.hours.map(\.temp).min() ?? 0).rounded()), "tempMaxC": Int((fc.hours.map(\.temp).max() ?? 0).rounded())]
        }
        return n
    }

    static func askServer(_ question: String, numbers: [String: Any]) async -> String? {
        var r = URLRequest(url: server.appendingPathComponent("api/ai/ask"), timeoutInterval: 25)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["numbers": numbers, "question": question])
        guard let (d, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200,
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let t = j["text"] as? String, !t.isEmpty else { return nil }
        return t
    }

    /** without the AI: the guide's own answer for what the question is about */
    func plainAnswer(_ q: String) -> String {
        let t = q.lowercased()
        func hit(_ w: String...) -> Bool { w.contains { t.contains($0) } }
        if hit("llov", "lluvia", "rain", "tiempo", "weather", "viento", "wind"), let f = forecast {
            let w = Int(f.windMax.rounded())
            return lang == .es
                ? "En las próximas 24 horas la probabilidad de lluvia llega a \(f.rainChanceMax) % y el viento a \(w) km/h, según Open-Meteo. Es el tiempo, no la profundidad del agua."
                : "Over the next 24 hours the chance of rain reaches \(f.rainChanceMax)% and wind \(w) km/h, according to Open-Meteo. That's the weather, not the water depth."
        }
        let a: Activity? = hit("bote", "boat", "lancha", "ruta", "route") ? .boating : hit("pesc", "fish") ? .fishing
            : hit("ganado", "potrero", "vaca", "cattle", "pasture", "cow") ? .livestock : hit("cultivo", "campo", "finca", "farm", "field", "crop") ? .farming
            : hit("pozo", "casa", "camino", "well", "home", "road") ? .home : hit("ave", "pájaro", "tour", "bird") ? .tours : nil
        if let a, let g = b.guides[a] { return "\(g.headline.in(lang)). \(g.notice.in(lang))" }
        return plain.sentence
    }
}

/// speech to text with Apple's recognizer, in Costa Rican Spanish or English
@Observable
final class Ear {
    var listening = false
    var denied = false
    private let engine = AVAudioEngine()
    private var task: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var text = ""
    private var finish: ((String) -> Void)?

    func start(lang: Lang, partial: @escaping (String) -> Void, done: @escaping (String) -> Void) {
        SFSpeechRecognizer.requestAuthorization { status in
            AVAudioApplication.requestRecordPermission { mic in
                DispatchQueue.main.async {
                    guard status == .authorized, mic, let rec = SFSpeechRecognizer(locale: Locale(identifier: lang == .es ? "es-CR" : "en-US")), rec.isAvailable else {
                        self.denied = true
                        return
                    }
                    self.begin(rec, partial: partial, done: done)
                }
            }
        }
    }

    private func begin(_ rec: SFSpeechRecognizer, partial: @escaping (String) -> Void, done: @escaping (String) -> Void) {
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
            try s.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            request = req
            text = ""
            finish = done
            let input = engine.inputNode
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: input.outputFormat(forBus: 0)) { buf, _ in req.append(buf) }
            engine.prepare()
            try engine.start()
            listening = true
            task = rec.recognitionTask(with: req) { [weak self] result, error in
                guard let self else { return }
                if let r = result {
                    self.text = r.bestTranscription.formattedString
                    DispatchQueue.main.async { partial(self.text) }
                    if r.isFinal { DispatchQueue.main.async { self.stop() } }
                }
                if error != nil { DispatchQueue.main.async { self.stop() } }
            }
        } catch {
            stop()
        }
    }

    func stop() {
        guard listening else { return }
        listening = false
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.finish()
        task = nil
        request = nil
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        let t = text
        finish?(t)
        finish = nil
    }
}

/// reads an answer aloud: Gemini's natural voice from the website's server, else the device's own voice
@MainActor
@Observable
final class AnswerVoice: NSObject, AVAudioPlayerDelegate {
    var speaking = false
    private var player: AVAudioPlayer?
    private let fallback = Speaker()

    func say(_ text: String, lang: Lang, server: URL) {
        stop()
        speaking = true
        Task { @MainActor in
            if let wav = await Self.neural(text, lang: lang, server: server), let p = try? AVAudioPlayer(data: wav) {
                try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
                p.delegate = self
                p.volume = Quiet.on ? 0 : 1
                player = p
                p.play()
            } else {
                fallback.toggle(text, lang: lang)
                speaking = false
            }
        }
    }

    func stop() {
        player?.stop()
        player = nil
        fallback.stop()
        speaking = false
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.speaking = false }
    }

    nonisolated static func neural(_ text: String, lang: Lang, server: URL) async -> Data? {
        var r = URLRequest(url: server.appendingPathComponent("api/ai/speak"), timeoutInterval: 25)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["text": String(text.prefix(900)), "lang": lang.rawValue])
        guard let (d, resp) = try? await URLSession.shared.data(for: r), (resp as? HTTPURLResponse)?.statusCode == 200,
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let b64 = j["audio"] as? String,
              let pcm = Data(base64Encoded: b64) else { return nil }
        let rate = (j["rate"] as? Int) ?? 24000
        return wav(pcm, rate: rate)
    }

    /** 16-bit mono PCM -> a WAV file in memory */
    nonisolated static func wav(_ pcm: Data, rate: Int) -> Data {
        var d = Data()
        func u32(_ v: Int) { var x = UInt32(v).littleEndian; d.append(Data(bytes: &x, count: 4)) }
        func u16(_ v: Int) { var x = UInt16(v).littleEndian; d.append(Data(bytes: &x, count: 2)) }
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + pcm.count); d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(pcm.count); d.append(pcm)
        return d
    }
}
