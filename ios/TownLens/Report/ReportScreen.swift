import SwiftData
import SwiftUI
import TownLensKit

/// The evidence report for SINAC: the pass numbers, the limits, and every field check with its photo,
/// coordinates, time and agree/disagree. A PDF shared through the share sheet.
struct ReportScreen: View {
    @Environment(AppModel.self) var model
    @Environment(\.dismiss) var dismiss
    @Query(sort: \FieldCheckRecord.date) var checks: [FieldCheckRecord]
    @State private var pdf: URL?

    var body: some View {
        let lang = model.lang
        let pages = ReportPages.pages(store: model.store, pass: model.pass, checks: checks, lang: lang)
        VStack(spacing: 0) {
            HStack {
                Text(L.sendReport.in(lang)).font(Typo.headline)
                Spacer()
                Button(L.close.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle())
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 14)
            Hairline()
            ScrollView {
                VStack(spacing: 16) {
                    ForEach(Array(pages.enumerated()), id: \.offset) { _, p in
                        p.frame(width: ReportPages.size.width, height: ReportPages.size.height)
                            .scaleEffect(0.58, anchor: .topLeading)
                            .frame(width: ReportPages.size.width * 0.58, height: ReportPages.size.height * 0.58, alignment: .topLeading)
                            .clipped()
                            .shadow(color: .black.opacity(0.12), radius: 6, y: 2)
                    }
                }
                .padding(.vertical, 16)
                .frame(maxWidth: .infinity)
            }
            Hairline()
            Group {
                if let pdf {
                    ShareLink(item: pdf) { Text(L.share.in(lang)) }.buttonStyle(PrimaryButtonStyle())
                } else {
                    ProgressView().tint(Pal.green).frame(height: 50)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
        }
        .background(Pal.sand)
        .modifier(TownLensBase())
        .environment(\.lang, lang)
        .presentationBackground(Pal.sand)
        .task { pdf = ReportPages.renderPDF(pages, name: "TownLens-\(model.pass.date)") }
        // the PDF holds precise positions, photos and notes: it lives only while this screen is open
        .onDisappear { ReportPages.removeRenderedReports() }
    }
}

enum ReportPages {
    /** US Letter in points */
    static let size = CGSize(width: 612, height: 792)

    @MainActor
    static func pages(store: TownLensKit.DataStore, pass: Pass, checks: [FieldCheckRecord], lang: Lang) -> [AnyView] {
        var out: [AnyView] = []
        let per = 2
        let groups = stride(from: 0, to: checks.count, by: per).map { Array(checks[$0..<min(checks.count, $0 + per)]) }
        let total = 1 + max(1, groups.count)
        out.append(AnyView(SummaryPage(store: store, pass: pass, nChecks: checks.count, page: 1, of: total).environment(\.lang, lang)))
        if groups.isEmpty {
            out.append(AnyView(ChecksPage(checks: [], start: 0, page: 2, of: total).environment(\.lang, lang)))
        }
        for (k, g) in groups.enumerated() {
            out.append(AnyView(ChecksPage(checks: g, start: k * per, page: k + 2, of: total).environment(\.lang, lang)))
        }
        return out
    }

    /** rendered reports go here, never into the shared temporary folder root */
    static var reportsDir: URL { FileManager.default.temporaryDirectory.appendingPathComponent("Reports", isDirectory: true) }

    /// Deletes every rendered report: called when the report screen closes and at launch (in case the app was killed).
    static func removeRenderedReports() {
        let fm = FileManager.default
        guard fm.fileExists(atPath: reportsDir.path) else { return }
        do { try fm.removeItem(at: reportsDir) } catch {
            Log.report.error("Removing rendered reports failed: \(String(describing: error), privacy: .public)")
        }
    }

    @MainActor
    static func renderPDF(_ pages: [AnyView], name: String) -> URL? {
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: reportsDir, withIntermediateDirectories: true,
                                   attributes: [.protectionKey: FileProtectionType.complete])
        } catch {
            Log.report.error("Creating the reports folder failed: \(String(describing: error), privacy: .public)")
            return nil
        }
        let url = reportsDir.appendingPathComponent("\(name).pdf")
        var box = CGRect(origin: .zero, size: size)
        guard let ctx = CGContext(url as CFURL, mediaBox: &box, nil) else {
            Log.report.error("Opening the PDF context failed")
            return nil
        }
        for p in pages {
            let r = ImageRenderer(content: p.frame(width: size.width, height: size.height))
            r.proposedSize = .init(size)
            ctx.beginPDFPage(nil)
            r.render { _, draw in draw(ctx) }
            ctx.endPDFPage()
        }
        ctx.closePDF()
        do {
            try fm.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: url.path)
        } catch {
            Log.report.error("Protecting the PDF failed: \(String(describing: error), privacy: .public)")
        }
        return url
    }
}

