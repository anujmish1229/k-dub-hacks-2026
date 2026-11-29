import Foundation

// The field office (web/src/ops): residents' requests and radar flags become jobs, the coordinator offers them to
// the field crew, and the crew accept, go and report from their phone. These are the API's JSON shapes
// (web/src/ops/types.ts), decoded leniently: one odd or missing field never breaks a screen.

/// A Spanish / English pair, as in the website's `T`.
public struct Bi: Sendable, Hashable {
    public let es: String
    public let en: String
    public init(_ es: String, _ en: String) { self.es = es; self.en = en }
}

extension KeyedDecodingContainer {
    /// A field that may be missing, null or the wrong type: nil instead of a thrown error.
    func soft<T: Decodable>(_ type: T.Type, _ key: Key) -> T? {
        (try? decodeIfPresent(type, forKey: key)) ?? nil
    }

    /// A list where one bad element is skipped instead of failing the whole list.
    func softList<T: Decodable>(_ type: T.Type, _ key: Key) -> [T] {
        guard let raw = soft([Soft<T>].self, key) else { return [] }
        return raw.compactMap(\.value)
    }
}

/// Decodes one element if it can; nil if it can't.
struct Soft<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

/// A measure in a report: a number or a choice key.
public enum MeasureValue: Codable, Sendable, Hashable {
    case number(Double)
    case text(String)

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let d = try? c.decode(Double.self) { self = .number(d) } else { self = .text(try c.decode(String.self)) }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .number(let d): try c.encode(d)
        case .text(let s): try c.encode(s)
        }
    }

    public var text: String? { if case .text(let s) = self { s } else { nil } }
    public var number: Double? { if case .number(let d) = self { d } else { nil } }
}

public struct OpsMaterial: Codable, Sendable, Hashable {
    public var id: String
    public var qty: Double
    public init(id: String, qty: Double) { self.id = id; self.qty = qty }
}

public struct OpsUser: Decodable, Sendable, Hashable {
    public var id: String
    public var name: String
    public var role: String
    public var org: String
    public var community: String

    public init(id: String, name: String, role: String, org: String = "", community: String = "") {
        self.id = id; self.name = name; self.role = role; self.org = org; self.community = community
    }

    enum K: String, CodingKey { case id, name, role, org, community }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        name = c.soft(String.self, .name) ?? ""
        role = c.soft(String.self, .role) ?? ""
        org = c.soft(String.self, .org) ?? ""
        community = c.soft(String.self, .community) ?? ""
    }

    /// "Karla Vargas (demo)" -> "Karla Vargas"
    public var shortName: String { name.replacingOccurrences(of: " (demo)", with: "") }
    public var isCrew: Bool { role == "crew" }
    public var isResident: Bool { role == "resident" }
}

public struct OpsCrew: Decodable, Sendable, Hashable {
    public var user: OpsUser
    public var title: String
    public var base: String
    public var status: String
    public var currentCode: String?

    enum K: String, CodingKey { case title, base, status, current }
    enum Cur: String, CodingKey { case code }
    public init(from decoder: Decoder) throws {
        user = try OpsUser(from: decoder)
        let c = try decoder.container(keyedBy: K.self)
        title = c.soft(String.self, .title) ?? ""
        base = c.soft(String.self, .base) ?? ""
        status = c.soft(String.self, .status) ?? "available"
        currentCode = (try? c.nestedContainer(keyedBy: Cur.self, forKey: .current))?.soft(String.self, .code)
    }
}

public struct OpsReport: Decodable, Sendable, Hashable {
    public var outcome: String?
    public var measures: [String: MeasureValue]
    public var note: String

    enum K: String, CodingKey { case outcome, measures, note }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        outcome = c.soft(String.self, .outcome)
        measures = c.soft([String: MeasureValue].self, .measures) ?? [:]
        note = c.soft(String.self, .note) ?? ""
    }
}

public struct OpsJob: Decodable, Sendable, Hashable, Identifiable {
    public var id: String
    public var code: String
    public var type: String
    public var status: String
    public var priority: String
    public var place: String
    /** [lon, lat] */
    public var at: LonLat?
    public var access: String
    public var summary: String
    public var scopeExtra: [String]
    public var date: String?
    public var startHour: Double?
    public var durationH: Double
    public var travelKm: Double
    public var materials: [OpsMaterial]
    public var travelH: Double?
    public var report: OpsReport?

