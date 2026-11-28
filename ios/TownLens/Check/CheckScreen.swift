import SwiftData
import SwiftUI
import TownLensKit

extension FieldObservation {
    var title: Tr {
        switch self {
        case .water: L.obsWater
        case .dry: L.obsDry
        case .canal: L.obsCanal
        case .fire: L.obsFire
        case .pollution: L.obsPollution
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
    var text: Tr {
        switch self {
        case .agrees: L.agrees
        case .disagrees: L.disagrees
        case .notComparable: L.notComparable
        }
    }

    var tone: Color {
        switch self {
        case .agrees: Ink.bone
        case .disagrees: Ink.amber
        case .notComparable: Ink.muted
        }
    }
}

/// Field check: photo, what you see, and whether the radar agrees at that exact spot.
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
            Header()
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(L.checkTitle.in(lang)).font(Typo.headline)
                        Text(L.checkIntro.in(lang)).font(Typo.serif(16)).foregroundStyle(Ink.muted)
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 14)

                    photoArea.padding(.horizontal, 20)

                    VStack(alignment: .leading, spacing: 8) {
                        Text(L.whatSee.in(lang)).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                            ForEach(FieldObservation.allCases, id: \.self) { o in
                                let on = observation == o
                                Button {
                                    withAnimation(.settle) { observation = o }
                                } label: {
                                    Text(o.title.in(lang))
                                        .font(Typo.serif(16))
                                        .foregroundStyle(on ? Ink.ground : Ink.bone)
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 9)
                                        .background(on ? Ink.bone : Ink.ground)
                                        .overlay(Rectangle().stroke(on ? Ink.bone : Ink.hairlineStrong, lineWidth: 1))
                                }
                                .buttonStyle(.plain)
                                .accessibilityAddTraits(on ? .isSelected : [])
                            }
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 14)

                    comparison(pass).padding(.horizontal, 20).padding(.top, 14)

                    TextField("", text: $note, prompt: Text(L.note.in(lang)).foregroundStyle(Ink.faint), axis: .vertical)
                        .font(Typo.serif(16))
                        .lineLimit(1...3)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                        .overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1))
                        .padding(.horizontal, 20)
                        .padding(.top, 14)

                    Button(L.save.in(lang)) { save(pass) }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(observation == nil)
                        .opacity(observation == nil ? 0.4 : 1)
                        .padding(.horizontal, 20)
                        .padding(.top, 14)
                    if savedFlash {
                        Text(L.saved.in(lang)).font(Typo.serif(15, italic: true)).foregroundStyle(Ink.muted)
                            .padding(.horizontal, 20).padding(.top, 6)
                    }

                    Hairline().padding(.top, 18)
                    savedList
                }
                .padding(.bottom, 20)
            }
            .scrollDismissesKeyboard(.interactively)
        }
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
                    VStack(spacing: 8) {
                        Image(systemName: "camera").font(.system(size: 26, weight: .light))
                        Text(L.takePhoto.in(lang)).font(Typo.serif(17))
                    }
                    .foregroundStyle(Ink.muted)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: photo == nil ? 120 : 220)
            .clipped()
            .background(Ink.panel)
            .overlay(Rectangle().stroke(Ink.hairlineStrong, style: StrokeStyle(lineWidth: 1, dash: photo == nil ? [4, 3] : [])))
            .overlay(alignment: .bottomTrailing) {
                if photo != nil {
                    Text(L.retake.in(lang)).font(Typo.serif(14)).padding(.horizontal, 8).padding(.vertical, 3)
                        .background(Ink.panel).overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1)).padding(8)
                }
            }
        }
        .buttonStyle(.plain)
    }

    func reading(_ pass: Pass) -> SpotReading? {
        guard let l = location.location else { return nil }
        return spotReading(map: model.store.waterMap(for: pass), at: LonLat(l.coordinate), passDate: pass.date)
    }

    @ViewBuilder func comparison(_ pass: Pass) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let l = location.location, let r = reading(pass) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(L.radarAt(lang, ["date": lang.date(pass.date, year: false)])).font(Typo.serif(17, italic: true)).foregroundStyle(Ink.muted)
                    Text(r.radarSays.in(lang)).font(Typo.serif(17)).foregroundStyle(r.isWet ? Ink.waterInk : { if case .drained = r { return Ink.dry } else { return Ink.bone } }())
                }
                if let o = observation {
                    let a = agreement(o, r)
                    Text(a.text.in(lang)).font(Typo.serif(20)).foregroundStyle(a.tone)
                    if a == .agrees { Text(L.evidenceNote.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint) }
                }
                HStack(spacing: 8) {
                    Text(String(format: "%.5f° N, %.5f° %@  ±%.0f m", l.coordinate.latitude, abs(l.coordinate.longitude), lang == .es ? "O" : "W", l.horizontalAccuracy))
                        .font(Typo.recordSmall).foregroundStyle(Ink.faint)
                }
                if location.isSimulated {
                    Text(L.simulatedLocation.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint)
                }
            } else {
                Text((location.failed || location.status == .denied ? L.noLocation : L.locating).in(lang))
                    .font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Ink.panel)
        .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
        .animation(.settle, value: observation)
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
        VStack(alignment: .leading, spacing: 0) {
            Text(L.savedChecks.in(lang)).font(Typo.title).padding(.horizontal, 20).padding(.top, 14).padding(.bottom, 8)
            if checks.isEmpty {
                Text(L.noChecks.in(lang)).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted).padding(.horizontal, 20)
            }
            ForEach(checks) { c in
                Button { open = c } label: { CheckRow(check: c) }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("checkRow")
                    .contextMenu {
                        Button(role: .destructive) { context.delete(c); try? context.save() } label: { Label(L.delete.in(lang), systemImage: "trash") }
                    }
            }
        }
    }
}

struct CheckRow: View {
    @Environment(\.lang) var lang
    let check: FieldCheckRecord

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Group {
                if let d = check.photo, let img = UIImage(data: d) {
                    Image(uiImage: img).resizable().scaledToFill()
                } else {
                    Rectangle().fill(Ink.panelRaised)
                }
            }
            .frame(width: 52, height: 52)
            .clipped()
            .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline) {
                    Text(check.obs.title.in(lang)).font(Typo.serif(17))
                    Spacer()
                    Text(check.date.formatted(.dateTime.day().month(.abbreviated).hour().minute().locale(lang.locale)))
                        .font(Typo.recordSmall).foregroundStyle(Ink.faint)
                }
                Text(check.agree.text.in(lang)).font(Typo.serif(15, italic: true)).foregroundStyle(check.agree.tone).lineLimit(1)
                Text(String(format: "%.4f° N, %.4f° W", check.lat, abs(check.lon))).font(Typo.recordSmall).foregroundStyle(Ink.faint)
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .overlay(alignment: .bottom) { Hairline().padding(.horizontal, 20) }
        .contentShape(Rectangle())
    }
}
