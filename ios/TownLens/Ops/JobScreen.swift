import MapKit
import SwiftUI
import TownLensKit

/// One job: what to check, how to get there, "on my way" / "on site", and the report.
struct JobScreen: View {
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    let jobID: String
    @State private var ticks: Set<Int> = []
    @State private var busy = false
    @State private var notice: Tr?
    @State private var refusal: String?

    var body: some View {
        Group {
            if let j = ops.job(jobID) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        OutboxBanner()
                        header(j)
                        actions(j)
                        if let notice {
                            Text(notice.in(lang)).font(.subheadline.weight(.semibold)).foregroundStyle(Pal.ink)
                                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                                .background(Pal.dryWash, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                        if let refusal { Text(LO.refused(lang, ["why": refusal])).font(.subheadline).foregroundStyle(Pal.alert) }
                        checklist(j)
                        if j.isOpen {
                            ReportForm(job: j, resourceName: { ops.campo?.resourceName($0) ?? $0 }) { r in
                                switch r {
                                case .queued: notice = LO.queuedReport
                                case .refused(let why): refusal = why
                                case .sent: notice = nil; refusal = nil
                                }
                            }
                        }
                        if j.isFinished {
                            Text((j.status == "verified" ? LO.closedThanks : (ops.queued > 0 && notice != nil ? LO.queuedReport : LO.sentReviewing)).in(lang))
                                .font(.body).foregroundStyle(Pal.ink)
                                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                                .background(Pal.greenWash, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .accessibilityIdentifier("opsReportSent")
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 18)
                }
                .scrollDismissesKeyboard(.interactively)
                .navigationTitle(j.code)
            } else {
                Text(LO.notYours.in(lang)).font(.body).foregroundStyle(Pal.ink2).padding(24)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(Pal.sand)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Pal.sand, for: .navigationBar)
    }

    func header(_ j: OpsJob) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                JobCode(code: j.code)
                StageChip(stage: j.status)
                PriorityChip(priority: j.priority)
            }
            Text(j.template.name.in(lang)).font(Typo.display).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
                .fixedSize(horizontal: false, vertical: true)
            Text(j.place).font(.body).foregroundStyle(Pal.ink2)
            if let d = j.date {
                Text(lang.longDate(d) + (j.startHour.map { ", \(opsHourLabel($0))" } ?? "")).font(.subheadline).foregroundStyle(Pal.ink2)
            }
            if !j.summary.isEmpty {
                Text(j.summary).font(.body).foregroundStyle(Pal.ink).padding(.top, 4).fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    @ViewBuilder func actions(_ j: OpsJob) -> some View {
        let onSite = ops.campo?.me?.status == "on_site"
        VStack(alignment: .leading, spacing: 10) {
            if j.status == "scheduled" {
                Button(LO.onMyWay.in(lang)) { step(j, "en_route") }.buttonStyle(PrimaryButtonStyle()).disabled(busy)
                    .accessibilityIdentifier("opsEnRoute")
            } else if j.status == "in_progress" && !onSite {
                Button(LO.onSite.in(lang)) { step(j, "on_site") }.buttonStyle(PrimaryButtonStyle()).disabled(busy)
                    .accessibilityIdentifier("opsOnSite")
            } else if j.status == "in_progress" {
                Label(LO.atSite.in(lang), systemImage: "mappin.and.ellipse").font(.headline).foregroundStyle(Pal.ink)
            }
            if j.at != nil {
                Button { directions(j) } label: {
                    Label(LO.directions.in(lang), systemImage: "arrow.triangle.turn.up.right.diamond").frame(maxWidth: .infinity)
                }
                .buttonStyle(OutlineButtonStyle())
            }
        }
    }

    func checklist(_ j: OpsJob) -> some View {
        let items = j.template.scope.map { $0.in(lang) } + j.scopeExtra
        return PanelCard {
            VStack(alignment: .leading, spacing: 4) {
                Text(LO.whatToCheck.in(lang)).font(Typo.panel(19)).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
                ForEach(Array(items.enumerated()), id: \.offset) { i, s in
                    Button {
                        if ticks.contains(i) { ticks.remove(i) } else { ticks.insert(i) }
                    } label: {
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: ticks.contains(i) ? "checkmark.square.fill" : "square")
                                .font(.title3).foregroundStyle(ticks.contains(i) ? Pal.green : Pal.ink3)
                            Text(s).font(.body).foregroundStyle(Pal.ink).multilineTextAlignment(.leading)
                                .strikethrough(ticks.contains(i), color: Pal.ink3)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 6)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(ticks.contains(i) ? [.isSelected] : [])
                }
                if !j.materials.isEmpty {
                    Text("\(LO.take.in(lang)) " + j.materials.map { "\(Int($0.qty)) \(inSentence(ops.campo?.resourceName($0.id) ?? $0.id))" }.joined(separator: ", "))
                        .font(.subheadline).foregroundStyle(Pal.ink2).padding(.top, 6)
                }
            }
        }
    }

    /// "Chalecos salvavidas" -> "chalecos salvavidas", but "GPS de mano" stays.
    func inSentence(_ name: String) -> String {
        let first = name.prefix { $0 != " " }
        return first.count > 1 && first == first.uppercased() ? name : name.prefix(1).lowercased() + name.dropFirst()
    }

    func step(_ j: OpsJob, _ action: String) {
        Task {
            busy = true
            refusal = nil
            let r = await ops.send(OpsJobAction(id: j.id, action: action), code: j.code)
            busy = false
            switch r {
            case .queued: notice = nil // the outbox banner at the top says it waits for signal
            case .refused(let why): refusal = why
            case .sent: notice = nil; UINotificationFeedbackGenerator().notificationOccurred(.success)
            }
        }
    }

    func directions(_ j: OpsJob) {
        guard let p = j.at else { return }
        let item = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)))
        item.name = "\(j.code) · \(j.place)"
        item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: j.access == "foot" ? MKLaunchOptionsDirectionsModeWalking : MKLaunchOptionsDirectionsModeDriving])
    }
}

