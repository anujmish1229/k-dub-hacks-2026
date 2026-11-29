import AVFoundation
import Charts
import SwiftUI
import TownLensKit

/// Today, laid out like the website's residents page (a weather app for the wetland): the sky hero with the
/// condition in a word, today's water over the usual, the trend and three readings; what to check before heading
/// out, each on its own piece of the satellite photo with the status stamped on it; the weather; the water outlook;
/// "What are you doing today?"; how the water has changed; and local updates pinned like a village noticeboard.
struct TodayScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @State private var speaker = Speaker()
    @State private var details = false
    @State private var showWells = false
    @State private var asking = false
    @State private var forecast: Forecast?
    @State private var guide: Activity?

    var body: some View {
        let pass = model.pass
        let plain = model.plain(pass)
        let b = Briefing(store: model.store, pass: pass, boat: pass.id == model.store.latest.id ? model.latestBoat : nil)
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                SkyHero(b: b, plain: plain, speaker: speaker, ask: { asking = true })

                if model.detailed { DetailsSection(pass: pass, open: $details) }

                VStack(alignment: .leading, spacing: 6) {
                    Text(greeting).font(Typo.panel(24, relativeTo: .title2)).foregroundStyle(Pal.ink)
                    Text((b.tips.isEmpty ? [Tr(es: "Hoy no se detectó nada nuevo que preocupe para sus actividades.", en: "No new concern detected for your activities today.")] : b.tips).map { $0.in(lang) }.joined(separator: " "))
                        .font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
                }

                VStack(alignment: .leading, spacing: 14) {
                    SectionHead(Tr(es: "Revise antes de salir", en: "Check before you head out"))
                    ForEach(Array(b.checks.enumerated()), id: \.offset) { i, c in
                        CheckCard(name: c.name.in(lang), status: c.status, text: c.text.in(lang), activity: c.activity,
                                  route: c.activity == .boating ? model.latestBoat : nil, tilt: i % 2 == 0 ? -4 : 3) {
                            if c.activity == .boating { model.mapRequest = .boat; model.tab = .map }
                            else if let a = c.activity { guide = a } else { model.tab = .map }
                        }
                    }
                }

                WeatherCard(forecast: forecast)

                OutlookCard(b: b, plain: plain)

                VStack(alignment: .leading, spacing: 14) {
                    SectionHead(Tr(es: "¿Qué va a hacer hoy?", en: "What are you doing today?"))
                    FlowLayout(spacing: 10) {
                        ForEach(Briefing.order) { a in
                            if let g = b.guides[a] { ActivityPill(guide: g) { a == .boating ? (model.mapRequest = .boat, model.tab = .map) : (guide = a, ()) } }
                        }
                    }
                }

                TrendChart()

                Noticeboard(b: b) { model.tab = .check }

                // WhatsApp is how news travels in Caño Negro: the same plain words, ready to forward
                HStack(spacing: 10) {
                    ShareLink(item: "\(plain.spoken)\n\(L.shareFooter(lang, ["date": lang.longDate(pass.date, weekday: false)]))") {
                        Label(L.shareNews.in(lang), systemImage: "bubble.left.and.text.bubble.right").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(OutlineButtonStyle())
                    Button { model.showReport = true } label: {
                        Label(L.sendReport.in(lang), systemImage: "doc.text").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(OutlineButtonStyle())
                }

                HowWeKnow(pass: pass)
                if !model.detailed { DetailsSection(pass: pass, open: $details) }

                Text(L.footnote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 24)
        }
        .background(Pal.sand)
        .task { forecast = await Forecast.load() }
        .onAppear { details = model.detailed }
        .onChange(of: model.viewMode) { details = model.detailed }
        .sheet(isPresented: $showWells) { WellsSheet().presentationDetents([.medium, .large]) }
        .sheet(isPresented: $asking) { AskSheet(b: b, plain: plain, forecast: forecast).presentationDetents([.large]) }
        .sheet(item: $guide) { a in
            if let g = b.guides[a] { GuideSheet(guide: g, wells: a == .home ? { guide = nil; showWells = true } : nil).presentationDetents([.medium, .large]) }
        }
        .onDisappear { speaker.stop() }
    }

    var greeting: String {
        let h = Calendar.current.component(.hour, from: .now)
        if lang == .es { return h < 12 ? "Buenos días, Caño Negro." : h < 19 ? "Buenas tardes, Caño Negro." : "Buenas noches, Caño Negro." }
        return h < 12 ? "Good morning, Caño Negro." : h < 18 ? "Good afternoon, Caño Negro." : "Good evening, Caño Negro."
    }
}

