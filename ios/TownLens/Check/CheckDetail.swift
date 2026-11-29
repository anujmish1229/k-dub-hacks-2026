import SwiftData
import SwiftUI
import TownLensKit

struct CheckDetail: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    @Environment(\.modelContext) var context
    let check: FieldCheckRecord
    @State private var deleteFailed = false

    var body: some View {
        let reading = SpotReading.from(key: check.radarReading)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text(check.obs.title.in(lang)).font(Typo.headline)
                    Spacer()
                    Button(L.close.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle())
                }
                if let d = check.photo, let img = UIImage(data: d) {
                    Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: .infinity)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                Label {
                    Text(check.agree.plain.in(lang)).font(Typo.panel(21))
                } icon: {
                    Image(systemName: check.agree.symbol).font(.title2).foregroundStyle(check.agree.tone)
                }
                (Text(L.satSaw(lang, ["date": lang.longDate(check.passDate, weekday: false)]) + " ").foregroundStyle(Pal.ink2)
                    + Text(reading.radarSays.in(lang)).fontWeight(.semibold))
                if !check.note.isEmpty { Text("“\(check.note)”").font(.body) }
                VStack(spacing: 0) {
                    LedgerRow(lang == .es ? "Fecha" : "Date", check.date.formatted(.dateTime.day().month(.abbreviated).year().hour().minute().locale(lang.locale)))
                    LedgerRow("GPS", formatCoordinate(lat: check.lat, lon: check.lon, lang: lang))
                    LedgerRow("NISAR", check.passCode)
                }
                if check.simulatedLocation { Text(L.simulatedLocation.in(lang)).font(.footnote).foregroundStyle(Pal.ink3) }
                Text(L.evidenceNote.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
                SendToOffice(check: check)
                Button(role: .destructive) {
                    context.delete(check)
                    do {
                        try context.save()
                        dismiss()
                    } catch {
                        context.rollback()
                        Log.checks.error("Deleting a field check failed: \(String(describing: error), privacy: .public)")
                        deleteFailed = true
                    }
                } label: {
                    Label(L.delete.in(lang), systemImage: "trash").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .tint(Pal.alert)
                .controlSize(.large)
                if deleteFailed { Text(L.deleteFailed.in(lang)).font(.footnote).foregroundStyle(Pal.alert) }
            }
            .padding(20)
        }
        .background(Pal.paper)
        .modifier(TownLensBase())
        .presentationBackground(Pal.paper)
    }
}
