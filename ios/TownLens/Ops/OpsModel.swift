import Foundation
import Network
import Observation
import SwiftUI
import TownLensKit
import UIKit

/// The field office's API (web/server/ops/handle.ts): a same-origin cookie session (`tl_ops`, HttpOnly) kept by the
/// shared cookie store, JSON in and out.
enum OpsAPI {
    static let defaultBase = "https://town-lens.vercel.app"

    /// Overridable for local testing: `-opsBaseURL http://localhost:5173` on launch, or the `opsBaseURL` default.
    static var base: URL {
        if let s = UserDefaults.standard.string(forKey: "opsBaseURL"), let u = URL(string: s), u.scheme?.hasPrefix("http") == true { return u }
        return URL(string: defaultBase) ?? URL(fileURLWithPath: "/")
    }

    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.httpCookieStorage = .shared
        c.httpCookieAcceptPolicy = .always
        c.httpShouldSetCookies = true
        c.timeoutIntervalForRequest = 25
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    /// One reply: the HTTP status (nil when nothing answered: no network, timeout) and the body.
    struct Reply: Sendable {
        let status: Int?
        let data: Data
        var ok: Bool { status.map { (200..<300).contains($0) } ?? false }
        /** the server's {"error": "..."} */
        var error: String {
            ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["error"] as? String ?? "HTTP \(status ?? 0)"
        }
    }

    static func get(_ route: String, query: [URLQueryItem] = []) async -> Reply {
        var c = URLComponents(url: base.appending(path: "api/ops/\(route)"), resolvingAgainstBaseURL: false)
        if !query.isEmpty { c?.queryItems = query }
        guard let url = c?.url else { return Reply(status: nil, data: Data()) }
        return await run(URLRequest(url: url))
    }

    static func post(_ route: String, body: Data, timeout: TimeInterval = 25) async -> Reply {
        var r = URLRequest(url: base.appending(path: "api/ops/\(route)"), timeoutInterval: timeout)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = body
        return await run(r)
    }

    static func post<B: Encodable>(_ route: String, _ body: B, timeout: TimeInterval = 25) async -> Reply {
        guard let d = try? JSONEncoder().encode(body) else { return Reply(status: 400, data: Data()) }
        return await post(route, body: d, timeout: timeout)
    }

    private static func run(_ r: URLRequest) async -> Reply {
        do {
            let (d, resp) = try await session.data(for: r)
            return Reply(status: (resp as? HTTPURLResponse)?.statusCode, data: d)
        } catch {
            Log.ops.info("ops \(r.url?.path() ?? "", privacy: .public): no answer (\(error.localizedDescription, privacy: .public))")
            return Reply(status: nil, data: Data())
        }
    }
}

/// What happened to something the crew sent.
enum OpsSendResult: Equatable {
    case sent
    /** no signal: it waits in the outbox */
    case queued
    /** the server answered no (wrong stage, not yours) */
    case refused(String)
}

/// Who is signed in to the field office, their work, and the outbox of things sent without signal.
@MainActor
@Observable
final class OpsModel {
    static let shared = OpsModel()

    private(set) var me: OpsUser?
    private(set) var campo: OpsCampo?
    /** the work list shown is the copy saved on the phone (no connection) */
    private(set) var campoIsCached = false
    private(set) var loadFailed = false
    private(set) var sessionEnded = false
    private(set) var loading = false
    /** things waiting on the phone for signal */
    private(set) var queued = 0
    private(set) var online = true

    var isCrew: Bool { me?.isCrew == true }
    var isResident: Bool { me?.isResident == true }

    private let outbox: OutboxFile
    private let campoCache: URL
    private let monitor = NWPathMonitor()
    private var flushing = false
    /** bumped on every sign-in and sign-out, so a slower /me answer can't undo a newer sign-in */
    private var generation = 0
    private static let meKey = "opsMe"

