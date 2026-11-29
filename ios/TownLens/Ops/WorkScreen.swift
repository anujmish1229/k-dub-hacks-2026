import SwiftUI
import TownLensKit

/// Trabajo: the field crew's own view (web/src/ops/Campo.tsx), made for a phone held in one hand on a boat.
/// Work arrives as an offer to accept or decline; the day is a list in route order; a job opens to its questions,
/// "on my way" and "on site", and the report.
struct WorkScreen: View {
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    @State private var path: [String] = []
    @State private var declining: OpsJob?
    @State private var reason = ""
    @State private var busy: String?
    @State private var notice: String?

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                HeaderBand(title: LO.myWork.in(lang), subtitle: ops.me?.shortName)
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        OutboxBanner()
                        if let notice { Text(notice).font(.subheadline).foregroundStyle(Pal.alert).fixedSize(horizontal: false, vertical: true) }
                        if ops.sessionEnded { Text(LO.signedOut.in(lang)).font(.body).foregroundStyle(Pal.alert) }
                        if let c = ops.campo {
                            if ops.campoIsCached { Text(LO.offlineCopy.in(lang)).font(.subheadline).foregroundStyle(Pal.ink2) }
                            content(c)
                        } else if ops.loadFailed {
                            Text(LO.couldntLoad.in(lang)).font(.body).foregroundStyle(Pal.ink2)
                        } else {
                            HStack(spacing: 10) { ProgressView(); Text(LO.loading.in(lang)).foregroundStyle(Pal.ink2) }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 18)
                }
                .refreshable { await ops.loadCampo(); await ops.flush() }
                .background(Pal.sand)
            }
            .background(Pal.sand)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { id in JobScreen(jobID: id) }
        }
        .task { await ops.loadCampo() }
        .alert(LO.whyCant.in(lang), isPresented: Binding(get: { declining != nil }, set: { if !$0 { declining = nil } })) {
            TextField(LO.reason.in(lang), text: $reason)
            Button(LO.send.in(lang)) {
                if let j = declining { Task { await act(j, "decline", note: reason) } }
            }
            Button(LO.cancel.in(lang), role: .cancel) { declining = nil }
        } message: {
            Text(LO.officeSees.in(lang))
        }
    }

    @ViewBuilder func content(_ c: OpsCampo) -> some View {
        let today = opsTodayCR()
        let split = c.split(today: today)
        if let me = c.me { statusCard(me) }

        if !c.offers.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                SectionTitle(text: LO.offered.in(lang))
                ForEach(c.offers) { j in offerCard(j) }
            }
        }

        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: LO.today.in(lang))
            if split.today.isEmpty {
                Text(LO.nothingToday.in(lang)).font(.body).foregroundStyle(Pal.ink3)
            } else {
                ForEach(Array(split.today.enumerated()), id: \.element.id) { i, j in
                    NavigationLink(value: j.id) { todayRow(j, order: i + 1) }
                        .buttonStyle(PressStyle())
                        .accessibilityIdentifier("todayJob")
                }
            }
        }

        if !split.later.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                SectionTitle(text: LO.comingUp.in(lang))
                VStack(spacing: 0) {
                    ForEach(Array(split.later.enumerated()), id: \.element.id) { i, j in
                        if i > 0 { Hairline() }
                        NavigationLink(value: j.id) { laterRow(j) }.buttonStyle(PressStyle())
                    }
                }
                .background(Pal.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Pal.rule, lineWidth: 1))
            }
        }

        if !c.done.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text(LO.doneWeek.in(lang)).font(Typo.panel(18)).foregroundStyle(Pal.ink2).accessibilityAddTraits(.isHeader)
                ForEach(c.done) { j in
                    NavigationLink(value: j.id) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            JobCode(code: j.code)
                            Text("\(j.template.name.in(lang)), \(j.place)\(j.status == "verified" ? " (\(LO.reviewed.in(lang)))" : "")")
                                .font(.subheadline).foregroundStyle(Pal.ink2).multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                        }
                        .frame(minHeight: 32)
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }

    func statusCard(_ me: OpsCrew) -> some View {
        let off = me.status == "off"
        let moving = me.status == "en_route" || me.status == "on_site"
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(LO.todayIAm.in(lang)).font(.subheadline).foregroundStyle(Pal.ink2)
                Text((OpsNames.crewStatus[me.status] ?? Bi(me.status, me.status)).in(lang)).font(Typo.title).foregroundStyle(Pal.ink)
            }
            Spacer(minLength: 8)
            Button((off ? LO.imAvailable : LO.notToday).in(lang)) {
                Task { busy = "status"; await ops.setStatus(off ? "available" : "off"); busy = nil }
            }
            .buttonStyle(OutlineButtonStyle())
            .disabled(moving || busy != nil)
            .opacity(moving ? 0.45 : 1)
            .accessibilityIdentifier("opsStatusToggle")
        }
        .padding(16)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Pal.rule, lineWidth: 1))
    }

    func offerCard(_ j: OpsJob) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            JobHead(job: j)
            Text(whenLine(j)).font(.body).foregroundStyle(Pal.ink).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 10) {
                Button(LO.accept.in(lang)) { Task { await act(j, "accept") } }
                    .buttonStyle(PrimaryButtonStyle())
                    .accessibilityIdentifier("opsAccept")
                Button { reason = ""; declining = j } label: { Text(LO.cant.in(lang)).frame(maxWidth: .infinity) }
                    .buttonStyle(OutlineButtonStyle())
                    .accessibilityIdentifier("opsDecline")
            }
            .disabled(busy != nil)
            .padding(.top, 4)
        }
        .padding(16)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Pal.ink, lineWidth: 2))
    }

    func whenLine(_ j: OpsJob) -> String {
        var s = j.date.map { lang.longDate($0) } ?? LO.noDate.in(lang)
        if let h = j.startHour { s += ", \(opsHourLabel(h))" }
        let access = (OpsNames.access[j.access] ?? Bi(j.access, j.access)).in(lang)
        let hours = j.totalHours.formatted(.number.precision(.fractionLength(0...1)).locale(lang.locale))
        return "\(s). \(access), ~\(hours) h \(LO.inAll.in(lang))."
    }

    func todayRow(_ j: OpsJob, order: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text("\(order)").font(.caption.weight(.bold).monospacedDigit()).foregroundStyle(.white)
                    .frame(width: 24, height: 24).background(Pal.ink, in: Circle())
                if let h = j.startHour { Text(opsHourLabel(h)).font(.subheadline.monospacedDigit().weight(.semibold)).foregroundStyle(Pal.ink2) }
                StageChip(stage: j.status)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Pal.ruleStrong)
            }
            JobHead(job: j)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Pal.paper, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Pal.rule, lineWidth: 1))
        .contentShape(Rectangle())
    }

    func laterRow(_ j: OpsJob) -> some View {
        HStack(spacing: 12) {
            Text(j.date.map { lang.date($0, year: false) } ?? "–").font(.subheadline.weight(.bold)).frame(width: 64, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(j.template.name.in(lang)).font(.headline).foregroundStyle(Pal.ink).lineLimit(1)
                Text(j.place).font(.subheadline).foregroundStyle(Pal.ink2).lineLimit(1)
            }
            Spacer(minLength: 8)
            JobCode(code: j.code)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .contentShape(Rectangle())
    }

    func act(_ j: OpsJob, _ action: String, note: String? = nil) async {
        busy = j.id + action
        notice = nil
        let r = await ops.send(OpsJobAction(id: j.id, action: action, note: note), code: j.code)
        busy = nil
        declining = nil
        if case .refused(let why) = r { notice = LO.refused(lang, ["why": why]) }
        if r == .sent { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    }
}

/// "1 envío guardado en el teléfono…": shown wherever the crew works while something waits for signal.
struct OutboxBanner: View {
    @Environment(OpsModel.self) var ops
    @Environment(\.lang) var lang
    var body: some View {
        if ops.queued > 0 {
            Label((ops.queued == 1 ? LO.queuedOne.in(lang) : LO.queuedMany(lang, ["n": "\(ops.queued)"])), systemImage: "tray.and.arrow.up")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Pal.ink)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Pal.dryWash, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .accessibilityIdentifier("opsOutbox")
        }
    }
}