struct SectionHead: View {
    @Environment(\.lang) var lang
    let t: Tr
    init(_ t: Tr) { self.t = t }
    var body: some View {
        Text(t.in(lang)).font(Typo.panel(24, relativeTo: .title2)).foregroundStyle(Pal.ink).accessibilityAddTraits(.isHeader)
    }
}

// MARK: - the sky hero

struct SkyHero: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    let b: Briefing
    let plain: Plain
    let speaker: Speaker
    let ask: () -> Void

    var body: some View {
        let pass = b.pass
        let month = Int(pass.date.dropFirst(5).prefix(2)) ?? 11
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    (Text("Caño Negro, ") + Text(today).bold()).font(.subheadline).foregroundStyle(.white.opacity(0.8))
                    Spacer()
                    Button { model.showSettings = true } label: {
                        Image(systemName: "gearshape").font(.system(size: 19)).foregroundStyle(.white.opacity(0.85)).frame(width: 44, height: 36)
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(L.settings.in(lang))
                }
                Text(lang == .es ? "El humedal ahora" : "The wetland right now").font(.subheadline.bold()).foregroundStyle(.white.opacity(0.8))
                    .padding(.top, 6)
                Text(b.condition.word.in(lang)).font(Typo.panel(40, relativeTo: .largeTitle)).foregroundStyle(.white)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                Text(plain.sentence).font(.body).foregroundStyle(.white.opacity(0.92)).fixedSize(horizontal: false, vertical: true)
                if let t = plain.trendText, let tr = plain.trend {
                    Label {
                        Text(t).font(.subheadline.bold())
                    } icon: {
                        Image(systemName: tr == .down ? "arrow.down" : tr == .up ? "arrow.up" : "arrow.right").font(.subheadline.bold())
                    }
                    .foregroundStyle(.white)
                }
                Text(lang == .es ? "Vista del satélite del \(lang.longDate(pass.date, weekday: false))" : "Satellite view from \(lang.longDate(pass.date, weekday: false))")
                    .font(.footnote).foregroundStyle(.white.opacity(0.75))
                HStack(spacing: 10) {
                    Button { speaker.toggle(plain.spoken, lang: lang, clip: "\(pass.id)-\(lang.rawValue)") } label: {
                        Label((speaker.speaking ? L.stopReading : L.listen).in(lang), systemImage: speaker.speaking ? "stop.fill" : "speaker.wave.2.fill")
                            .font(.subheadline.bold()).foregroundStyle(Color(hex: 0x0F3F4B))
                            .padding(.horizontal, 16).frame(minHeight: 44)
                            .background(.white, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    Button(action: ask) {
                        Label(lang == .es ? "Pregunte" : "Ask", systemImage: "mic.fill")
                            .font(.subheadline.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 16).frame(minHeight: 44)
                            .overlay(Capsule().stroke(.white.opacity(0.85), lineWidth: 2))
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityIdentifier("askButton")
                }
                .padding(.top, 4)
                LagoonPicture(today: model.store.waterMap(for: pass), normal: model.store.normalMap(forMonth: month), key: pass.id + "-sky", onDark: true)
                    .padding(.top, 8)
                HStack(spacing: 14) {
                    LegendDot(color: LagoonPicture.cyan, text: lang == .es ? "Agua en la última vista" : "Water on the latest view")
                    LegendDot(color: .white.opacity(0.3), text: lang == .es ? "Lo usual en \(lang.monthWord(pass.date))" : "Usual in \(lang.monthWord(pass.date))")
                }
                .frame(maxWidth: .infinity)
            }
            .padding(20)

            Readings(b: b, plain: plain)
        }
        .background(alignment: .top) {
            ZStack {
                LinearGradient(colors: b.condition.sky, startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [.white.opacity(0.16), .clear], center: UnitPoint(x: 0.9, y: -0.1), startRadius: 0, endRadius: 360)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .shadow(color: Color(hex: 0x0A2832).opacity(0.35), radius: 18, y: 10)
    }

    var today: String {
        let f = DateFormatter()
        f.locale = lang.locale
        f.setLocalizedDateFormatFromTemplate("EEEEdMMMM")
        let s = f.string(from: .now)
        return s.prefix(1).uppercased() + s.dropFirst()
    }
}

struct LegendDot: View {
    let color: Color
    let text: String
    var body: some View {
        HStack(spacing: 5) {
            RoundedRectangle(cornerRadius: 2).fill(color).frame(width: 11, height: 11)
            Text(text).font(.caption.bold()).foregroundStyle(.white.opacity(0.85))
        }
    }
}

/// three readings across the bottom of the hero, like the instruments under a weather app's big number
struct Readings: View {
    @Environment(\.lang) var lang
    let b: Briefing
    let plain: Plain

    var body: some View {
        let boat = b.guides[.boating] ?? Guide(activity: .boating, status: .goodToKnow, headline: Tr(es: "", en: ""), notice: Tr(es: "", en: ""))
        let months = b.outlook?.months ?? []
        let below = months.contains { $0.expectedHa < $0.lowHa || $0.expectedHa < Int(Double($0.normalHa) * 0.85) }
        HStack(alignment: .top, spacing: 0) {
            cell(lang == .es ? "Tendencia" : "Water trend",
                 Text(trendWord).foregroundStyle(.white),
                 plain.trendText == nil ? nil : (lang == .es ? "desde la vista anterior" : "since the previous view"))
            divider
            cell(lang == .es ? "Acceso en bote" : "Boat access", Text(boat.status.word.in(lang)).foregroundStyle(boat.status.onDark),
                 boat.status == .looksOkay ? (lang == .es ? "Nada notable" : "Nothing notable") : (lang == .es ? "Algunos tramos inciertos" : "Some sections uncertain"))
            divider
            cell(lang == .es ? "Temporada" : "Season ahead",
                 Text(months.isEmpty ? "—" : below ? (lang == .es ? "Bajo lo normal" : "Below usual") : (lang == .es ? "Cerca de lo normal" : "Near usual")).foregroundStyle(.white),
                 months.isEmpty ? nil : (lang == .es ? "por temporadas pasadas" : "from past seasons"))
        }
        .overlay(alignment: .top) { Rectangle().fill(.white.opacity(0.15)).frame(height: 1) }
    }

    var trendWord: String {
        switch plain.trend {
        case .down: lang == .es ? "↓ Bajando" : "↓ Falling"
        case .up: lang == .es ? "↑ Subiendo" : "↑ Rising"
        case .same: lang == .es ? "→ Estable" : "→ Steady"
        case nil: "—"
        }
    }

    var divider: some View { Rectangle().fill(.white.opacity(0.15)).frame(width: 1) }

    func cell(_ label: String, _ value: Text, _ sub: String?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption.bold()).foregroundStyle(.white.opacity(0.6))
            value.font(.headline).fixedSize(horizontal: false, vertical: true)
            if let sub { Text(sub).font(.caption).foregroundStyle(.white.opacity(0.65)).fixedSize(horizontal: false, vertical: true) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12).padding(.vertical, 14)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - things to check

/// One thing to check: the place it's about, from the satellite photo (the boat route drawn on it), stamped with
/// today's word like a field inspector's stamp. The whole card is the button.
struct CheckCard: View {
    @Environment(\.lang) var lang
    let name: String
    let status: RStatus
    let text: String
    let activity: Activity?
    let route: BoatRoute?
    let tilt: Double
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 0) {
                BasemapCrop(center: route == nil ? Geo.village : Geo.lagoonCenter, span: route == nil ? 0.09 : 0.16, route: route)
                    .frame(height: 140)
                    .overlay(alignment: .bottomTrailing) {
                        Text(status.word.in(lang))
                            .font(Typo.panel(18, relativeTo: .headline))
                            .foregroundStyle(status.ink)
                            .padding(.horizontal, 10).padding(.vertical, 4)
                            .background(Pal.sand.opacity(0.95), in: RoundedRectangle(cornerRadius: 5))
                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(status.ink, lineWidth: 3))
                            .rotationEffect(.degrees(tilt))
                            .padding(14)
                    }
                    .clipped()
                VStack(alignment: .leading, spacing: 6) {
                    Text(name).font(Typo.panel(21, relativeTo: .title3)).foregroundStyle(Pal.ink)
                    Text(text).font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
                }
                .padding(16)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Pal.paper)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Pal.rule, lineWidth: 1))
            .shadow(color: Pal.ink.opacity(0.08), radius: 14, y: 8)
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// a piece of the offline satellite photo around a point, with an optional boat route on it
struct BasemapCrop: View {
    let center: LonLat
    let span: Double
    var route: BoatRoute?

