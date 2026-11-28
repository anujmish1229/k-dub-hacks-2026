import SwiftUI

// DESIGN.md: pure black ground, #0c0c0c plates with 1px hairlines, square corners, no shadows,
// EB Garamond (italic names, roman statements), IBM Plex Mono for record data, colour only as evidence.

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255, opacity: opacity)
    }
}

enum Ink {
    static let ground = Color(hex: 0x000000)
    static let panel = Color(hex: 0x0c0c0c)
    static let panelRaised = Color(hex: 0x151515)
    static let selected = Color(hex: 0x1c1c1c)
    static let hairline = Color(hex: 0x262626)
    static let hairlineStrong = Color(hex: 0x3a3a3a)
    static let bone = Color(hex: 0xf2f0ea)
    static let muted = Color(hex: 0xa3a09a)
    static let faint = Color(hex: 0x8a8781)
    // evidence
    static let water = Color(hex: 0x2f8ad6)
    static let waterInk = Color(hex: 0x8ab6ff)
    static let veg = Color(hex: 0x7fb0ff)
    static let dry = Color(hex: 0xd29a4e)
    static let amber = Color(hex: 0xf5a524)
    static let red = Color(hex: 0xef5a5f)
    // report
    static let paper = Color(hex: 0xfbfaf7)
    static let paperInk = Color(hex: 0x111111)
}

enum Typo {
    static func serif(_ size: CGFloat, italic: Bool = false) -> Font {
        .custom(italic ? "EBGaramond-Italic" : "EBGaramond-Regular", fixedSize: size)
    }
    static func mono(_ size: CGFloat) -> Font { .custom("IBMPlexMono-Regular", fixedSize: size).monospacedDigit() }

    static let display = serif(118)
    static let headline = serif(24, italic: true)
    static let title = serif(19, italic: true)
    static let body = serif(16)
    static let label = serif(15, italic: true)
    static let record = mono(13)
    static let recordSmall = mono(11)
}

/// The exponential ease-out from DESIGN.md (cubic-bezier(0.16, 1, 0.3, 1)).
extension Animation {
    static let settle = Animation.timingCurve(0.16, 1, 0.3, 1, duration: 0.52)
}

// MARK: - Components

struct Hairline: View {
    var color: Color = Ink.hairline
    var body: some View { Rectangle().fill(color).frame(height: 1) }
}

/// A floating plate: panel fill, 1px hairline, square corners, no shadow.
struct Plate<Content: View>: View {
    var border: Color = Ink.hairline
    @ViewBuilder var content: Content
    var body: some View {
        content
            .background(Ink.panel)
            .overlay(Rectangle().stroke(border, lineWidth: 1))
    }
}

/// The one bone-filled button per surface.
struct PrimaryButtonStyle: ButtonStyle {
    var full = true
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Typo.serif(18))
            .foregroundStyle(Ink.ground)
            .padding(.vertical, 12)
            .padding(.horizontal, 16)
            .frame(maxWidth: full ? .infinity : nil)
            .background(configuration.isPressed ? Color.white : Ink.bone)
            .contentShape(Rectangle())
    }
}

struct OutlineButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Typo.serif(16))
            .foregroundStyle(Ink.bone)
            .padding(.vertical, 8)
            .padding(.horizontal, 12)
            .background(configuration.isPressed ? Ink.selected : Color.clear)
            .overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1))
            .contentShape(Rectangle())
    }
}

/// Text-only control: muted ink that brightens.
struct QuietButtonStyle: ButtonStyle {
    var italic = true
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Typo.serif(16, italic: italic))
            .foregroundStyle(configuration.isPressed ? Ink.bone : Ink.muted)
            .contentShape(Rectangle())
    }
}

/// "Sample data": neutral, never an evidence colour.
struct SampleLabel: View {
    @Environment(\.lang) var lang
    var body: some View {
        Text(L.sampleBadge.in(lang))
            .font(Typo.serif(12.5))
            .foregroundStyle(Ink.muted)
            .padding(.horizontal, 6)
            .padding(.vertical, 1)
            .overlay(Rectangle().stroke(Ink.hairlineStrong, lineWidth: 1))
    }
}

