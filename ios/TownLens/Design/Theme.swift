import SwiftUI

// The refuge panel: every screen reads like one of SINAC's interpretive panels in Caño Negro.
// Printed panel paper on a sand ground, a forest-green header band, a thin cedar rule, ink type.
// Colour on the picture and answers is evidence only: water blue, normal water pale, drier terracotta.

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255, opacity: opacity)
    }
}

enum Pal {
    // the same palette as the website (web/src/index.css)
    static let sand = Color(hex: 0xF5F2EA)      // ground
    static let paper = Color(hex: 0xFFFFFF)     // cards, panels
    static let paperDim = Color(hex: 0xFAF8F3)
    // the one action colour: the residents' lagoon teal, as on the website's /hoy
    static let green = Color(hex: 0x0E5A6A)
    static let greenDeep = Color(hex: 0x0A4552)
    static let greenWash = Color(hex: 0xE0EEF0)
    static let cedar = Color(hex: 0xCFC7B6)     // card edges
    static let rule = Color(hex: 0xE3DDD0)
    static let ruleStrong = Color(hex: 0xCFC7B6)
    static let ink = Color(hex: 0x15201B)
    static let ink2 = Color(hex: 0x55605A)
    static let ink3 = Color(hex: 0x66706A)
    // data
    static let water = Color(hex: 0x2B6CB0)
    static let waterPale = Color(hex: 0xA9C6E6)
    static let riverLine = Color(hex: 0xC5D7EA)
    static let waterInk = Color(hex: 0x1F5A99)
    static let dry = Color(hex: 0xB4532A)
    static let dryWash = Color(hex: 0xF5E5DC)
    static let land = Color(hex: 0xE9ECDF)
    static let alert = Color(hex: 0xC0392B)
}

/// The old evidence colours, still used by the satellite-map overlays and the PDF report.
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
    static let water = Color(hex: 0x2f8ad6)
    static let waterInk = Color(hex: 0x8ab6ff)
    static let veg = Color(hex: 0x7fb0ff)
    static let dry = Color(hex: 0xd29a4e)
    static let amber = Color(hex: 0xf5a524)
    static let red = Color(hex: 0xef5a5f)
    static let paper = Color(hex: 0xfbfaf7)
    static let paperInk = Color(hex: 0x111111)
}

/// Atkinson Hyperlegible (designed for low-vision readers) for panel titles and the big sentence; SF for the UI.
/// Every size follows the phone's text size setting.
enum Typo {
    static func panel(_ size: CGFloat, bold: Bool = true, relativeTo style: Font.TextStyle = .title2) -> Font {
        .custom(bold ? "AtkinsonHyperlegible-Bold" : "AtkinsonHyperlegible-Regular", size: size, relativeTo: style)
    }

    // the report PDF and the widget use these fixed sizes
    static func serif(_ size: CGFloat, italic: Bool = false) -> Font {
        .custom(italic ? "AtkinsonHyperlegible-Regular" : "AtkinsonHyperlegible-Regular", fixedSize: size)
    }
    static func mono(_ size: CGFloat) -> Font { .system(size: size, design: .default).monospacedDigit() }

    static let display = panel(30, relativeTo: .largeTitle)
    static let sentence = panel(27, relativeTo: .title)
    static let title = panel(21, relativeTo: .title2)
    static let headline = panel(24, relativeTo: .title)
    static let record = Font.footnote.monospacedDigit()
    static let recordSmall = Font.caption.monospacedDigit()
}

extension Animation {
    /// exponential ease-out
    static let settle = Animation.timingCurve(0.16, 1, 0.3, 1, duration: 0.52)
}

// MARK: - Panel parts

/// The top of every screen (like the website's top bar): the title with a small control on its row,
/// the date beneath with the screen's one action beside it. At accessibility sizes the rows stack and the
/// title stays the largest text.
struct HeaderBand<Trailing: View, Action: View>: View {
    @Environment(\.dynamicTypeSize) var typeSize
    let title: String
    var subtitle: String?
    @ViewBuilder var trailing: Trailing
    @ViewBuilder var action: Action

