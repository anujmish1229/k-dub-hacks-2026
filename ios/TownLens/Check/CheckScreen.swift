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

    var tone: Color {
        switch self {
        case .water: Pal.water
        case .dry: Pal.dry
        case .canal: Pal.cedar
        case .fire: Pal.alert
        case .pollution: Pal.ink2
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
    @State private var open: FieldCheckRecord?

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

                    Button(L.sendCheck.in(lang)) { save(pass) }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(observation == nil)
                        .opacity(observation == nil ? 0.45 : 1)
                    if savedFlash {
                        Label(L.saved.in(lang), systemImage: "checkmark").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.green)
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
            let a = ProcessInfo.processInfo.arguments
            if let i = a.firstIndex(of: "-checkObs"), i + 1 < a.count { observation = FieldObservation(rawValue: a[i + 1]) }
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
        guard let l = location.location else { return nil }
        return spotReading(map: model.store.waterMap(for: pass), at: LonLat(l.coordinate), passDate: pass.date)
    }

    @ViewBuilder func comparison(_ pass: Pass) -> some View {
        PanelCard {
            VStack(alignment: .leading, spacing: 8) {
                if let l = location.location, let r = reading(pass), let o = observation {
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
                    Text("\(L.whereYouAre.in(lang)): " + String(format: "%.5f° N, %.5f° %@", l.coordinate.latitude, abs(l.coordinate.longitude), lang == .es ? "O" : "W"))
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
        guard let o = observation else { return }
        let l = location.location
        let r = reading(pass) ?? .outside
        let rec = FieldCheckRecord(lat: l?.coordinate.latitude ?? 0, lon: l?.coordinate.longitude ?? 0, observation: o, note: note,
                                   radarReading: r.key, agreement: agreement(o, r), passDate: pass.date, passCode: pass.code,
                                   simulatedLocation: location.isSimulated, photo: photo?.jpegForCheck())
        context.insert(rec)
        try? context.save()
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        withAnimation(.settle) {
            photo = nil
            observation = nil
            note = ""
            savedFlash = true
        }
        Task { try? await Task.sleep(for: .seconds(3)); withAnimation { savedFlash = false } }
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
                                Button(role: .destructive) { context.delete(c); try? context.save() } label: { Label(L.delete.in(lang), systemImage: "trash") }
                            }
                    }
                }
                .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
            }
        }
    }
}

/// A big picture button for what you see.
struct ChoiceTile: View {
    @Environment(\.lang) var lang
    let obs: FieldObservation
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 10) {
                Roundel(symbol: obs.symbol, tone: selected ? Pal.green : Pal.green.opacity(0.85), size: 46)
                Text(obs.title.in(lang)).font(.headline).foregroundStyle(Pal.ink).multilineTextAlignment(.leading)
            }
            .padding(14)
            .frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
            .background(selected ? Pal.greenWash : Pal.paper, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(selected ? Pal.green : Pal.cedar.opacity(0.45), lineWidth: selected ? 2.5 : 1.2))
            .overlay(alignment: .topTrailing) {
                if selected {
                    Image(systemName: "checkmark.circle.fill").font(.title3).foregroundStyle(Pal.green).padding(10)
                }
            }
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
                    Image(systemName: check.obs.symbol).font(.title3).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).background(Pal.green)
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