    enum K: String, CodingKey { case id, code, type, status, priority, place, at, access, summary, scopeExtra, date, startHour, durationH, travelKm, materials, estimate, report }
    enum Est: String, CodingKey { case travelH }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        code = c.soft(String.self, .code) ?? id
        type = c.soft(String.self, .type) ?? "other"
        status = c.soft(String.self, .status) ?? "open"
        priority = c.soft(String.self, .priority) ?? "normal"
        place = c.soft(String.self, .place) ?? ""
        if let p = c.soft([Double].self, .at), p.count == 2 { at = LonLat(p[0], p[1]) }
        access = c.soft(String.self, .access) ?? "road"
        summary = c.soft(String.self, .summary) ?? ""
        scopeExtra = c.soft([String].self, .scopeExtra) ?? []
        date = c.soft(String.self, .date)
        startHour = c.soft(Double.self, .startHour)
        durationH = c.soft(Double.self, .durationH) ?? 1
        travelKm = c.soft(Double.self, .travelKm) ?? 0
        materials = c.softList(OpsMaterial.self, .materials)
        travelH = (try? c.nestedContainer(keyedBy: Est.self, forKey: .estimate))?.soft(Double.self, .travelH)
        report = c.soft(OpsReport.self, .report)
    }

    public var template: OpsTemplate { OpsTemplate.for(type) }
    /** hours in all, trip included (the offer card's "~2.4 h en total") */
    public var totalHours: Double { ((travelH ?? 0) + durationH).rounded(toPlaces: 1) }
    public var isOpen: Bool { status == "scheduled" || status == "in_progress" }
    public var isFinished: Bool { status == "done" || status == "verified" }
}

public struct OpsResource: Decodable, Sendable, Hashable {
    public var id: String
    public var kind: String
    public var name: String
    public var unit: String

    enum K: String, CodingKey { case id, kind, name, unit }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        id = try c.decode(String.self, forKey: .id)
        kind = c.soft(String.self, .kind) ?? ""
        name = c.soft(String.self, .name) ?? id
        unit = c.soft(String.self, .unit) ?? ""
    }
}

/// GET /api/ops/campo
public struct OpsCampo: Decodable, Sendable {
    public var me: OpsCrew?
    public var offers: [OpsJob]
    public var jobs: [OpsJob]
    public var done: [OpsJob]
    public var resources: [OpsResource]

    enum K: String, CodingKey { case me, offers, jobs, done, resources }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        me = c.soft(OpsCrew.self, .me)
        offers = c.softList(OpsJob.self, .offers)
        jobs = c.softList(OpsJob.self, .jobs)
        done = c.softList(OpsJob.self, .done)
        resources = c.softList(OpsResource.self, .resources)
    }

    /// Today's jobs (today's date, or already under way) in route order, and the rest for "coming up".
    public func split(today: String) -> (today: [OpsJob], later: [OpsJob]) {
        let now = jobs.filter { $0.date == today || $0.status == "in_progress" }
        let ids = Set(now.map(\.id))
        return (now, jobs.filter { !ids.contains($0.id) })
    }

    public func resourceName(_ id: String) -> String { resources.first { $0.id == id }?.name ?? id }

    /// The same job, replaced by a newer copy from the server (after accept, en_route, done).
    public mutating func update(_ job: OpsJob) {
        offers.removeAll { $0.id == job.id }
        jobs.removeAll { $0.id == job.id }
        done.removeAll { $0.id == job.id }
        switch job.status {
        case "offered": offers.append(job)
        case "scheduled", "in_progress": jobs.append(job); jobs.sort(by: OpsCampo.routeOrder)
        case "done", "verified": done.insert(job, at: 0)
        default: break
        }
    }

    static func routeOrder(_ a: OpsJob, _ b: OpsJob) -> Bool {
        if (a.date ?? "9999") != (b.date ?? "9999") { return (a.date ?? "9999") < (b.date ?? "9999") }
        return (a.startHour ?? 99) < (b.startHour ?? 99)
    }
}

