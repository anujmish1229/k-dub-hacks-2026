import AVFoundation
import Observation

/// "Escuchar": the plain summary, read in the most natural voice available.
///
/// 1. A pre-recorded neural narration bundled with the app (Resources/Data/narration/<pass id>-<lang>.m4a,
///    made by scripts/make-narration.py), when there is one for this pass and language. Same voice on every phone, offline.
/// 2. Otherwise the best voice installed on the phone: Apple's neural "Premium" voices first, then "Enhanced",
///    then the default, preferring Latin-American Spanish. The text is spoken sentence by sentence with
///    natural pauses (SSML), slightly slower than default for listening outdoors.
@MainActor
@Observable
final class Speaker: NSObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    private let synth = AVSpeechSynthesizer()
    private var player: AVAudioPlayer?
    var speaking = false

    override init() {
        super.init()
        synth.delegate = self
    }

    func toggle(_ text: String, lang: Lang, clip: String? = nil) {
        if speaking { stop(); return }
        if !Quiet.on {
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try? AVAudioSession.sharedInstance().setActive(true)
        }
        speaking = true
        if let clip, let url = Narration.url(clip), let p = try? AVAudioPlayer(contentsOf: url) {
            p.delegate = self
            p.volume = Quiet.on ? 0 : 1
            player = p
            p.play()
            return
        }
        for u in Self.utterances(text, lang: lang) { synth.speak(u) }
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
        player?.stop()
        player = nil
        speaking = false
    }

    /// One utterance per sentence, so each gets a natural fall and a short breath before the next.
    static func utterances(_ text: String, lang: Lang) -> [AVSpeechUtterance] {
        let voice = Voices.best(for: lang)
        let sentences = text.split(whereSeparator: { ".?!".contains($0) }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        return sentences.enumerated().map { i, s in
            let u = AVSpeechUtterance(string: s + ".")
            u.voice = voice
            // Premium and Enhanced voices sound best near their natural pace; the compact default needs slowing down
            u.rate = AVSpeechUtteranceDefaultSpeechRate * ((voice?.quality ?? .default) == .default ? 0.9 : 0.97)
            u.pitchMultiplier = 1.0
            u.prefersAssistiveTechnologySettings = true
            u.postUtteranceDelay = i < sentences.count - 1 ? 0.32 : 0
            u.preUtteranceDelay = i == 0 ? 0.05 : 0
            if Quiet.on { u.volume = 0 }
            return u
        }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
        Task { @MainActor in if !self.synth.isSpeaking { self.speaking = false } }
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) {
        Task { @MainActor in self.speaking = false }
    }

    nonisolated func audioPlayerDidFinishPlaying(_ p: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.speaking = false; self.player = nil }
    }
}

/// Picks the most natural installed voice for a language.
enum Voices {
    static func rank(_ v: AVSpeechSynthesisVoice, _ lang: Lang) -> Int {
        let q: Int = switch v.quality {
        case .premium: 300
        case .enhanced: 200
        default: 100
        }
        // Latin-American Spanish first for Costa Rica; US English for English
        let region: Int = lang == .es
            ? (v.language == "es-MX" ? 30 : v.language.hasPrefix("es-US") || v.language == "es-419" ? 25 : v.language.hasPrefix("es-ES") ? 10 : 5)
            : (v.language == "en-US" ? 30 : 10)
        let novelty = v.voiceTraits.contains(.isNoveltyVoice) ? -1000 : 0
        return q + region + novelty
    }

    static func best(for lang: Lang) -> AVSpeechSynthesisVoice? {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix(lang.rawValue) }
            .max { rank($0, lang) < rank($1, lang) }
            ?? AVSpeechSynthesisVoice(language: lang.voice)
    }

    /// True when the phone only has the compact voice for this language, so a Premium download would help.
    static func canImprove(_ lang: Lang) -> Bool {
        (best(for: lang)?.quality ?? .default) == .default
    }

    static func name(_ lang: Lang) -> String { best(for: lang)?.name ?? "" }
}

/// Bundled neural narrations, one per pass and language.
enum Narration {
    static func url(_ id: String) -> URL? {
        guard let dir = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("narration") else { return nil }
        let u = dir.appendingPathComponent("\(id).m4a")
        return FileManager.default.fileExists(atPath: u.path) ? u : nil
    }
}
