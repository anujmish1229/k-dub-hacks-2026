import AVFoundation
import Observation
import TownLensKit

/// Records a voice note straight to 16 kHz mono 16-bit WAV (what the server's Gemini call takes), up to 75 s.
@MainActor
@Observable
final class VoiceNote {
    enum State: Equatable { case idle, recording, working }
    var state: State = .idle
    var seconds = 0
    static let maxSeconds = 75

    private var recorder: AVAudioRecorder?
    private var ticker: Task<Void, Never>?
    private let url = URL.temporaryDirectory.appending(path: "townlens-voice-note.wav")

    /// Starts recording; `onLimit` runs when the 75 s run out.
    func start(onLimit: @escaping @MainActor () -> Void) async -> Bool {
        guard await AVAudioApplication.requestRecordPermission() else { return false }
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
            try s.setActive(true)
            let settings: [String: Any] = [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: 16_000,
                AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
            ]
            try? FileManager.default.removeItem(at: url)
            let r = try AVAudioRecorder(url: url, settings: settings)
            guard r.record(forDuration: TimeInterval(Self.maxSeconds)) else { return false }
            recorder = r
            seconds = 0
            state = .recording
            ticker = Task { @MainActor [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(1))
                    guard let self, self.state == .recording else { return }
                    self.seconds += 1
                    if self.seconds >= Self.maxSeconds { onLimit(); return }
                }
            }
            return true
        } catch {
            Log.ops.error("Voice note could not start: \(error.localizedDescription, privacy: .public)")
            return false
        }
    }

    /// Stops and returns the WAV (a plain 44-byte header), or nil if nothing was recorded.
    func stop() -> Data? {
        ticker?.cancel()
        ticker = nil
        recorder?.stop()
        recorder = nil
        state = .idle
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        defer { try? FileManager.default.removeItem(at: url) }
        #if DEBUG
        // -opsVoiceFile <wav>: the Simulator has no one to talk, so a test can hand in a recorded note
        if let f = LaunchArgs.value("-opsVoiceFile"), let d = try? Data(contentsOf: URL(fileURLWithPath: f)) { return WAV.canonical(d) }
        #endif
        guard let d = try? Data(contentsOf: url) else { return nil }
        return WAV.canonical(d)
    }

    func cancel() { _ = stop() }
}