    var body: some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            let spanLat = span * Double(h / max(w, 1))
            let box = (w: center.lon - span / 2, e: center.lon + span / 2, s: center.lat - spanLat / 2, n: center.lat + spanLat / 2)
            ZStack {
                Color(hex: 0x2A2F2B)
                if let img = crop(box) { Image(decorative: img, scale: 1).resizable().saturation(0.7).brightness(-0.04) }
                if let route {
                    // the route in its three kinds: open water solid, uncertain dashed, dry in terracotta
                    ForEach(Array(route.segments.enumerated()), id: \.offset) { _, seg in
                        Path { p in
                            func pt(_ ll: LonLat) -> CGPoint { CGPoint(x: (ll.lon - box.w) / (box.e - box.w) * w, y: (box.n - ll.lat) / (box.n - box.s) * h) }
                            guard let first = seg.points.first else { return }
                            p.move(to: pt(first))
                            for ll in seg.points.dropFirst() { p.addLine(to: pt(ll)) }
                        }
                        .stroke(seg.kind == .dry ? Color(hex: 0xF0A27E) : LagoonPicture.cyan,
                                style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round, dash: seg.kind == .uncertain ? [6, 4] : []))
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }

    func crop(_ b: (w: Double, e: Double, s: Double, n: Double)) -> CGImage? {
        guard let img = Basemap.image else { return nil }
        let W = Double(img.width), H = Double(img.height)
        let sw = Basemap.sw, ne = Basemap.ne
        let x0 = (b.w - sw.lon) / (ne.lon - sw.lon) * W, x1 = (b.e - sw.lon) / (ne.lon - sw.lon) * W
        let y0 = (ne.lat - b.n) / (ne.lat - sw.lat) * H, y1 = (ne.lat - b.s) / (ne.lat - sw.lat) * H
        return img.cropping(to: CGRect(x: x0, y: y0, width: x1 - x0, height: y1 - y0).integral)
    }
}

// MARK: - activities

struct ActivityPill: View {
    @Environment(\.lang) var lang
    let guide: Guide
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Text(guide.activity.task.in(lang)).font(.headline).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
                Text(guide.status.word.in(lang)).font(.footnote.bold()).foregroundStyle(guide.status.ink)
                    .lineLimit(1).fixedSize()
                    .padding(.horizontal, 10).padding(.vertical, 7)
                    .background(guide.status.wash, in: Capsule())
            }
            .padding(.leading, 18).padding(.trailing, 7).padding(.vertical, 7)
            .frame(minHeight: 54)
            .background(Pal.paper, in: Capsule())
            .overlay(Capsule().stroke(guide.status.flagged ? Pal.ink : Pal.rule, lineWidth: 2))
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// one activity's guide: today's word, the headline and what to do
struct GuideSheet: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    let guide: Guide
    var wells: (() -> Void)?
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label(guide.activity.name.in(lang), systemImage: guide.activity.symbol).font(.headline).foregroundStyle(Pal.ink)
                Spacer()
                Button(L.done.in(lang)) { dismiss() }.font(.headline)
            }
            Text(guide.headline.in(lang)).font(Typo.panel(28, relativeTo: .title)).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
            Text(guide.status.word.in(lang)).font(.headline).foregroundStyle(guide.status.ink)
                .padding(.horizontal, 12).padding(.vertical, 6).background(guide.status.wash, in: Capsule())
            Text(guide.notice.in(lang)).font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
            if let wells {
                Button(action: wells) { Text(L.qWells.in(lang)).frame(maxWidth: .infinity) }.buttonStyle(OutlineButtonStyle())
            }
            Text(L.noDepth.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
            Spacer()
        }
        .padding(22)
        .background(Pal.sand)
    }
}