/// The report: outcome, the type's measures, what was used, a note and a photo; or just talk and let AI fill it in.
struct ReportForm: View {
    @Environment(AppModel.self) var model
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    let job: OpsJob
    let resourceName: (String) -> String
    let onDone: (OpsSendResult) -> Void

    @State private var outcome = "confirmed"
    /** choice keys, or the number as typed */
    @State private var measures: [String: String] = [:]
    @State private var used: [OpsMaterial] = []
    @State private var note = ""
    @State private var photo: UIImage?
    @State private var showCamera = false
    @State private var transcript = ""
    @State private var ai: Set<String> = []
    @State private var voiceError: Tr?
    @State private var voice = VoiceNote()
    @State private var sending = false
    @State private var started = false

    var template: OpsTemplate { job.template }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(LO.report.in(lang)).font(Typo.title).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
            voiceButton
            if let voiceError { Text(voiceError.in(lang)).font(.subheadline).foregroundStyle(Pal.alert) }
            if !transcript.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(LO.whatItHeard.in(lang)).font(.subheadline.weight(.bold))
                    Text(transcript).font(.subheadline).italic().foregroundStyle(Pal.ink2)
                    Text(LO.aiFilled.in(lang)).font(.footnote).foregroundStyle(Pal.ink3).padding(.top, 2)
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Pal.paperDim, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }

            field(LO.outcome.in(lang), aiKey: "outcome") {
                VStack(spacing: 8) {
                    ForEach(OpsNames.outcome, id: \.v) { o in
                        BigChoice(title: o.label.in(lang), selected: outcome == o.v) { outcome = o.v; ai.remove("outcome") }
                    }
                }
            }

            ForEach(template.measures, id: \.key) { m in
                field(m.label.in(lang), aiKey: "measure:\(m.key)") {
                    VStack(alignment: .leading, spacing: 6) {
                        measureInput(m)
                        if m.key == "water", let r = radarWord { Text(LO.radarSaw(lang, ["what": r.in(lang)])).font(.footnote).foregroundStyle(Pal.ink3) }
                    }
                }
            }

            if !used.isEmpty {
                field(LO.whatIUsed.in(lang), aiKey: "materials") {
                    VStack(spacing: 0) {
                        ForEach(Array(used.enumerated()), id: \.element.id) { i, m in
                            if i > 0 { Hairline() }
                            Stepper(value: Binding(get: { used[i].qty }, set: { used[i].qty = max(0, $0); ai.remove("materials") }), in: 0...100) {
                                HStack {
                                    Text(resourceName(m.id)).font(.body)
                                    Spacer()
                                    Text("\(Int(m.qty))").font(.body.monospacedDigit().weight(.semibold))
                                }
                            }
                            .padding(.vertical, 6)
                        }
                    }
                    .padding(.horizontal, 12)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.ruleStrong, lineWidth: 1))
                }
            }

            field(LO.note.in(lang), aiKey: "note") {
                TextField("", text: $note, axis: .vertical)
                    .font(.body)
                    .lineLimit(3...8)
                    .padding(14)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.ruleStrong, lineWidth: 1))
                    .onChange(of: note) { _, _ in if !voiceFilling { ai.remove("note") } }
                    .accessibilityIdentifier("opsNote")
            }

            photoArea

            Button {
                Task { await submit() }
            } label: {
                HStack(spacing: 8) {
                    if sending { ProgressView().tint(.white) }
                    Text((sending ? LO.sending : LO.finishSend).in(lang))
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(sending || voice.state != .idle)
            .accessibilityIdentifier("opsSendReport")
        }
        .padding(16)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Pal.ink, lineWidth: 2))
        .fullScreenCover(isPresented: $showCamera) { CameraPicker(image: $photo).ignoresSafeArea() }
        .onAppear {
            guard !started else { return }
            started = true
            used = job.materials
        }
        .onDisappear { if voice.state == .recording { voice.cancel() } }
    }

    @State private var voiceFilling = false

    var radarWord: Tr? {
        guard let p = job.at else { return nil }
        let pass = model.store.latest
        switch spotReading(map: model.store.waterMap(for: pass), at: p, passDate: pass.date) {
        case .open: return LO.radarOpen
        case .veg: return LO.radarVeg
        case .dry, .drained: return LO.radarDry
        case .outside: return nil
        }
    }

    var radarKey: String? {
        guard let p = job.at else { return nil }
        let pass = model.store.latest
        switch spotReading(map: model.store.waterMap(for: pass), at: p, passDate: pass.date) {
        case .open: return "open"
        case .veg: return "veg"
        case .dry, .drained: return "dry"
        case .outside: return nil
        }
    }

    func field<C: View>(_ title: String, aiKey: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Text(title).font(.headline).foregroundStyle(Pal.ink)
                if ai.contains(aiKey) {
                    Text("IA").font(.caption2.weight(.bold)).foregroundStyle(Pal.ink)
                        .padding(.horizontal, 6).padding(.vertical, 1)
                        .background(Pal.paperDim, in: Capsule()).overlay(Capsule().stroke(Pal.ruleStrong, lineWidth: 1))
                        .accessibilityLabel(lang == .es ? "llenado por la IA" : "filled by AI")
                }
            }
            content()
        }
    }

    @ViewBuilder func measureInput(_ m: OpsMeasure) -> some View {
        switch m.kind {
        case .number(let unit):
            HStack(spacing: 10) {
                TextField("", text: Binding(get: { measures[m.key] ?? "" }, set: { measures[m.key] = $0; if !voiceFilling { ai.remove("measure:\(m.key)") } }))
                    .keyboardType(.decimalPad)
                    .font(.title3.monospacedDigit())
                    .padding(.horizontal, 14)
                    .frame(width: 140, height: 50)
                    .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.ruleStrong, lineWidth: 1))
                    .accessibilityLabel(m.label.in(lang))
                Text(unit).font(.body).foregroundStyle(Pal.ink2)
            }
        case .choice(let choices):
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                ForEach(choices, id: \.v) { c in
                    BigChoice(title: c.label.in(lang), selected: measures[m.key] == c.v) {
                        measures[m.key] = measures[m.key] == c.v ? nil : c.v
                        ai.remove("measure:\(m.key)")
                    }
                }
            }
        }
    }

    var voiceButton: some View {
        VStack(spacing: 6) {
            Button { Task { await talk() } } label: {
                HStack(spacing: 10) {
                    if voice.state == .working { ProgressView().tint(Pal.ink) } else {
                        Image(systemName: voice.state == .recording ? "stop.fill" : "mic.fill").font(.title3)
                    }
                    Text(voiceLabel).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(VoiceButtonStyle(recording: voice.state == .recording))
            .disabled(voice.state == .working || sending)
            .accessibilityIdentifier("opsVoice")
            Text(LO.voiceHint.in(lang)).font(.footnote).foregroundStyle(Pal.ink3).frame(maxWidth: .infinity)
        }
    }

    var voiceLabel: String {
        switch voice.state {
        case .recording: LO.recording(lang, ["s": "\(voice.seconds)"])
        case .working: LO.listening.in(lang)
        case .idle: LO.tellByVoice.in(lang)
        }
    }

    var photoArea: some View {
        Button { showCamera = true } label: {
            ZStack {
                if let photo {
                    Image(uiImage: photo).resizable().scaledToFill()
                } else {
                    Label(LO.takePhoto.in(lang), systemImage: "camera.fill").font(.headline).foregroundStyle(Pal.green)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: photo == nil ? 64 : 200)
            .clipped()
            .background(Pal.paper)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(Pal.ruleStrong, style: StrokeStyle(lineWidth: 1.5, dash: photo == nil ? [6, 4] : [])))
            .overlay(alignment: .bottomTrailing) {
                if photo != nil {
                    Label(LO.retake.in(lang), systemImage: "camera").font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(Pal.paper, in: Capsule()).padding(10)
                }
            }
        }
        .buttonStyle(PressStyle())
        .accessibilityIdentifier("opsPhoto")
    }

    func talk() async {
        voiceError = nil
        if voice.state == .recording { await finishVoice(); return }
        let ok = await voice.start { Task { await finishVoice() } }
        if !ok { voiceError = LO.micDenied }
    }

    func finishVoice() async {
        guard voice.state == .recording else { return }
        guard let wav = voice.stop() else { voiceError = LO.voiceFailed; return }
        // given silence, the voice model can invent a whole report: only send a note that has something in it
        guard WAV.worthSending(wav) else { voiceError = LO.voiceSilent; return }
        voice.state = .working
        let r = await ops.voice(wav, jobType: job.type, lang: lang)
        voice.state = .idle
        switch r {
        case .filled(let v): apply(v)
        case .notSetUp: voiceError = LO.voiceNotSetUp
        case .offline: voiceError = LO.voiceOffline
        case .failed: voiceError = LO.voiceFailed
        }
    }

    func apply(_ v: OpsVoiceResult) {
        voiceFilling = true
        transcript = v.transcript
        if let o = v.outcome, OpsNames.outcome.contains(where: { $0.v == o }) { outcome = o }
        for m in template.measures {
            guard let val = v.measures[m.key] else { continue }
            switch (m.kind, val) {
            case (.number, .number(let d)): measures[m.key] = d.formatted(.number.locale(lang.locale).grouping(.never))
            case (.number, .text(let s)): measures[m.key] = s
            case (.choice(let cs), .text(let s)) where cs.contains { $0.v == s }: measures[m.key] = s
            default: break
            }
        }
        if !v.materials.isEmpty { used = v.materials }
        if !v.note.isEmpty { note = v.note }
        ai = Set(v.filled)
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(100))
            voiceFilling = false
        }
    }

    func submit() async {
        sending = true
        var out: [String: MeasureValue] = [:]
        for m in template.measures {
            guard let s = measures[m.key], !s.isEmpty else { continue }
            switch m.kind {
            case .number: if let d = parseMeasureNumber(s) { out[m.key] = .number(d) }
            case .choice: out[m.key] = .text(s)
            }
        }
        let hasWater = template.measures.contains { $0.key == "water" }
        let report = OpsReportBody(outcome: outcome, measures: out, materialsUsed: used, note: note, transcript: transcript,
                                   radar: hasWater ? radarKey : nil, ai: Array(ai).sorted())
        let r = await ops.send(OpsJobAction(id: job.id, action: "done", report: report, photo: photo?.opsDataURL()), code: job.code)
        sending = false
        if case .refused = r {
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        } else {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
        onDone(r)
    }
}

/// A large tap target for a choice: paper, the action wash and a check when picked.
struct BigChoice: View {
    let title: String
    let selected: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Text(title).font(.headline).foregroundStyle(Pal.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if selected { Image(systemName: "checkmark").font(.subheadline.weight(.bold)).foregroundStyle(Pal.green) }
            }
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .background(selected ? Pal.greenWash : Pal.paper, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(selected ? Pal.green : Pal.ruleStrong, lineWidth: selected ? 2 : 1))
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(selected ? [.isSelected, .isButton] : .isButton)
    }
}

/// "Contar por voz": an ink outline that turns solid alert red while recording.
struct VoiceButtonStyle: ButtonStyle {
    let recording: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(recording || configuration.isPressed ? Color.white : Pal.ink)
            .padding(.vertical, 16)
            .padding(.horizontal, 18)
            .frame(maxWidth: .infinity, minHeight: 58)
            .background(recording ? Pal.alert : configuration.isPressed ? Pal.ink : Color.clear, in: Capsule())
            .overlay(Capsule().stroke(recording ? Pal.alert : Pal.ink, lineWidth: 2))
            .contentShape(Rectangle())
    }
}