    var titleText: some View {
        Text(title).font(Typo.display).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
            .fixedSize(horizontal: false, vertical: true)
    }

    var subtitleText: some View {
        Text(subtitle ?? "").font(.subheadline).foregroundStyle(Pal.ink2)
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            .fixedSize(horizontal: false, vertical: true)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .center, spacing: 12) {
                titleText
                Spacer(minLength: 8)
                trailing.dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            }
            if typeSize.isAccessibilitySize {
                if subtitle != nil { subtitleText }
                action.dynamicTypeSize(...DynamicTypeSize.accessibility1)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    if subtitle != nil { subtitleText }
                    Spacer(minLength: 8)
                    action
                }
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 6)
        .padding(.bottom, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.sand.ignoresSafeArea(edges: .top))
        .overlay(alignment: .bottom) { Rectangle().fill(Pal.rule).frame(height: 1) }
    }
}

extension HeaderBand where Action == EmptyView {
    init(title: String, subtitle: String? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.init(title: title, subtitle: subtitle, trailing: trailing, action: { EmptyView() })
    }
}

extension HeaderBand where Trailing == EmptyView, Action == EmptyView {
    init(title: String, subtitle: String? = nil) {
        self.init(title: title, subtitle: subtitle, trailing: { EmptyView() }, action: { EmptyView() })
    }
}

/// A round white-on-green control for the header band.
struct BandButton: View {
    let symbol: String
    let label: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Pal.green)
                .frame(width: 44, height: 44)
                .background(Circle().fill(Pal.paper))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }
}

/// A printed panel: paper on a thin cedar frame.
struct PanelCard<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
    }
}

/// Section title on the sand ground.
struct SectionTitle: View {
    let text: String
    var body: some View {
        Text(text).font(Typo.title).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.spring(duration: 0.25), value: configuration.isPressed)
    }
}

/// The one green button per screen.
struct PrimaryButtonStyle: ButtonStyle {
    var full = true
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(.white)
            .padding(.vertical, 15)
            .padding(.horizontal, 20)
            .frame(maxWidth: full ? .infinity : nil, minHeight: 50)
            .background(configuration.isPressed ? Pal.greenDeep : Pal.green, in: Capsule())
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.spring(duration: 0.25), value: configuration.isPressed)
    }
}

struct OutlineButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(configuration.isPressed ? Color.white : Pal.ink)
            .padding(.vertical, 13)
            .padding(.horizontal, 18)
            .frame(minHeight: 48)
            .background(configuration.isPressed ? Pal.ink : Color.clear, in: Capsule())
            .overlay(Capsule().stroke(Pal.ink, lineWidth: 2))
            .contentShape(Rectangle())
    }
}

/// Text-only control.
struct QuietButtonStyle: ButtonStyle {
    var italic = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(configuration.isPressed ? Pal.greenDeep : Pal.green)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
    }
}

/// "Datos de ejemplo": neutral, never an evidence colour.
struct SampleLabel: View {
    @Environment(\.lang) var lang
    var body: some View {
        Text(L.sampleBadge.in(lang))
            .font(.caption.weight(.semibold))
            .foregroundStyle(Pal.ink2)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Pal.paperDim, in: Capsule())
            .overlay(Capsule().stroke(Pal.ruleStrong, lineWidth: 1))
    }
}

/// Key on the left, value on the right (inside "Ver detalles").
struct LedgerRow<V: View>: View {
    let key: String
    var tone: Color = Pal.ink
    @ViewBuilder var value: V
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
            Text(key).font(.subheadline).foregroundStyle(Pal.ink2)
            Spacer(minLength: 8)
            value.font(.subheadline.monospacedDigit().weight(.semibold)).foregroundStyle(tone).multilineTextAlignment(.trailing)
        }
        .padding(.vertical, 4)
    }
}