    private init() {
        let dir = URL.applicationSupportDirectory.appending(path: "ops")
        outbox = OutboxFile(url: dir.appending(path: "outbox.json"))
        campoCache = dir.appending(path: "campo.json")
        if let d = UserDefaults.standard.data(forKey: Self.meKey) { me = (try? JSONDecoder().decode(OpsMe.self, from: d))?.me }
        if me?.isCrew == true, let d = try? Data(contentsOf: campoCache) {
            campo = try? JSONDecoder().decode(OpsCampo.self, from: d)
            campoIsCached = campo != nil
        }
        queued = outbox.load().count
        // runs on the monitor's queue, never the main actor: @Sendable keeps it from inheriting the main actor
        monitor.pathUpdateHandler = { @Sendable path in
            let up = path.status == .satisfied
            Task { @MainActor in OpsModel.shared.pathChanged(up) }
        }
        monitor.start(queue: DispatchQueue(label: "townlens.ops.path"))
    }

    /// At launch: who the saved cookie belongs to, then anything left in the outbox.
    func start() async {
        // only ask the server when this phone has signed in before: nobody else's launch touches the office
        let host = OpsAPI.base.host() ?? ""
        let hasCookie = (HTTPCookieStorage.shared.cookies ?? []).contains { $0.name == "tl_ops" && $0.domain.contains(host) }
        if me != nil || hasCookie { await refreshMe() }
        await flush()
    }

    private func pathChanged(_ up: Bool) {
        let cameBack = up && !online
        online = up
        if cameBack { Task { await flush(); if isCrew { await loadCampo() } } }
    }

    // MARK: session

    private func setMe(_ reply: OpsAPI.Reply) {
        guard let m = try? JSONDecoder().decode(OpsMe.self, from: reply.data) else { return }
        me = m.me
        sessionEnded = false
        if m.me != nil { UserDefaults.standard.set(reply.data, forKey: Self.meKey) } else { forget() }
    }

    func refreshMe() async {
        let g = generation
        let r = await OpsAPI.get("me")
        // no answer: keep the saved person, so the crew still sees their work offline
        if r.ok && g == generation { setMe(r) }
    }

    /// {"as": "crew"} or {"as": "resident"}, the demo people.
    func login(as role: String) async -> Bool {
        generation += 1
        let r = await OpsAPI.post("login", ["as": role])
        // a /me sent while this was in flight carried the old cookie: bump again so its answer is ignored
        generation += 1
        guard r.ok else { return false }
        setMe(r)
        campo = nil
        try? FileManager.default.removeItem(at: campoCache)
        if isCrew { await loadCampo() }
        await flush()
        return me != nil
    }

    func logout() async {
        generation += 1
        _ = await OpsAPI.post("logout", [String: String]())
        generation += 1
        let host = OpsAPI.base.host()
        for c in HTTPCookieStorage.shared.cookies ?? [] where c.name == "tl_ops" && (host == nil || c.domain.contains(host ?? "")) {
            HTTPCookieStorage.shared.deleteCookie(c)
        }
        forget()
    }

    private func forget() {
        me = nil
        campo = nil
        campoIsCached = false
        UserDefaults.standard.removeObject(forKey: Self.meKey)
        try? FileManager.default.removeItem(at: campoCache)
    }

    // MARK: work