/// rows of pills that wrap, like words
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    /** a pill's natural size, never wider than the row */
    func fit(_ s: LayoutSubview, _ w: CGFloat) -> CGSize {
        let z = s.sizeThatFits(.unspecified)
        return z.width <= w ? z : s.sizeThatFits(ProposedViewSize(width: w, height: nil))
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 360
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0
        for s in subviews {
            let z = fit(s, w)
            if x > 0 && x + z.width > w { x = 0; y += row + spacing; row = 0 }
            x += z.width + spacing
            row = max(row, z.height)
        }
        return CGSize(width: w, height: y + row)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for s in subviews {
            let z = fit(s, bounds.width)
            if x > bounds.minX && x + z.width > bounds.maxX { x = bounds.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: min(z.width, bounds.width), height: z.height))
            x += z.width + spacing
            row = max(row, z.height)
        }
    }
}

// MARK: - weather

struct WeatherCard: View {
    @Environment(\.lang) var lang
    let forecast: Forecast?
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                SectionHead(Tr(es: "El tiempo", en: "Weather"))
                Spacer()
                Text(lang == .es ? "Aparte del agua" : "Separate from the water").font(.footnote).foregroundStyle(Pal.ink2)
            }
            VStack(alignment: .leading, spacing: 12) {
                if let f = forecast {
                    HStack(spacing: 12) {
                        Image(systemName: Forecast.symbol(f.nowCode, night: Forecast.isNight(f.nowTime))).symbolRenderingMode(.multicolor).font(.system(size: 40))
                        VStack(alignment: .leading, spacing: 0) {
                            Text("\(Int(f.nowTemp.rounded()))°").font(Typo.panel(38, relativeTo: .largeTitle)).foregroundStyle(Pal.ink)
                            Text("\(Forecast.skyWord(f.nowCode, lang)), Caño Negro").font(.subheadline.bold()).foregroundStyle(Pal.ink2)
                        }
                    }
                    let wind = Int(f.windMax.rounded())
                    Text([f.rainSpell(lang), lang == .es ? "Viento de hasta \(wind) km/h." : "Wind up to \(wind) km/h."].compactMap { $0 }.joined(separator: " "))
                        .font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(Array(f.hours.prefix(16).enumerated()), id: \.offset) { i, h in
                                VStack(spacing: 6) {
                                    Text(i == 0 ? (lang == .es ? "Ahora" : "Now") : Forecast.clock(h.time, lang)).font(.caption.bold()).foregroundStyle(Pal.ink2)
                                    Image(systemName: Forecast.symbol(h.code, night: Forecast.isNight(h.time))).symbolRenderingMode(.multicolor).font(.title3)
                                    Text("\(Int(h.temp.rounded()))°").font(.subheadline.bold()).foregroundStyle(Pal.ink)
                                    Text("\(h.pop ?? 0)%").font(.caption).foregroundStyle((h.pop ?? 0) >= 50 ? Pal.waterInk : Pal.ink3)
                                }
                                .frame(width: 54).padding(.vertical, 8)
                                .background(i == 0 ? Color.white.opacity(0.7) : .clear, in: RoundedRectangle(cornerRadius: 12))
                            }
                        }
                    }
                    Text(lang == .es ? "Pronóstico de Open-Meteo. Es el tiempo, no el agua: no dice qué tan hondo está un canal. Avisos oficiales: IMN." : "Forecast from Open-Meteo. It's the weather, not the water: it doesn't say how deep a channel is. Official warnings: IMN.")
                        .font(.caption).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                } else {
                    Text(lang == .es ? "El pronóstico no está disponible ahora. Consulte al IMN." : "The forecast isn't available right now. Check the IMN.")
                        .font(.body).foregroundStyle(Pal.ink2)
                }
            }
            .padding(18)
            .background(LinearGradient(colors: [Color(hex: 0xDCEBF4), Color(hex: 0xF4F9FB)], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(Color(hex: 0xCFE0EA), lineWidth: 1))
        }
    }
}