extension LedgerRow where V == Text {
    init(_ key: String, _ value: String, tone: Color = Pal.ink) {
        self.key = key
        self.tone = tone
        self.value = Text(value)
    }
}

struct Hairline: View {
    var color: Color = Pal.rule
    var body: some View { Rectangle().fill(color).frame(height: 1) }
}

/// Swatches drawn as whole cells, the satellite's grain (colour is never the only signal).
struct Swatch: View {
    enum Kind { case open, veg, dry, drained, none, normal }
    let kind: Kind
    var size: CGFloat = 14
    var body: some View {
        Canvas { ctx, sz in
            let g: CGFloat = 1.5, c = (sz.width - g) / 2
            func cell(_ x: Int, _ y: Int) -> CGRect { CGRect(x: CGFloat(x) * (c + g), y: CGFloat(y) * (c + g), width: c, height: c) }
            switch kind {
            case .open, .normal, .none:
                let color = kind == .open ? Pal.water : kind == .normal ? Pal.waterPale : Color(hex: 0xBFC6AE)
                for x in 0..<2 { for y in 0..<2 { ctx.fill(Path(cell(x, y)), with: .color(color)) } }
            case .veg:
                for x in 0..<2 { for y in 0..<2 where (x + y) % 2 == 0 { ctx.fill(Path(cell(x, y)), with: .color(Pal.water)) } }
            case .dry, .drained:
                ctx.fill(Path(CGRect(origin: .zero, size: sz)), with: .color(Pal.dryWash))
                var p = Path()
                for o in stride(from: -sz.height, to: sz.width, by: 4) {
                    p.move(to: CGPoint(x: o, y: sz.height)); p.addLine(to: CGPoint(x: o + sz.height, y: 0))
                }
                ctx.stroke(p, with: .color(Pal.dry), lineWidth: 1.5)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// The panel's small print: technical numbers behind one tap, on every screen.
private struct DetailedKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /** the detailed view: every "Ver detalles" starts open */
    var detailed: Bool {
        get { self[DetailedKey.self] }
        set { self[DetailedKey.self] = newValue }
    }
}

struct DetailsDisclosure<Content: View>: View {
    @Environment(\.lang) var lang
    @Environment(\.detailed) var detailed
    @State private var choice: Bool?
    private var open: Bool { choice ?? detailed }
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                withAnimation(.settle) { choice = !open }
            } label: {
                HStack(spacing: 6) {
                    Text((open ? L.hideDetails : L.seeDetails).in(lang)).font(.subheadline.weight(.semibold))
                    Image(systemName: "chevron.down").font(.caption.weight(.bold)).rotationEffect(.degrees(open ? 180 : 0))
                }
                .foregroundStyle(Pal.green)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open {
                VStack(alignment: .leading, spacing: 6) { content }
                    .font(.subheadline)
                    .foregroundStyle(Pal.ink2)
                    .transition(.opacity)
            }
        }
    }
}

/// The meter for "Ver detalles": −30 % … +30 %, normal band ticked, the reading as a solid block.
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
                    RoundedRectangle(cornerRadius: 1).fill(pct < low ? Pal.dry : pct > high ? Pal.water : Pal.ink).frame(width: 7, height: 14)
                } else if i == lo || i == hi {
                    Rectangle().fill(Pal.ink3).frame(width: 1.5, height: 14)
                } else {
                    Rectangle().fill(i > lo && i < hi ? Pal.ink3 : Pal.ruleStrong).frame(width: 3, height: 3)
                }
            }
        }
        .frame(height: 14)
        .accessibilityHidden(true)
    }
}

func jsRoundI(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

struct TownLensBase: ViewModifier {
    func body(content: Content) -> some View {
        content
            .foregroundStyle(Pal.ink)
            .tint(Pal.green)
            .preferredColorScheme(.light) // light only, by decision: read outdoors in sun
    }
}
