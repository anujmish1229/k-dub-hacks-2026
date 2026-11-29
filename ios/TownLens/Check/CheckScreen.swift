import SwiftData
import SwiftUI
import TownLensKit

extension FieldObservation {
    var title: Tr {
        switch self {
        case .water: L.obsWaterLong
        case .dry: L.obsDryLong
        case .canal: L.obsCanal
        case .fire: L.obsFire
        case .pollution: L.obsPollution
        }
    }

    var symbol: String {
        switch self {
        case .water: "drop.fill"
        case .dry: "sun.max.fill"
        case .canal: "arrow.triangle.branch"
        case .fire: "flame.fill"
        case .pollution: "waterbottle.fill"
        }
    }

    /** the map pattern for observations the radar also sees */
    var swatch: Swatch.Kind? {
        switch self {
        case .water: .open
        case .dry: .dry
        default: nil
        }
    }
}

extension SpotReading {
    var radarSays: Tr {
        switch self {
        case .open: L.radarSaysOpen
        case .veg: L.radarSaysVeg
        case .dry: L.radarSaysDry
        case .drained: L.radarSaysDrained
        case .outside: L.radarSaysOutside
        }
    }

    var key: String {
        switch self {
        case .open: "open"
        case .veg: "veg"
        case .dry: "dry"
        case .drained(let f): "drained:\(f.id)"
        case .outside: "outside"
        }
    }

    static func from(key: String) -> SpotReading {
        switch key {
        case "open": .open
        case "veg": .veg
        case "dry": .dry
        case let k where k.hasPrefix("drained:"): Flag.samples.first { "drained:\($0.id)" == k }.map { .drained($0) } ?? .dry
        default: .outside
        }
    }
}

extension Agreement {
    /// The report language: plain words, used in the PDF.
    var text: Tr {
        switch self {
        case .agrees: L.agrees
        case .disagrees: L.disagrees
        case .notComparable: L.notComparable
        }
    }

    /// The app's language: what the resident reads after reporting.
    var plain: Tr {
        switch self {
        case .agrees: L.satAgrees
        case .disagrees: L.satDisagrees
        case .notComparable: L.satCantSee
        }
    }

    var symbol: String {
        switch self {
        case .agrees: "checkmark.circle.fill"
        case .disagrees: "exclamationmark.circle.fill"
        case .notComparable: "info.circle.fill"
        }
    }

    var tone: Color {
        switch self {
        case .agrees: Pal.green
        case .disagrees: Pal.dry
        case .notComparable: Pal.ink2
        }
    }
}

