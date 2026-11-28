import RealityKit
import SwiftUI
import TownLensKit

struct ARScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var ar: ARController?

    var body: some View {
        VStack(spacing: 0) {
            HeaderBand(title: L.threeD.in(lang), subtitle: L.threeDIntro.in(lang))
            ZStack(alignment: .top) {
                if let ar {
                    ARViewContainer(controller: ar)
                    hint(ar).padding(.top, 10)
                    if ar.loading { ProgressView().tint(Pal.green).frame(maxHeight: .infinity) }
                }
            }
            .frame(maxHeight: .infinity)
            .clipped()
            if let ar { ARControls(ar: ar) }
        }
        .background(Pal.sand)
        .onAppear {
            if ar == nil {
                let c = ARController(store: model.store)
                let a = ProcessInfo.processInfo.arguments
                if let i = a.firstIndex(of: "-arMonth"), i + 1 < a.count, let m = Int(a[i + 1]) { c.monthIndex = m }
                if a.contains("-arCut") { c.cutOn = true }
                if a.contains("-arLevel") { c.mode = .level; c.levelDelta = 1.5 }
                ar = c
            }
        }
        .onDisappear { ar?.pause() }
    }

    func hint(_ ar: ARController) -> some View {
        let t = !ar.isAR ? L.arPreview : ar.placed ? L.arPlaced : L.arHint
        return Text(t.in(lang))
            .font(.footnote)
            .foregroundStyle(Pal.ink2)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(Pal.paper, in: Capsule())
            .overlay(Capsule().stroke(Pal.ruleStrong, lineWidth: 1))
            .padding(.horizontal, 20)
    }
}

struct ARViewContainer: UIViewRepresentable {
    let controller: ARController
    func makeUIView(context: Context) -> ARView { controller.makeView() }
    func updateUIView(_ v: ARView, context: Context) {}
}

/// The month slider is the screen; the simulation, the cut and the surface sit behind "Ver detalles".
struct ARControls: View {
    @Environment(\.lang) var lang
    @Bindable var ar: ARController

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if ar.mode == .month { monthControl } else { levelControl }
            DetailsDisclosure {
                Picker("", selection: $ar.mode) {
                    Text(L.month.in(lang)).tag(ARController.WaterMode.month)
                    Text(L.waterLevel.in(lang)).tag(ARController.WaterMode.level)
                }
                .pickerStyle(.segmented)
                Toggle(L.crossSection.in(lang), isOn: $ar.cutOn.animation(.settle))
                    .tint(Pal.green)
                if ar.cutOn {
                    Slider(value: $ar.cut, in: 0.05...1).tint(Pal.green)
                        .accessibilityLabel(L.crossSection.in(lang))
                }
                Picker(L.skin.in(lang), selection: $ar.skin) {
                    Text(L.skinPhoto.in(lang)).tag(ARController.Skin.photo)
                    Text(L.skinCover.in(lang)).tag(ARController.Skin.cover)
                    Text(L.skinPlain.in(lang)).tag(ARController.Skin.relief)
                }
                .pickerStyle(.segmented)
                if let f = ar.months.indices.contains(ar.monthIndex) ? ar.months[ar.monthIndex] : nil, ar.mode == .month {
                    Text("\(lang.num(f.ha)) ha \(L.ofOpenWater.in(lang))")
                }
                if ar.mode == .level {
                    Text("\(ar.levelDelta >= 0 ? "+" : "−")\(String(format: "%.1f", abs(ar.levelDelta))) m, \(lang.num(ar.levelHa)) ha")
                }
                Text(L.arBedNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3).fixedSize(horizontal: false, vertical: true)
                if ar.isAR && ar.placed {
                    Button(L.replace.in(lang)) { ar.reset() }.buttonStyle(QuietButtonStyle())
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(Pal.paper)
        .overlay(alignment: .top) { Rectangle().fill(Pal.cedar.opacity(0.55)).frame(height: 1.2) }
    }

    var monthControl: some View {
        let f = ar.months.indices.contains(ar.monthIndex) ? ar.months[ar.monthIndex] : nil
        return VStack(alignment: .leading, spacing: 4) {
            if let f {
                Text(lang.monthName(f.label)).font(Typo.title)
                if let v = f.vsNormal {
                    Text(v < -0.58 ? (lang == .es ? "Mucho menos agua de lo normal" : "Much less water than normal")
                         : v < -0.15 ? (lang == .es ? "Menos agua de lo normal" : "Less water than normal")
                         : v <= 0.15 ? (lang == .es ? "Agua normal para el mes" : "Normal water for the month")
                         : (lang == .es ? "Más agua de lo normal" : "More water than normal"))
                        .font(.body).foregroundStyle(f.belowNormal ? Pal.dry : Pal.ink2)
                }
            }
            Slider(value: Binding(get: { Double(ar.monthIndex) }, set: { ar.monthIndex = Int($0.rounded()) }),
                   in: 0...Double(max(1, ar.months.count - 1)), step: 1)
                .tint(Pal.green)
                .accessibilityLabel(L.month.in(lang))
                .accessibilityValue(f.map { lang.monthName($0.label) } ?? "")
            HStack {
                Text(ar.months.first.map { lang.monthName($0.label) } ?? "")
                Spacer()
                Text(ar.months.last.map { lang.monthName($0.label) } ?? "")
            }
            .font(.caption).foregroundStyle(Pal.ink3)
        }
    }

    /// The level said in words: radar never measures depth, so the screen never shows metres.
    var levelControl: some View {
        let d = ar.levelDelta
        let words: String = d < -0.5 ? (lang == .es ? "Más baja que la laguna de siempre" : "Lower than the usual lagoon")
            : d <= 0.5 ? (lang == .es ? "Como la laguna de siempre" : "Like the usual lagoon")
            : d <= 2 ? (lang == .es ? "Un poco más llena: el agua se extiende" : "A bit fuller: the water spreads")
            : (lang == .es ? "Mucho más llena: se inundan las zonas bajas" : "Much fuller: the low areas flood")
        return VStack(alignment: .leading, spacing: 4) {
            Text(words).font(Typo.title)
            Slider(value: $ar.levelDelta, in: -2...4, step: 0.25).tint(Pal.green)
                .accessibilityLabel(L.waterLevel.in(lang))
                .accessibilityValue(words)
            Text(L.waterLevelNote.in(lang)).font(.caption).foregroundStyle(Pal.ink3)
        }
    }
}