/// The job's code, the priority, the type and the place.
struct JobHead: View {
    @Environment(\.lang) var lang
    let job: OpsJob
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                JobCode(code: job.code)
                PriorityChip(priority: job.priority)
            }
            Text(job.template.name.in(lang)).font(Typo.panel(20)).foregroundStyle(Pal.ink).multilineTextAlignment(.leading)
            Text(job.place).font(.subheadline).foregroundStyle(Pal.ink2).multilineTextAlignment(.leading)
        }
    }
}

struct JobCode: View {
    let code: String
    var body: some View {
        Text(code).font(.caption.monospacedDigit().weight(.semibold)).foregroundStyle(Pal.ink2)
            .padding(.horizontal, 6).padding(.vertical, 2)
            .background(Pal.paperDim, in: RoundedRectangle(cornerRadius: 4))
            .overlay(RoundedRectangle(cornerRadius: 4).stroke(Pal.rule, lineWidth: 1))
    }
}

struct PriorityChip: View {
    @Environment(\.lang) var lang
    let priority: String
    var body: some View {
        if priority == "urgent" || priority == "high" {
            Text((OpsNames.priority[priority] ?? Bi(priority, priority)).in(lang))
                .font(.caption.weight(.bold))
                .foregroundStyle(priority == "urgent" ? Color.white : Pal.alert)
                .padding(.horizontal, 8).padding(.vertical, 2)
                .background(priority == "urgent" ? Pal.alert : Color.clear, in: Capsule())
                .overlay(Capsule().stroke(Pal.alert, lineWidth: 1))
        }
    }
}

struct StageChip: View {
    @Environment(\.lang) var lang
    let stage: String
    var body: some View {
        Text((OpsNames.stage[stage] ?? Bi(stage, stage)).in(lang))
            .font(.caption.weight(.semibold))
            .foregroundStyle(stage == "in_progress" ? Pal.ink : Pal.ink2)
            .padding(.horizontal, 8).padding(.vertical, 2)
            .background(Pal.paperDim, in: Capsule())
            .overlay(Capsule().stroke(stage == "in_progress" ? Pal.ink : Pal.ruleStrong, lineWidth: stage == "in_progress" ? 1.5 : 1))
    }
}