// MARK: - Paper pages (report-paper / report-ink, black rules)

private struct Paper<C: View>: View {
    @Environment(\.lang) var lang
    let page: Int
    let of: Int
    @ViewBuilder var content: C
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            content
            Spacer(minLength: 0)
            Rectangle().fill(Ink.paperInk).frame(height: 0.75)
            HStack {
                Text("Town Lens. \(L.footnote.in(lang))").font(Typo.serif(9.5, italic: true))
                Spacer()
                Text("\(L.page.in(lang)) \(page) / \(of)").font(Typo.mono(8.5))
            }
            .padding(.top, 5)
        }
        .foregroundStyle(Ink.paperInk)
        .padding(.horizontal, 48)
        .padding(.vertical, 44)
        .frame(width: ReportPages.size.width, height: ReportPages.size.height, alignment: .topLeading)
        .background(Ink.paper)
    }
}

private struct PaperRow: View {
    let k: String
    let v: String
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(k).font(Typo.serif(11.5, italic: true))
            Spacer()
            Text(v).font(Typo.mono(10))
        }
        .padding(.vertical, 2.5)
        .overlay(alignment: .bottom) { Rectangle().fill(Ink.paperInk.opacity(0.18)).frame(height: 0.5) }
    }
}

private struct SummaryPage: View {
    @Environment(\.lang) var lang
    let store: TownLensKit.DataStore
    let pass: Pass
    let nChecks: Int
    let page: Int
    let of: Int

    var body: some View {
        let f = pass.figures
        let prev = store.previousSameTrack(pass)
        let recent = store.passes.filter { $0.date <= pass.date }.suffix(8)
        Paper(page: page, of: of) {
            Text(L.reportTitle.in(lang)).font(Typo.serif(26, italic: true))
            Text(L.reportFor.in(lang)).font(Typo.serif(12.5)).padding(.top, 2)
            Text("\(L.place.in(lang)). \(L.generated.in(lang)) \(Date.now.formatted(.dateTime.day().month(.wide).year().hour().minute().locale(lang.locale)))")
                .font(Typo.serif(11, italic: true)).padding(.top, 1)
            Rectangle().fill(Ink.paperInk).frame(height: 1).padding(.vertical, 12)

            HStack(alignment: .top, spacing: 24) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(L.record.in(lang)) \(pass.n), \(lang.date(pass.date))").font(Typo.serif(14, italic: true))
                    Text("NISAR \(pass.code), \(pass.time) UTC").font(Typo.mono(9.5))
                    Text("\(f.pctVsNormal > 0 ? "+" : f.pctVsNormal < 0 ? "−" : "")\(abs(f.pctVsNormal))%").font(Typo.serif(64)).kerning(-2).padding(.top, 2)
                    Text((f.comparesOpenOnly ? L.vsNormalOpen : L.vsNormal).in(lang)).font(Typo.serif(11.5))
                    Text((f.verdict == .drier ? L.verdictDrier : f.verdict == .wetter ? L.verdictWetter : L.verdictNormal).in(lang))
                        .font(Typo.serif(13.5)).padding(.top, 4)
                    if f.isSample { Text(L.sampleBadge.in(lang)).font(Typo.serif(10.5)).padding(.horizontal, 4).border(Ink.paperInk, width: 0.5) }
                }
                .frame(width: 210, alignment: .leading)
                VStack(spacing: 0) {
                    PaperRow(k: L.openWater.in(lang), v: "\(lang.num(f.openWaterHa)) ha")
                    PaperRow(k: L.vegWater.in(lang), v: "\(lang.num(f.vegWaterHa)) ha")
                    PaperRow(k: L.normalRange.in(lang), v: "\(lang.num(f.normalLowHa))–\(lang.num(f.normalHighHa)) ha")
                    if let jrc = store.jrc { PaperRow(k: L.jrcEver.in(lang), v: "\(lang.num(jrc.refuge.everWaterHa)) ha") }
                    PaperRow(k: L.validation.in(lang), v: f.f1.map { String(format: "F1 %.2f", $0) } ?? (f.isSample ? L.pending : L.noCheck).in(lang))
                    if let prev {
                        PaperRow(k: "\(L.sincePrev.in(lang)) (\(lang.date(prev.date, year: false)))", v: "\(lang.signed(f.totalHa - prev.figures.totalHa)) ha")
                    }
                    PaperRow(k: L.reportChecks.in(lang), v: "\(nChecks)")
                }
            }

