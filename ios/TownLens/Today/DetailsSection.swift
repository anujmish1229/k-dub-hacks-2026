import SwiftUI
import TownLensKit

/// The panel's small print: the technical record for SINAC and anyone who wants the numbers.
struct DetailsSection: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    let pass: Pass
    @Binding var open: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.settle) { open.toggle() }
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text((open ? L.hideDetails : L.seeDetails).in(lang)).font(.headline).foregroundStyle(Pal.green)
                        Text(L.detailsFor.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                    }
                    Spacer()
                    Image(systemName: "chevron.down").font(.body.weight(.semibold)).foregroundStyle(Pal.green)
                        .rotationEffect(.degrees(open ? 180 : 0))
                }
                .padding(16)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(.isButton)

            if open {
                Hairline()
                VStack(alignment: .leading, spacing: 16) {
                    record
                    Hairline()
                    PassStrip(selection: Bindable(model).passIndex)
                    Hairline()
                    sources
                }
                .padding(16)
                .transition(.opacity)
            }
        }
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Pal.cedar.opacity(0.55), lineWidth: 1.2))
    }

    var record: some View {
        let f = pass.figures
        let prev = model.store.previousSameTrack(pass)
        let flags = Flag.samples.filter { $0.firstSeen <= pass.date }
        return VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text("\(L.record.in(lang)) \(pass.n)").font(Typo.title)
                if f.isSample { SampleLabel() }
                Spacer()
            }
            Text("\(L.radarTrack.in(lang)) \(pass.code) \((pass.isAscending ? L.ascending : L.descending).in(lang)), \(pass.time) UTC")
                .font(.footnote).foregroundStyle(Pal.ink3)
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("\(f.pctVsNormal > 0 ? "+" : f.pctVsNormal < 0 ? "−" : "")\(abs(f.pctVsNormal))%")
                    .font(Typo.panel(44, relativeTo: .largeTitle))
                    .foregroundStyle(f.verdict == .drier ? Pal.dry : f.verdict == .wetter ? Pal.waterInk : Pal.ink)
                Text((f.comparesOpenOnly ? L.vsNormalOpen : L.vsNormal).in(lang)).font(.footnote).foregroundStyle(Pal.ink2)
            }
            Meter(pct: f.pctVsNormal, low: f.lowPct, high: f.highPct)
            VStack(spacing: 0) {
                LedgerRow(L.openWater.in(lang), "\(lang.num(f.openWaterHa)) ha")
                LedgerRow(L.vegWater.in(lang), "\(lang.num(f.vegWaterHa)) ha")
                LedgerRow(L.normalRange.in(lang), "\(lang.num(f.normalLowHa))–\(lang.num(f.normalHighHa)) ha")
                if let jrc = model.store.jrc { LedgerRow(L.jrcEver.in(lang), "\(lang.num(jrc.refuge.everWaterHa)) ha") }
                LedgerRow(L.validation.in(lang), f.f1.map { String(format: "F1 %.2f", $0) } ?? (f.isSample ? L.pending : L.noCheck).in(lang))
                if let prev {
                    let d = f.totalHa - prev.figures.totalHa
                    LedgerRow("\(L.sincePrev.in(lang)) (\(lang.date(prev.date, year: false)))", "\(lang.signed(d)) ha",
                              tone: d < 0 ? Pal.dry : Pal.waterInk)
                }
                ForEach(flags) { fl in
                    LedgerRow("\(fl.id) \(L.flags.in(lang).lowercased())", "\(fl.hectares) ha", tone: Pal.dry)
                }
            }
            if !flags.isEmpty {
                Text("\(L.verify.in(lang)).\(Flag.areExamples ? " " + L.sampleFlag.in(lang) + "." : "")").font(.footnote).foregroundStyle(Pal.ink3)
            }
        }
    }

    var sources: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(L.limits.in(lang)).font(.headline)
            ForEach([L.limitDepth, L.limitDrain, L.limitGap, L.limitTruth], id: \.en) {
                Label($0.in(lang), systemImage: "info.circle").font(.subheadline).foregroundStyle(Pal.ink2)
            }
            Text(L.sources.in(lang)).font(.headline).padding(.top, 4)
            Text(pass.id).font(.caption2.monospaced()).foregroundStyle(Pal.ink3).textSelection(.enabled)
            Text("NASA ASF DAAC, \(pass.crid), \(pass.collection). \(pass.figures.isSample ? L.sampleNote.in(lang) : L.measuredNote.in(lang))")
                .font(.footnote).foregroundStyle(Pal.ink3)
        }
    }
}

/// Every satellite photo as a column; tap one to read that day's panel. Older left, newer right.
struct PassStrip: View {
    @Environment(AppModel.self) var model
    @Environment(\.lang) var lang
    @Binding var selection: Int

    var body: some View {
        let passes = model.store.passes
        let maxHa = Double(passes.map { max($0.figures.compareHa, $0.figures.normalHighHa) }.max() ?? 1)
        let H: CGFloat = 64
        VStack(alignment: .leading, spacing: 8) {
            Text(L.otherPhotos.in(lang)).font(.headline)
            ScrollViewReader { proxy in
                ScrollView(.horizontal) {
                    HStack(alignment: .bottom, spacing: 3) {
                        ForEach(Array(passes.enumerated()), id: \.offset) { i, p in
                            let f = p.figures
                            let sel = i == selection
                            let firstOfMonth = i == 0 || passes[i - 1].date.prefix(7) != p.date.prefix(7)
                            Button {
                                withAnimation(.settle) { selection = i }
                            } label: {
                                VStack(spacing: 4) {
                                    ZStack(alignment: .bottom) {
                                        Rectangle().fill(Pal.ruleStrong).frame(width: 12, height: 1)
                                            .offset(y: -CGFloat(Double(f.normalLowHa) / maxHa) * H)
                                        Rectangle().fill(Pal.ruleStrong).frame(width: 12, height: 1)
                                            .offset(y: -CGFloat(Double(f.normalHighHa) / maxHa) * H)
                                        RoundedRectangle(cornerRadius: 1)
                                            .fill(f.compareHa < f.normalLowHa ? Pal.dry : Pal.water)
                                            .frame(width: sel ? 7 : 4, height: max(2, CGFloat(Double(f.compareHa) / maxHa) * H))
                                    }
                                    .frame(width: 14, height: H, alignment: .bottom)
                                    .background(sel ? Pal.greenWash : .clear, in: RoundedRectangle(cornerRadius: 3))
                                    Text(firstOfMonth ? lang.monthName(p.date, short: true) : " ")
                                        .font(.caption2).foregroundStyle(Pal.ink3)
                                        .fixedSize().frame(width: 14, alignment: .leading)
                                }
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .id(i)
                            .accessibilityLabel("\(lang.date(p.date)), \(f.pctVsNormal) %")
                        }
                    }
                    .padding(.trailing, 12)
                }
                .scrollIndicators(.hidden)
                .onAppear { proxy.scrollTo(selection, anchor: .trailing) }
            }
            HStack(spacing: 14) {
                HStack(spacing: 5) { RoundedRectangle(cornerRadius: 1).fill(Pal.water).frame(width: 4, height: 12); Text(L.openWater.in(lang)) }
                HStack(spacing: 5) { RoundedRectangle(cornerRadius: 1).fill(Pal.dry).frame(width: 4, height: 12); Text(L.verdictDrier.in(lang).replacingOccurrences(of: ".", with: "")) }
            }
            .font(.footnote)
            .foregroundStyle(Pal.ink3)
        }
    }
}