/// Reportar lo que ve: pick what you see, add a photo, and the app says what the satellite saw at that spot.
struct CheckScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Environment(\.modelContext) var context
    @Query(sort: \FieldCheckRecord.date, order: .reverse) var checks: [FieldCheckRecord]
    @State private var location = Location()
    @State private var photo: UIImage?
    @State private var showCamera = false
    @State private var observation: FieldObservation?
    @State private var note = ""
    @State private var savedFlash = false
    @State private var saveError: Tr?
    @State private var open: FieldCheckRecord?
    /** the check just saved, which a signed-in resident can send to the refuge office */
    @State private var lastSaved: FieldCheckRecord?

    var body: some View {
        let pass = model.store.latest
        VStack(spacing: 0) {
            HeaderBand(title: L.reportTitle2.in(lang))
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(L.reportIntro.in(lang)).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)

                    SectionTitle(text: "1. \(L.step1.in(lang))")
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                        ForEach(FieldObservation.allCases, id: \.self) { o in
                            ChoiceTile(obs: o, selected: observation == o) {
                                withAnimation(.settle) { observation = o }
                            }
                        }
                    }

                    SectionTitle(text: "2. \(L.step2.in(lang))")
                    photoArea

                    if observation != nil {
                        comparison(pass).transition(.opacity.combined(with: .move(edge: .bottom)))
                    }

                    TextField("", text: $note, prompt: Text(L.note.in(lang)).foregroundStyle(Pal.ink3), axis: .vertical)
                        .font(.body)
                        .lineLimit(1...4)
                        .padding(14)
                        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.ruleStrong, lineWidth: 1))

                    let canSave = observation != nil && location.usableFix != nil
                    Button(L.sendCheck.in(lang)) { save(pass) }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(!canSave)
                        .opacity(canSave ? 1 : 0.45)
                    if savedFlash {
                        Label(L.saved.in(lang), systemImage: "checkmark").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.green)
                    }
                    if let lastSaved, !lastSaved.isDeleted { SendToOffice(check: lastSaved) }
                    if let saveError {
                        Label(saveError.in(lang), systemImage: "exclamationmark.triangle.fill")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Pal.alert)
                    }

                    savedList
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 18)
                .animation(.settle, value: observation)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Pal.sand)
        }
        .background(Pal.sand)
        .fullScreenCover(isPresented: $showCamera) { CameraPicker(image: $photo).ignoresSafeArea() }
        .sheet(item: $open) { c in CheckDetail(check: c).presentationDetents([.medium, .large]) }
        .onAppear {
            location.start()
            if let o = LaunchArgs.value("-checkObs") { observation = FieldObservation(rawValue: o) }
        }
        .onDisappear { location.stop() }
    }

    var photoArea: some View {
        Button { showCamera = true } label: {
            ZStack {
                if let photo {
                    Image(uiImage: photo).resizable().scaledToFill()
                } else {
                    VStack(spacing: 6) {
                        Image(systemName: "camera.fill").font(.system(size: 28, weight: .semibold)).foregroundStyle(Pal.green)
                        Text(L.takePhoto.in(lang)).font(.headline).foregroundStyle(Pal.green)
                        Text(L.photoOptional.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: photo == nil ? 130 : 220)
            .clipped()
            .background(Pal.paper)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous)
                .stroke(Pal.ruleStrong, style: StrokeStyle(lineWidth: 1.5, dash: photo == nil ? [6, 4] : [])))
            .overlay(alignment: .bottomTrailing) {
                if photo != nil {
                    Label(L.retake.in(lang), systemImage: "camera").font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(Pal.paper, in: Capsule()).padding(10)
                }
            }
        }
        .buttonStyle(PressStyle())
    }

    func reading(_ pass: Pass) -> SpotReading? {
        guard let l = location.usableFix else { return nil }
        return spotReading(map: model.store.waterMap(for: pass), at: LonLat(l.coordinate), passDate: pass.date)
    }

    @ViewBuilder func comparison(_ pass: Pass) -> some View {
        PanelCard {
            VStack(alignment: .leading, spacing: 8) {
                if let l = location.usableFix, let r = reading(pass), let o = observation {
                    let a = agreement(o, r)
                    Label {
                        Text(a.plain.in(lang)).font(Typo.panel(21))
                    } icon: {
                        Image(systemName: a.symbol).font(.title2).foregroundStyle(a.tone)
                    }
                    (Text(L.satSaw(lang, ["date": lang.longDate(pass.date, weekday: false)]) + " ").foregroundStyle(Pal.ink2) +
                        Text(r.radarSays.in(lang)).fontWeight(.semibold))
                        .font(.body)
                    if a == .agrees { Text(L.evidenceNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3) }
                    Hairline().padding(.vertical, 2)
                    Text("\(L.whereYouAre.in(lang)): " + formatCoordinate(lat: l.coordinate.latitude, lon: l.coordinate.longitude, lang: lang))
                        .font(.caption.monospacedDigit()).foregroundStyle(Pal.ink3)
                    if location.isSimulated {
                        Text(L.simulatedLocation.in(lang)).font(.caption).foregroundStyle(Pal.ink3)
                    }
                } else {
                    Label((location.failed || location.status == .denied ? L.noLocation : L.locating).in(lang), systemImage: "location")
                        .font(.body).foregroundStyle(Pal.ink2)
                }
            }
        }
    }

    func save(_ pass: Pass) {
        // a check without a real position is not evidence: never record 0,0
        guard let o = observation, let l = location.usableFix else { return }
        let r = reading(pass) ?? .outside
        let rec = FieldCheckRecord(lat: l.coordinate.latitude, lon: l.coordinate.longitude, observation: o, note: note,
                                   radarReading: r.key, agreement: agreement(o, r), passDate: pass.date, passCode: pass.code,
                                   simulatedLocation: location.isSimulated, photo: photo?.jpegForCheck())
        context.insert(rec)
        do {
            try context.save()
        } catch {
            context.delete(rec)
            Log.checks.error("Saving a field check failed: \(String(describing: error), privacy: .public)")
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            withAnimation(.settle) { saveError = L.saveFailed; savedFlash = false }
            return
        }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        withAnimation(.settle) {
            photo = nil
            observation = nil
            note = ""
            saveError = nil
            savedFlash = true
            lastSaved = rec
        }
        Task { try? await Task.sleep(for: .seconds(3)); withAnimation { savedFlash = false } }
    }

    func delete(_ c: FieldCheckRecord) {
        if lastSaved?.id == c.id { lastSaved = nil }
        context.delete(c)
        do {
            try context.save()
            saveError = nil
        } catch {
            context.rollback()
            Log.checks.error("Deleting a field check failed: \(String(describing: error), privacy: .public)")
            withAnimation(.settle) { saveError = L.deleteFailed }
        }
    }

    var savedList: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionTitle(text: L.yourReports.in(lang)).padding(.top, 8)
            if checks.isEmpty {
                Text(L.noChecks.in(lang)).font(.body).foregroundStyle(Pal.ink3)
            } else {
                VStack(spacing: 0) {
                    ForEach(Array(checks.enumerated()), id: \.element.id) { i, c in
                        if i > 0 { Hairline().padding(.leading, 80) }
                        Button { open = c } label: { CheckRow(check: c) }
                            .buttonStyle(PressStyle())
                            .accessibilityIdentifier("checkRow")
                            .contextMenu {
                                Button(role: .destructive) { delete(c) } label: { Label(L.delete.in(lang), systemImage: "trash") }
                            }
                    }
                }
                .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
            }
        }
    }
}