/// POST /api/ops/voice: what the voice note filled in.
public struct OpsVoiceResult: Decodable, Sendable {
    public var transcript: String
    public var outcome: String?
    public var measures: [String: MeasureValue]
    public var note: String
    public var materials: [OpsMaterial]
    public var filled: [String]

    enum K: String, CodingKey { case transcript, outcome, measures, note, materials, filled }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        transcript = c.soft(String.self, .transcript) ?? ""
        outcome = c.soft(String.self, .outcome)
        measures = c.soft([String: MeasureValue].self, .measures) ?? [:]
        note = c.soft(String.self, .note) ?? ""
        materials = c.softList(OpsMaterial.self, .materials)
        filled = c.soft([String].self, .filled) ?? []
    }
}

/// Wrappers for {"me": …} and {"job": …}.
public struct OpsMe: Decodable, Sendable {
    public var me: OpsUser?
    enum K: String, CodingKey { case me }
    public init(from decoder: Decoder) throws { me = try decoder.container(keyedBy: K.self).soft(OpsUser.self, .me) }
}

public struct OpsJobReply: Decodable, Sendable {
    public var job: OpsJob?
    enum K: String, CodingKey { case job }
    public init(from decoder: Decoder) throws { job = try decoder.container(keyedBy: K.self).soft(OpsJob.self, .job) }
}

// MARK: - The report the crew sends

public struct OpsReportBody: Encodable, Sendable {
    public var outcome: String
    public var measures: [String: MeasureValue]
    public var materialsUsed: [OpsMaterial]
    public var note: String
    public var transcript: String
    public var radar: String?
    public var ai: [String]

    public init(outcome: String, measures: [String: MeasureValue], materialsUsed: [OpsMaterial], note: String, transcript: String, radar: String?, ai: [String]) {
        self.outcome = outcome; self.measures = measures; self.materialsUsed = materialsUsed
        self.note = note; self.transcript = transcript; self.radar = radar; self.ai = ai
    }
}

/// The body of POST /api/ops/job.
public struct OpsJobAction: Encodable, Sendable {
    public var id: String
    public var action: String
    public var note: String?
    public var report: OpsReportBody?
    public var photo: String?

    public init(id: String, action: String, note: String? = nil, report: OpsReportBody? = nil, photo: String? = nil) {
        self.id = id; self.action = action; self.note = note; self.report = report; self.photo = photo
    }
}

/// "0,2" or "0.2" -> 0.2; empty or nonsense -> nil.
public func parseMeasureNumber(_ s: String) -> Double? {
    let t = s.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
    guard !t.isEmpty, let d = Double(t), d.isFinite else { return nil }
    return d
}

/// 7.5 -> "7:30", as hourLabel() on the website.
public func opsHourLabel(_ h: Double) -> String {
    var hh = Int(h.rounded(.down)), mm = Int(((h - h.rounded(.down)) * 60).rounded())
    if mm == 60 { hh += 1; mm = 0 }
    return "\(hh):\(mm < 10 ? "0" : "")\(mm)"
}

/// Today's date in Costa Rica (UTC−6, no daylight saving), as todayCR() on the website.
public func opsTodayCR(_ now: Date = .now) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(secondsFromGMT: -6 * 3600)
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: now)
}

extension Double {
    func rounded(toPlaces p: Int) -> Double {
        let k = pow(10, Double(p))
        return (self * k).rounded() / k
    }
}

// MARK: - Offline outbox

/// A POST made without signal, waiting on the phone (web/src/ops/Campo.tsx's outbox).
public struct OutboxItem: Codable, Sendable, Identifiable, Hashable {
    public var id: String
    /** the route under /api/ops/, e.g. "job" */
    public var route: String
    public var body: Data
    public var code: String
    public var at: Date
    public var attempts: Int

    public init(id: String = UUID().uuidString, route: String, body: Data, code: String, at: Date = .now, attempts: Int = 0) {
        self.id = id; self.route = route; self.body = body; self.code = code; self.at = at; self.attempts = attempts
    }
}

