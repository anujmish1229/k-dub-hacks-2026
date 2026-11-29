import SwiftUI
import TownLensKit

struct HowWeKnow: View {
    @Environment(\.lang) var lang
    let pass: Pass
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text(L.howTitle.in(lang)).font(Typo.title)
                Text(L.howBody.in(lang)).font(.body).foregroundStyle(Pal.ink2).fixedSize(horizontal: false, vertical: true)
                Text(L.nextPhoto(lang, ["date": lang.longDate(lang.addDays(pass.date, 6), weekday: false)]))
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Pal.green)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Pal.rule, lineWidth: 1))
    }
}

/// Drinking water: what the risk map says, where, and what to do.
struct WellsSheet: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text(L.qWells.in(lang)).font(Typo.headline)
                    Spacer()
                    Button(L.close.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle())
                }
                if let r = WaterRisk.shared {
                    Text(L.aWells(lang, ["n": "\(r.counts.high)"])).font(.body).fixedSize(horizontal: false, vertical: true)
                    Text(L.wellsAdvice.in(lang)).font(.headline).foregroundStyle(Pal.green).fixedSize(horizontal: false, vertical: true)
                    Text(lang == .es ? "Es un mapa de riesgo, no mide la calidad del agua." : "This is a risk map; it doesn't measure water quality.")
                        .font(.subheadline).foregroundStyle(Pal.ink2)
                    RiskPicture()
                    HStack(spacing: 16) {
                        HStack(spacing: 6) { Circle().fill(Pal.alert).frame(width: 10, height: 10); Text(lang == .es ? "Riesgo alto" : "High risk") }
                        HStack(spacing: 6) { Circle().fill(Pal.dry).frame(width: 10, height: 10); Text(lang == .es ? "Riesgo medio" : "Medium risk") }
                    }
                    .font(.subheadline).foregroundStyle(Pal.ink2)
                }
                Text(lang == .es ? "Hecho con dónde ha llegado el agua desde 1984, la altura del terreno y los cultivos cercanos." : "Built from where water has reached since 1984, ground height and nearby farms.")
                    .font(.footnote).foregroundStyle(Pal.ink3)
            }
            .padding(20)
        }
        .background(Pal.paper)
        .modifier(TownLensBase())
        .presentationBackground(Pal.paper)
    }
}

/// Where the high and medium-risk places are, on the same panel picture as the lagoon.
struct RiskPicture: View {
    struct Place { let at: LonLat; let high: Bool }
    static let places: [Place] = {
        guard let url = Bundle.main.url(forResource: "Data", withExtension: nil)?.appendingPathComponent("water-risk.geojson"),
              let d = try? Data(contentsOf: url),
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let fs = j["features"] as? [[String: Any]] else { return [] }
        return fs.compactMap { f in
            guard let g = f["geometry"] as? [String: Any], let c = g["coordinates"] as? [Double], c.count >= 2,
                  let p = f["properties"] as? [String: Any], let risk = p["risk"] as? String, risk != "low" else { return nil }
            return Place(at: LonLat(c[0], c[1]), high: risk == "high")
        }
    }()

    var body: some View {
        LagoonPicture(today: nil, normal: AppModel.shared.store.normalMap(forMonth: 11), key: "risk")
            .overlay {
                GeometryReader { g in
                    ForEach(Array(Self.places.enumerated()), id: \.offset) { _, p in
                        Circle().fill(p.high ? Pal.alert : Pal.dry)
                            .frame(width: p.high ? 11 : 8, height: p.high ? 11 : 8)
                            .overlay(Circle().stroke(.white, lineWidth: 1.5))
                            .position(LagoonPicture.point(p.at, g.size))
                    }
                }
            }
    }
}

// MARK: - Read aloud

func spokenSummary(_ store: TownLensKit.DataStore, _ p: Pass, _ lang: Lang) -> String {
    Plain(store: store, pass: p, boat: nil, lang: lang).spoken
}