// MARK: - the water outlook

struct OutlookCard: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    let b: Briefing
    let plain: Plain
    @State private var sel = 0

    func title(_ m: OutlookMonth?) -> String {
        guard let m else { return lang == .es ? "Ahora, visto por el satélite" : "Now, seen by the satellite" }
        let name = lang.monthWord(m.month + "-01")
        return lang == .es ? "\(name.capitalized), según temporadas pasadas" : "\(name), from past seasons"
    }

    var body: some View {
        let months = b.outlook?.months ?? []
        let m = sel > 0 && sel <= months.count ? months[sel - 1] : nil
        let below = m.map { $0.expectedHa < $0.lowHa || $0.expectedHa < Int(Double($0.normalHa) * 0.85) }
        let cond: Condition = m == nil ? b.condition : below == true ? .low : .usual
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                SectionHead(Tr(es: "Perspectiva del agua", en: "Water outlook"))
                Spacer()
                Text(lang == .es ? "No es un pronóstico" : "Not a forecast").font(.footnote).foregroundStyle(Pal.ink2)
            }
            VStack(alignment: .leading, spacing: 14) {
                // the timeline: now, then the next months from past seasons
                HStack(spacing: 0) {
                    ForEach(0...months.count, id: \.self) { i in
                        Button { withAnimation(.settle) { sel = i } } label: {
                            VStack(spacing: 6) {
                                Circle().fill(i == sel ? .white : i == 0 ? .white : .clear)
                                    .overlay(Circle().stroke(.white, lineWidth: 2))
                                    .frame(width: i == sel ? 22 : 15, height: i == sel ? 22 : 15)
                                    .overlay { if i == sel { Circle().fill(Color(hex: 0x0F5577)).frame(width: 9, height: 9) } }
                                    .frame(height: 24)
                                Text(i == 0 ? (lang == .es ? "Ahora" : "Now") : String(lang.monthWord(months[i - 1].month + "-01").prefix(3)).capitalized)
                                    .font(.subheadline.bold()).foregroundStyle(.white)
                                Text(i == 0 ? (lang == .es ? "Observado" : "Observed") : (lang == .es ? "Perspectiva" : "Outlook"))
                                    .font(.caption2).foregroundStyle(.white.opacity(0.7))
                            }
                            .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.plain)
                    }
                }
                LagoonPicture(today: m == nil ? model.store.waterMap(for: b.pass) : nil,
                              normal: model.store.normalMap(forMonth: m.map { Int($0.month.suffix(2)) ?? 1 } ?? (Int(b.pass.date.dropFirst(5).prefix(2)) ?? 11)),
                              key: "outlook-\(sel)", label: true, onDark: true)
                Text(title(m))
                    .font(Typo.panel(20, relativeTo: .title3)).foregroundStyle(.white)
                Text(m == nil ? plain.sentence
                     : (below == true ? (lang == .es ? "En temporadas pasadas, este mes empezó más bajo de lo normal después de un año como este. Planee con menos agua." : "In past seasons, this month started lower than usual after a year like this. Plan for less water.")
                        : (lang == .es ? "En temporadas pasadas, este mes estuvo cerca de lo normal." : "In past seasons, this month was close to usual.")))
                    .font(.body).foregroundStyle(.white.opacity(0.92)).fixedSize(horizontal: false, vertical: true)
            }
            .padding(18)
            .background(LinearGradient(colors: cond.sky, startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .animation(.settle, value: sel)
        }
    }
}

