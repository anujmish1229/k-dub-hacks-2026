import RealityKit
import SwiftUI
import TownLensKit

struct ARScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var ar: ARController?

    var body: some View {
        VStack(spacing: 0) {
            Header()
            ZStack(alignment: .top) {
                if let ar {
                    ARViewContainer(controller: ar).ignoresSafeArea(edges: [])
                    hint(ar).padding(.top, 10)
                    if ar.loading { ProgressView().tint(Ink.bone).frame(maxHeight: .infinity) }
                }
            }
            .frame(maxHeight: .infinity)
            .clipped()
            if let ar { ARControls(ar: ar) }
        }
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
            .font(Typo.serif(14, italic: true))
            .foregroundStyle(Ink.muted)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(Ink.panel)
            .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
            .padding(.horizontal, 20)
    }
}

struct ARViewContainer: UIViewRepresentable {
    let controller: ARController
    func makeUIView(context: Context) -> ARView { controller.makeView() }
    func updateUIView(_ v: ARView, context: Context) {}
}

/// Month (the lagoon fills and empties), water level (a simulation), cross-section, surface.
struct ARControls: View {
    @Environment(\.lang) var lang
    @Bindable var ar: ARController

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Hairline()
            Segmented(items: [(ARController.WaterMode.month, L.month.in(lang)), (.level, L.waterLevel.in(lang))], value: $ar.mode, size: 15)
                .padding(.horizontal, 20)
                .padding(.top, 4)
            switch ar.mode {
            case .month: monthControl
            case .level: levelControl
            }
            HStack(spacing: 10) {
                CheckBox(on: ar.cutOn, label: L.crossSection.in(lang)) { withAnimation(.settle) { ar.cutOn.toggle() } }
                Spacer()
                Segmented(items: [(ARController.Skin.photo, L.skinPhoto.in(lang)), (.cover, L.skinCover.in(lang)), (.relief, L.skinPlain.in(lang))], value: $ar.skin, size: 13)
                    .frame(width: 206)
            }
            .padding(.horizontal, 20)
            if ar.cutOn {
                Slider(value: $ar.cut, in: 0.05...1).padding(.horizontal, 20)
            }
            HStack {
                Text(L.arBedNote.in(lang)).font(Typo.serif(13, italic: true)).foregroundStyle(Ink.faint)
                Spacer()
                if ar.isAR && ar.placed {
                    Button(L.replace.in(lang)) { ar.reset() }.buttonStyle(QuietButtonStyle())
                }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 10)
        }
        .background(Ink.panel)
    }

    var monthControl: some View {
        let f = ar.months.indices.contains(ar.monthIndex) ? ar.months[ar.monthIndex] : nil
        return VStack(alignment: .leading, spacing: 4) {
            if let f {
                HStack(alignment: .firstTextBaseline) {
                    Text(lang.monthName(f.label)).font(Typo.serif(19, italic: true))
                    Spacer()
                    Text("\(lang.num(f.ha)) ha").font(Typo.record).foregroundStyle(f.belowNormal ? Ink.dry : Ink.waterInk)
                }
            }
            Slider(value: Binding(get: { Double(ar.monthIndex) }, set: { ar.monthIndex = Int($0.rounded()) }),
                   in: 0...Double(max(1, ar.months.count - 1)), step: 1)
            HStack {
                Text(ar.months.first.map { lang.monthName($0.label) } ?? "")
                Spacer()
                Text(ar.months.last.map { lang.monthName($0.label) } ?? "")
            }
            .font(Typo.serif(12.5, italic: true)).foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 20)
    }

    var levelControl: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text("\(ar.levelDelta >= 0 ? "+" : "−")\(String(format: "%.1f", abs(ar.levelDelta))) m").font(Typo.serif(19, italic: true))
                Spacer()
                Text("\(lang.num(ar.levelHa)) ha").font(Typo.record).foregroundStyle(Ink.waterInk)
            }
            Slider(value: $ar.levelDelta, in: -2...4, step: 0.25)
            Text(L.waterLevelNote.in(lang)).font(Typo.serif(12.5, italic: true)).foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 20)
    }
}

/// A square hairline checkbox (no rounded switch).
struct CheckBox: View {
    let on: Bool
    let label: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                ZStack {
                    Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1)
                    if on { Rectangle().fill(Ink.bone).padding(2) }
                }
                .frame(width: 14, height: 14)
                Text(label).font(Typo.serif(16)).foregroundStyle(Ink.bone)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
