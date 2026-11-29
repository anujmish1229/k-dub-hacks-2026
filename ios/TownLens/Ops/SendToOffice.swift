import SwiftUI
import TownLensKit

/// "Mandar a la oficina": a resident's saved field check becomes a request for the refuge office
/// (POST /api/ops/requests), which drafts a job from it. Without signal it waits in the outbox.
struct SendToOffice: View {
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    let check: FieldCheckRecord
    @State private var state: OpsSendResult?
    @State private var busy = false
    @AppStorage("opsSentChecks") private var sentList = ""

    private var alreadySent: Bool { sentList.split(separator: ",").contains { $0 == check.id.uuidString } }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if alreadySent || state == .sent {
                Label(LO.sentToOffice.in(lang), systemImage: "checkmark").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.ink)
            } else if state == .queued {
                Label(LO.queuedNow.in(lang), systemImage: "tray.and.arrow.up").font(.subheadline.weight(.semibold)).foregroundStyle(Pal.ink)
            } else if ops.isResident {
                Button { Task { await send() } } label: {
                    HStack(spacing: 8) {
                        if busy { ProgressView().tint(Pal.ink) }
                        Text(LO.sendToOffice.in(lang))
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(OutlineButtonStyle())
                .disabled(busy)
                .accessibilityIdentifier("opsSendToOffice")
                if case .refused(let why) = state { Text(LO.refused(lang, ["why": why])).font(.footnote).foregroundStyle(Pal.alert) }
            } else {
                Text(LO.officeNeedsSignIn.in(lang)).font(.footnote).foregroundStyle(Pal.ink3)
            }
        }
    }

    func send() async {
        busy = true
        let text = [check.obs.title.in(lang), check.note.trimmingCharacters(in: .whitespacesAndNewlines)].filter { !$0.isEmpty }.joined(separator: ". ")
        let place = "\(LO.fromPhone.in(lang)), " + formatCoordinate(lat: check.lat, lon: check.lon, lang: lang)
        let photo = check.photo.flatMap { UIImage(data: $0) }?.opsDataURL()
        let r = await ops.sendRequest(.init(kind: OpsNames.requestKind(for: check.obs), at: [check.lon, check.lat], text: text, place: place, photo: photo))
        busy = false
        state = r
        if r == .sent || r == .queued {
            sentList = (sentList.split(separator: ",").map(String.init) + [check.id.uuidString]).suffix(200).joined(separator: ",")
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }
}