// MARK: - how the water has changed

struct TrendChart: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    var body: some View {
        let ps = model.store.passes.filter { $0.measured != nil }
        VStack(alignment: .leading, spacing: 10) {
            SectionHead(Tr(es: "Cómo ha cambiado el agua", en: "How the water has changed"))
            Text(lang == .es ? "Cada punto es una vista real del satélite; no hay datos entre vistas." : "Each dot is a real satellite view; there's no data between views.")
                .font(.footnote).foregroundStyle(Pal.ink2)
            Chart {
                ForEach(ps, id: \.id) { p in
                    AreaMark(x: .value("date", day(p.date)), yStart: .value("low", p.figures.normalLowHa), yEnd: .value("high", p.figures.normalHighHa))
                        .foregroundStyle(Pal.waterPale.opacity(0.45))
                }
                ForEach(ps, id: \.id) { p in
                    LineMark(x: .value("date", day(p.date)), y: .value("ha", p.figures.compareHa))
                        .foregroundStyle(Pal.waterInk).interpolationMethod(.monotone)
                    PointMark(x: .value("date", day(p.date)), y: .value("ha", p.figures.compareHa))
                        .foregroundStyle(p.id == model.store.latest.id ? Pal.dry : Pal.waterInk).symbolSize(p.id == model.store.latest.id ? 80 : 24)
                }
            }
            .chartYAxis { AxisMarks(position: .leading) { v in AxisGridLine(); AxisValueLabel { if let h = v.as(Int.self) { Text("\(h)") } } } }
            .frame(height: 190)
            .padding(14)
            .background(Pal.paper, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Pal.rule, lineWidth: 1))
            HStack(spacing: 14) {
                Label { Text(lang == .es ? "Agua abierta (ha)" : "Open water (ha)") } icon: { Circle().fill(Pal.waterInk).frame(width: 8, height: 8) }
                Label { Text(lang == .es ? "Rango normal del mes" : "Usual range for the month") } icon: { RoundedRectangle(cornerRadius: 2).fill(Pal.waterPale).frame(width: 14, height: 9) }
            }
            .font(.caption).foregroundStyle(Pal.ink2)
        }
        .accessibilityElement(children: .combine)
    }

    func day(_ iso: String) -> Date {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        return f.date(from: iso) ?? .now
    }
}

