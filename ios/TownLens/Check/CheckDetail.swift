import SwiftData
import SwiftUI
import TownLensKit

struct CheckDetail: View {
    @Environment(\.lang) var lang
    @Environment(\.dismiss) var dismiss
    @Environment(\.modelContext) var context
    let check: FieldCheckRecord

    var body: some View {
        let reading = SpotReading.from(key: check.radarReading)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(check.obs.title.in(lang)).font(Typo.headline)
                    Spacer()
                    Button(L.close.in(lang)) { dismiss() }.buttonStyle(QuietButtonStyle(italic: false))
                }
                .padding(.horizontal, 20).padding(.vertical, 14)
                if let d = check.photo, let img = UIImage(data: d) {
                    Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: .infinity)
                }
                VStack(alignment: .leading, spacing: 0) {
                    LedgerRow(L.checkTitle.in(lang), check.date.formatted(.dateTime.day().month(.abbreviated).year().hour().minute().locale(lang.locale)))
                    LedgerRow(L.radarAt(lang, ["date": lang.date(check.passDate, year: false)]).replacingOccurrences(of: ":", with: ""),
                              reading.radarSays.in(lang).replacingOccurrences(of: ".", with: ""))
                    LedgerRow("NISAR", check.passCode)
                    LedgerRow("GPS", String(format: "%.5f° N, %.5f° W", check.lat, abs(check.lon)))
                }
                .padding(.horizontal, 20).padding(.vertical, 12)
                Hairline()
                VStack(alignment: .leading, spacing: 6) {
                    Text(check.agree.text.in(lang)).font(Typo.serif(20)).foregroundStyle(check.agree.tone)
                    if !check.note.isEmpty { Text(check.note).font(Typo.serif(16)) }
                    if check.simulatedLocation { Text(L.simulatedLocation.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint) }
                    Text(L.evidenceNote.in(lang)).font(Typo.serif(13.5, italic: true)).foregroundStyle(Ink.faint)
                }
                .padding(.horizontal, 20).padding(.vertical, 12)
                Button(L.delete.in(lang), role: .destructive) {
                    context.delete(check); try? context.save(); dismiss()
                }
                .buttonStyle(OutlineButtonStyle())
                .padding(.horizontal, 20)
            }
        }
        .background(Ink.ground)
        .modifier(TownLensBase())
        .presentationBackground(Ink.ground)
    }
}