public enum OutboxVerdict: Sendable, Equatable {
    /** the server took it */
    case sent
    /** the server refused it (wrong stage, not yours any more): drop it */
    case drop
    /** no answer, signed out or a server fault: try again later */
    case keep
}

public enum Outbox {
    /// What to do with a queued item after one try. nil status means no response at all (no network).
    /// 401 is kept: the session ran out, and the report goes once the person signs in again.
    public static func verdict(status: Int?, attempts: Int) -> OutboxVerdict {
        guard let s = status else { return .keep }
        if (200..<300).contains(s) { return .sent }
        if s == 401 { return .keep }
        if (400..<500).contains(s) { return .drop }
        // a server fault: retry a few times, then give up so a broken item can't block the queue forever
        return attempts >= 8 ? .drop : .keep
    }
}

/// The outbox as a JSON file (Application Support, file protection set by the app).
public struct OutboxFile: Sendable {
    public let url: URL
    public init(url: URL) { self.url = url }

    public func load() -> [OutboxItem] {
        guard let d = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([OutboxItem].self, from: d)) ?? []
    }

    @discardableResult
    public func save(_ items: [OutboxItem]) -> Bool {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(items).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return true
        } catch {
            return false
        }
    }

    @discardableResult
    public func append(_ item: OutboxItem) -> Bool { save(load() + [item]) }
}

// MARK: - Voice notes

public enum WAV {
    /// A plain 44-byte-header PCM WAV from whatever AVAudioRecorder wrote (it can add chunks such as FLLR before
    /// "data"). nil when the file has no fmt or data chunk.
    public static func canonical(_ d: Data) -> Data? {
        let b = [UInt8](d)
        func tag(_ o: Int, _ s: String) -> Bool { o + 4 <= b.count && Array(b[o..<(o + 4)]) == Array(s.utf8) }
        guard b.count >= 12, tag(0, "RIFF"), tag(8, "WAVE") else { return nil }
        func u32(_ o: Int) -> Int { Int(b[o]) | Int(b[o + 1]) << 8 | Int(b[o + 2]) << 16 | Int(b[o + 3]) << 24 }
        var o = 12
        var fmt: ArraySlice<UInt8>?
        var pcm: ArraySlice<UInt8>?
        while o + 8 <= b.count {
            let n = u32(o + 4)
            let start = o + 8, end = min(b.count, start + n)
            if tag(o, "fmt ") { fmt = b[start..<end] } else if tag(o, "data") { pcm = b[start..<end] }
            o = start + n + (n & 1)
        }
        guard let f = fmt, f.count >= 16, let data = pcm else { return nil }
        var out = Data()
        func put32(_ v: Int) { var x = UInt32(truncatingIfNeeded: v).littleEndian; withUnsafeBytes(of: &x) { out.append(contentsOf: $0) } }
        out.append(contentsOf: Array("RIFF".utf8)); put32(36 + data.count)
        out.append(contentsOf: Array("WAVE".utf8))
        out.append(contentsOf: Array("fmt ".utf8)); put32(16); out.append(contentsOf: f.prefix(16))
        out.append(contentsOf: Array("data".utf8)); put32(data.count); out.append(contentsOf: data)
        return out
    }

    /// Seconds and loudest sample of a canonical 16-bit mono WAV, to refuse a silent or empty note before it is
    /// sent: given silence, the voice model can invent a whole report.
    public static func level(_ canonicalWAV: Data, rate: Int = 16_000) -> (seconds: Double, peak: Int) {
        let b = [UInt8](canonicalWAV)
        guard b.count > 44 else { return (0, 0) }
        var peak = 0
        var i = 44
        while i + 1 < b.count {
            let v = Int(Int16(bitPattern: UInt16(b[i]) | UInt16(b[i + 1]) << 8))
            peak = max(peak, abs(v))
            i += 2
        }
        return (Double(b.count - 44) / Double(rate * 2), peak)
    }

    /// Long enough and loud enough to be worth sending (at least a second, above a whisper of noise).
    public static func worthSending(_ canonicalWAV: Data) -> Bool {
        let l = level(canonicalWAV)
        return l.seconds >= 1 && l.peak >= 500
    }
}