/// A large text button for what you see. Water and dry carry the same patterns the maps use.
struct ChoiceTile: View {
    @Environment(\.lang) var lang
    let obs: FieldObservation
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                if let k = obs.swatch { Swatch(kind: k, size: 18) }
                Text(obs.title.in(lang)).font(.headline).foregroundStyle(Pal.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if selected { Image(systemName: "checkmark").font(.subheadline.weight(.bold)).foregroundStyle(Pal.green) }
            }
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
            .background(selected ? Pal.greenWash : Pal.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(selected ? Pal.green : Pal.rule, lineWidth: selected ? 2 : 1))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(obs.title.in(lang))
        .accessibilityAddTraits(selected ? [.isSelected, .isButton] : .isButton)
    }
}

struct CheckRow: View {
    @Environment(\.lang) var lang
    let check: FieldCheckRecord

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Group {
                if let d = check.photo, let img = UIImage(data: d) {
                    Image(uiImage: img).resizable().scaledToFill()
                } else {
                    ZStack {
                        Pal.paperDim
                        if let k = check.obs.swatch { Swatch(kind: k, size: 26) }
                    }
                }
            }
            .frame(width: 56, height: 56)
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text(check.obs.title.in(lang)).font(.headline)
                Label(check.agree.plain.in(lang), systemImage: check.agree.symbol)
                    .font(.subheadline).foregroundStyle(check.agree.tone).lineLimit(2)
                Text(check.date.formatted(.dateTime.day().month(.wide).hour().minute().locale(lang.locale)))
                    .font(.caption).foregroundStyle(Pal.ink3)
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Pal.ruleStrong)
        }
        .padding(12)
        .contentShape(Rectangle())
    }
}