// MARK: - local updates

/// a village noticeboard: each update a note pinned at its own slight angle, its source written on top
struct Noticeboard: View {
    @Environment(\.lang) var lang
    let b: Briefing
    let report: () -> Void
    @AppStorage("lastSeenPass") private var lastSeen = ""
    @State private var seen: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            SectionHead(Tr(es: "Novedades locales", en: "Local updates"))
            if let s = seen {
                Note(tone: .water, tilt: -0.6, label: lang == .es ? "Desde su última visita" : "Since your last visit",
                     text: s == b.pass.id ? (lang == .es ? "No hay nada nuevo observado desde su última visita." : "Nothing new has been observed since your last visit.")
                         : (lang == .es ? "Hay una vista nueva del satélite desde su última visita (\(lang.longDate(b.pass.date, weekday: false)))." : "There's a new satellite view since your last visit (\(lang.longDate(b.pass.date, weekday: false)))."))
            }
            Note(tone: .paper, tilt: 0.7, label: lang == .es ? "De los datos de Town Lens" : "From Town Lens data",
                 text: Flag.areExamples || Flag.samples.isEmpty
                     ? (lang == .es ? "Las últimas revisiones no encontraron una señal clara de drenaje. Eso no prueba que no haya cambios." : "The latest checks did not identify a clear drainage signal. That doesn't prove no changes are happening.")
                     : (lang == .es ? "Hay zonas marcadas para revisar en el terreno." : "There are areas marked to check on the ground."))
            Note(tone: .paper, tilt: -0.5, label: lang == .es ? "Comunidad" : "Community",
                 text: lang == .es ? "¿Vio algo que el satélite no muestra? Repórtelo con una foto: se compara con el radar en ese punto." : "Seen something the satellite doesn't show? Report it with a photo: it's compared with the radar at that spot.",
                 link: (lang == .es ? "Reportar lo que veo" : "Report what I see", report))
            Note(tone: .official, tilt: 0.4, label: lang == .es ? "Avisos oficiales" : "Official notices",
                 text: lang == .es ? "Todavía no hay avisos oficiales conectados. Para reglas del refugio, consulte a SINAC. En una emergencia, llame al 911." : "No official notices are connected yet. For refuge rules, ask SINAC. In an emergency, call 911.")
        }
        .onAppear {
            if seen == nil { seen = lastSeen.isEmpty ? nil : lastSeen }
            lastSeen = b.pass.id
        }
    }
}

struct Note: View {
    enum Tone { case water, paper, official }
    let tone: Tone
    let tilt: Double
    let label: String
    let text: String
    var link: (String, () -> Void)?

    var body: some View {
        let (bg, ink): (Color, Color) = switch tone {
        case .water: (Color(hex: 0xE3ECF6), Pal.waterInk)
        case .paper: (.white, Pal.waterInk)
        case .official: (Color(hex: 0xEFEADF), Pal.ink2)
        }
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.subheadline.bold()).foregroundStyle(ink)
            Text(text).font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
            if let link {
                Button(link.0, action: link.1).font(.subheadline.bold()).foregroundStyle(Pal.green).underline()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 18).padding(.top, 20).padding(.bottom, 16)
        .background(bg, in: RoundedRectangle(cornerRadius: 4))
        .shadow(color: Pal.ink.opacity(0.12), radius: 10, y: 8)
        .overlay(alignment: .top) {
            Circle().fill(ink).frame(width: 14, height: 14).overlay(Circle().stroke(.white, lineWidth: 2)).shadow(radius: 1).offset(y: -7)
        }
        .rotationEffect(.degrees(tilt))
        .accessibilityElement(children: .combine)
    }
}