            Text(L.flags.in(lang)).font(Typo.serif(14, italic: true)).padding(.top, 16)
            ForEach(Flag.samples.filter { $0.firstSeen <= pass.date }) { fl in
                PaperRow(k: "\(fl.id), \(L.since.in(lang).lowercased()) \(lang.date(fl.firstSeen)), \(fl.passesDry) \(lang == .es ? "pasadas secas" : "dry passes")",
                         v: "\(fl.hectares) ha")
            }
            Text("\(L.verify.in(lang)).\(Flag.areExamples ? " " + L.sampleFlag.in(lang) + "." : "")").font(Typo.serif(10.5, italic: true)).padding(.top, 3)

            Text(L.reportPasses.in(lang)).font(Typo.serif(14, italic: true)).padding(.top, 16)
            Grid(alignment: .leading, horizontalSpacing: 14, verticalSpacing: 3) {
                GridRow {
                    ForEach([lang == .es ? "Fecha" : "Date", lang == .es ? "Órbita" : "Track", L.openWater.in(lang), L.vegWater.in(lang), lang == .es ? "vs. normal" : "vs normal"], id: \.self) {
                        Text($0).font(Typo.serif(10.5, italic: true))
                    }
                }
                ForEach(Array(recent), id: \.id) { p in
                    let pf = p.figures
                    GridRow {
                        Text(lang.date(p.date)).font(Typo.mono(9.5))
                        Text(p.code).font(Typo.mono(9.5))
                        Text("\(lang.num(pf.openWaterHa)) ha").font(Typo.mono(9.5))
                        Text("\(lang.num(pf.vegWaterHa)) ha").font(Typo.mono(9.5))
                        Text("\(lang.signed(pf.pctVsNormal))%").font(Typo.mono(9.5))
                    }
                }
            }
            .padding(.top, 4)

            HStack(alignment: .top, spacing: 24) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(L.sources.in(lang)).font(Typo.serif(12, italic: true))
                    Text(pass.id).font(Typo.mono(7.5)).fixedSize(horizontal: false, vertical: true)
                    Text("NASA ASF DAAC, \(pass.crid), \(pass.collection). NASA OPERA DSWx-S1. JRC Global Surface Water 1984-2021.").font(Typo.serif(10))
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(L.limits.in(lang)).font(Typo.serif(12, italic: true))
                    ForEach([L.limitDepth, L.limitDrain, L.limitGap, L.limitTruth], id: \.en) { Text($0.in(lang)).font(Typo.serif(10.5)) }
                }
            }
            .padding(.top, 16)
        }
    }
}

private struct ChecksPage: View {
    @Environment(\.lang) var lang
    let checks: [FieldCheckRecord]
    let start: Int
    let page: Int
    let of: Int

    var body: some View {
        Paper(page: page, of: of) {
            Text(L.reportChecks.in(lang)).font(Typo.serif(20, italic: true))
            Text(L.evidenceNote.in(lang)).font(Typo.serif(11, italic: true)).padding(.top, 2)
            Rectangle().fill(Ink.paperInk).frame(height: 1).padding(.vertical, 10)
            if checks.isEmpty {
                Text(L.reportNoChecks.in(lang)).font(Typo.serif(13, italic: true))
            }
            ForEach(Array(checks.enumerated()), id: \.offset) { i, c in
                HStack(alignment: .top, spacing: 16) {
                    Group {
                        if let d = c.photo, let img = UIImage(data: d) {
                            Image(uiImage: img).resizable().scaledToFill()
                        } else {
                            Rectangle().fill(Ink.paperInk.opacity(0.06)).overlay(Text(lang == .es ? "Sin foto" : "No photo").font(Typo.serif(10, italic: true)))
                        }
                    }
                    .frame(width: 220, height: 220)
                    .clipped()
                    .border(Ink.paperInk.opacity(0.4), width: 0.5)
                    VStack(alignment: .leading, spacing: 0) {
                        Text("\(start + i + 1). \(c.obs.title.in(lang))").font(Typo.serif(16, italic: true)).padding(.bottom, 4)
                        PaperRow(k: lang == .es ? "Hora" : "Time", v: c.date.formatted(.dateTime.day().month(.abbreviated).year().hour().minute().locale(lang.locale)))
                        PaperRow(k: "GPS", v: formatCoordinate(lat: c.lat, lon: c.lon, lang: lang))
                        PaperRow(k: "\(L.radarAt(lang, ["date": lang.date(c.passDate, year: false)]).replacingOccurrences(of: ":", with: "")) \(c.passCode)",
                                 v: SpotReading.from(key: c.radarReading).radarSays.in(lang).replacingOccurrences(of: ".", with: ""))
                        Text(c.agree.text.in(lang)).font(Typo.serif(13)).padding(.top, 6)
                        if !c.note.isEmpty { Text("“\(c.note)”").font(Typo.serif(11.5)).padding(.top, 4) }
                        if c.simulatedLocation { Text(L.simulatedLocation.in(lang)).font(Typo.serif(10, italic: true)).padding(.top, 4) }
                    }
                }
                .padding(.bottom, 18)
            }
        }
    }
}