/// Italic muted key on the left, tabular mono value on the right.
struct LedgerRow<V: View>: View {
    let key: String
    var tone: Color = Ink.bone
    @ViewBuilder var value: V
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
            Text(key).font(Typo.serif(16, italic: true)).foregroundStyle(Ink.muted)
            Spacer(minLength: 8)
            value.font(Typo.record).foregroundStyle(tone).multilineTextAlignment(.trailing)
        }
        .padding(.vertical, 1.5)
    }
}

extension LedgerRow where V == Text {
    init(_ key: String, _ value: String, tone: Color = Ink.bone) {
        self.key = key
        self.tone = tone
        self.value = Text(value)
    }
}

/// Hairline-framed segmented control; the active item inverts to bone.
struct Segmented<T: Hashable>: View {
    let items: [(T, String)]
    @Binding var value: T
    var size: CGFloat = 16
    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, it in
                Button {
                    withAnimation(.settle) { value = it.0 }
                } label: {
                    Text(it.1)
                        .font(Typo.serif(size))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .foregroundStyle(value == it.0 ? Ink.ground : Ink.muted)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 10)
                        .frame(maxWidth: .infinity)
                        .background(value == it.0 ? Ink.bone : Ink.panel)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(value == it.0 ? .isSelected : [])
            }
        }
        .overlay(Rectangle().stroke(Ink.hairline, lineWidth: 1))
    }
}

/// The dotted meter: −30 % … +30 %, one cell per 2 %, the normal band ticked, the reading as a solid block.
struct Meter: View {
    let pct: Int
    let low: Int
    let high: Int
    var body: some View {
        let toIdx: (Int) -> Int = { v in jsRoundI(Double(max(-30, min(30, v)) + 30) / 2) }
        let at = toIdx(pct), lo = toIdx(low), hi = toIdx(high)
        HStack(spacing: 3) {
            ForEach(0..<31, id: \.self) { i in
                if i == at {
                    Rectangle().fill(pct < low ? Ink.dry : pct > high ? Ink.water : Ink.bone).frame(width: 7, height: 12)
                } else if i == lo || i == hi {
                    Rectangle().fill(Ink.muted).frame(width: 1, height: 12)
                } else {
                    Rectangle().fill(i > lo && i < hi ? Ink.muted : Ink.faint.opacity(0.6)).frame(width: 2, height: 2)
                }
            }
        }
        .frame(height: 12)
        .accessibilityHidden(true)
    }
}

func jsRoundI(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

/// Square-dot swatches in the evidence patterns (the Hatch Rule: never colour alone).
struct Swatch: View {
    enum Kind { case open, veg, dry, drained, none }
    let kind: Kind
    var size: CGFloat = 12
    var body: some View {
        Canvas { ctx, sz in
            switch kind {
            case .open: ctx.fill(Path(CGRect(origin: .zero, size: sz)), with: .color(Ink.water))
            case .none: ctx.fill(Path(CGRect(origin: .zero, size: sz)), with: .color(Ink.faint))
            case .veg:
                for x in stride(from: 0, to: sz.width, by: 3) {
                    for y in stride(from: 0, to: sz.height, by: 3) where Int(x / 3 + y / 3) % 2 == 0 {
                        ctx.fill(Path(CGRect(x: x, y: y, width: 1.5, height: 1.5)), with: .color(Ink.veg))
                    }
                }
            case .dry, .drained:
                var p = Path()
                for o in stride(from: -sz.height, to: sz.width, by: 4) {
                    p.move(to: CGPoint(x: o, y: sz.height)); p.addLine(to: CGPoint(x: o + sz.height, y: 0))
                }
                ctx.stroke(p, with: .color(Ink.dry), lineWidth: 1.5)
            }
        }
        .frame(width: size, height: size)
        .clipped()
        .accessibilityHidden(true)
    }
}

/// Apply the app's base type and ink.
struct TownLensBase: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(Typo.body)
            .foregroundStyle(Ink.bone)
            .tint(Ink.bone)
            .preferredColorScheme(.dark)
    }
}