    func loadCampo() async {
        loading = true
        defer { loading = false }
        let r = await OpsAPI.get("campo")
        switch r.status {
        case .some(200):
            guard let c = try? JSONDecoder().decode(OpsCampo.self, from: r.data) else { loadFailed = true; return }
            campo = c
            campoIsCached = false
            loadFailed = false
            try? FileManager.default.createDirectory(at: campoCache.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? r.data.write(to: campoCache, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        case .some(401):
            sessionEnded = true
        case .none:
            campoIsCached = campo != nil
            loadFailed = campo == nil
        default:
            loadFailed = campo == nil
        }
    }

    func setStatus(_ s: String) async {
        let r = await OpsAPI.post("status", ["status": s])
        if r.ok { await loadCampo() }
    }

    func job(_ id: String) -> OpsJob? {
        guard let c = campo else { return nil }
        return (c.offers + c.jobs + c.done).first { $0.id == id || $0.code == id }
    }

    /// POST /api/ops/job, or into the outbox when nothing answers. The list updates either way.
    func send(_ a: OpsJobAction, code: String) async -> OpsSendResult {
        guard let body = try? JSONEncoder().encode(a) else { return .refused("encode") }
        let r = await OpsAPI.post("job", body: body, timeout: a.photo == nil ? 25 : 60)
        if r.ok {
            if let j = (try? JSONDecoder().decode(OpsJobReply.self, from: r.data))?.job { campo?.update(j) }
            if a.action == "decline", var c = campo { c.offers.removeAll { $0.id == a.id }; c.jobs.removeAll { $0.id == a.id }; campo = c }
            if ["en_route", "on_site", "done"].contains(a.action) { await loadCampo() }
            return .sent
        }
        guard r.status == nil else { return .refused(r.error) }
        enqueue(OutboxItem(route: "job", body: body, code: code))
        // show it as done on the phone; the server's copy follows when it's sent
        if var j = job(a.id) {
            switch a.action {
            case "accept": j.status = "scheduled"
            case "en_route", "on_site":
                j.status = "in_progress"
                campo?.me?.status = a.action
            case "done": j.status = "done"
            case "decline": j.status = "open"
            default: break
            }
            campo?.update(j)
        }
        return .queued
    }

    // MARK: outbox

    private func enqueue(_ item: OutboxItem) {
        if !outbox.append(item) { Log.ops.error("Saving to the outbox failed") }
        queued = outbox.load().count
    }

    /// Send what's waiting. Kept: no answer, or signed out. Dropped: what the server refused (4xx).
    func flush() async {
        guard !flushing else { return }
        flushing = true
        defer { flushing = false }
        var left: [OutboxItem] = []
        var sent = 0
        let pending = outbox.load()
        guard !pending.isEmpty else { return }
        for var item in pending {
            let r = await OpsAPI.post(item.route, body: item.body, timeout: 60)
            item.attempts += 1
            switch Outbox.verdict(status: r.status, attempts: item.attempts) {
            case .sent: sent += 1
            case .drop: Log.ops.info("outbox: \(item.code, privacy: .public) refused (\(r.error, privacy: .public)), dropped")
            case .keep: left.append(item)
            }
        }
        // anything queued while this ran stays too
        let tried = Set(pending.map(\.id))
        outbox.save(left + outbox.load().filter { !tried.contains($0.id) })
        queued = outbox.load().count
        if sent > 0, isCrew { await loadCampo() }
    }

    // MARK: voice and requests

    enum VoiceOutcome {
        case filled(OpsVoiceResult)
        case notSetUp, offline, failed
    }

    func voice(_ wav: Data, jobType: String, lang: Lang) async -> VoiceOutcome {
        let body = ["audio": wav.base64EncodedString(), "purpose": "report", "jobType": jobType, "lang": lang.rawValue]
        let r = await OpsAPI.post("voice", body, timeout: 90)
        if r.ok, let v = try? JSONDecoder().decode(OpsVoiceResult.self, from: r.data) { return .filled(v) }
        if r.status == nil { return .offline }
        return r.status == 501 ? .notSetUp : .failed
    }

    struct RequestBody: Encodable {
        let kind: String
        let at: [Double]
        let text: String
        let place: String
        let photo: String?
    }

    /// A resident's field check, sent to the office as a request (POST /api/ops/requests).
    func sendRequest(_ b: RequestBody) async -> OpsSendResult {
        guard let body = try? JSONEncoder().encode(b) else { return .refused("encode") }
        let r = await OpsAPI.post("requests", body: body, timeout: 60)
        if r.ok { return .sent }
        guard r.status == nil else { return .refused(r.error) }
        enqueue(OutboxItem(route: "requests", body: body, code: b.kind))
        return .queued
    }
}

extension UIImage {
    /// A ~1000 px JPEG as a data URL, small enough for the API (under ~1 MB).
    func opsDataURL(maxSide: CGFloat = 1000) -> String? {
        guard let d = jpegForCheck(maxSide: maxSide) else { return nil }
        return "data:image/jpeg;base64," + d.base64EncodedString()
    }
}
