import Foundation
import Testing
@testable import TownLensKit

// The field office's JSON (a trimmed copy of GET /api/ops/campo from the seeded database), the templates and the outbox.

private let campoJSON = """
{"me":{"id":"u-karla","name":"Karla Vargas (demo)","role":"crew","org":"Guardaparques","community":"Caño Negro","active":true,"demo":true,
 "title":"Guardaparques","base":"Puesto del refugio, Caño Negro","baseAt":[-84.7914,10.8848],"certs":["boat"],"shiftStart":7,"shiftEnd":15,
 "days":[0,2],"status":"en_route","statusAt":"2026-11-29T14:28:01.383Z","current":{"id":"job-0003","code":"J-0003","place":"Caño Negro"}},
 "offers":[{"id":"job-0007","code":"J-0007","type":"ground_check","status":"offered","priority":"high","place":"PD-02, suroeste del refugio",
  "at":[-84.8128,10.8362],"access":"boat","summary":"Posible drenaje (ejemplo)","scopeExtra":[],"date":"2026-12-01","startHour":7,
  "durationH":1.5,"travelKm":16.4,"materials":[{"id":"gps","qty":1},{"id":"lifejacket","qty":2}],"estimate":{"travelH":0.9,"total":25296},"report":null}],
 "jobs":[{"id":"job-0003","code":"J-0003","type":"water_test","status":"in_progress","priority":"urgent","place":"Caño Negro, norte del pueblo",
  "at":[-84.78598,10.8941],"access":"road","summary":"Agua café","scopeExtra":["Llevar hielo"],"date":"2026-11-29","startHour":7.5,"durationH":1,
  "travelKm":3.1,"materials":[{"id":"coliform","qty":1},{"id":"bad"}],"estimate":null,"report":null},
  {"id":"job-0009","code":"J-0009","type":"a_new_type","status":"scheduled","priority":"normal","place":"Later","at":"nonsense","date":"2026-12-03",
   "startHour":null,"durationH":"two","travelKm":2},
  {"code":"no id, skipped"}],
 "done":[{"id":"job-0016","code":"J-0016","type":"water_test","status":"done","priority":"high","place":"Nueva Esperanza","at":[-84.8,10.9],
  "access":"road","date":"2026-11-27","startHour":8,"durationH":1,"travelKm":4,"materials":[],
  "report":{"note":"Cloro casi en cero.","outcome":"needs_follow_up","measures":{"rain":"no","sent":"yes","chlorine":0.1,"turbidity":3.2}}}],
 "resources":[{"id":"gps","kind":"kit","name":"GPS de mano","unit":"u","qty":2}]}
"""

@Test func campoDecodesTheSeededShape() throws {
    let c = try JSONDecoder().decode(OpsCampo.self, from: Data(campoJSON.utf8))
    #expect(c.me?.user.shortName == "Karla Vargas")
    #expect(c.me?.user.isCrew == true)
    #expect(c.me?.status == "en_route" && c.me?.currentCode == "J-0003")
    #expect(c.offers.map(\.code) == ["J-0007"])
    let offer = try #require(c.offers.first)
    #expect(offer.at == LonLat(-84.8128, 10.8362))
    #expect(offer.totalHours == 2.4)
    #expect(offer.materials.count == 2)
    #expect(c.resourceName("gps") == "GPS de mano" && c.resourceName("cooler") == "cooler")
}

@Test func oddFieldsDegradeInsteadOfBreakingTheList() throws {
    let c = try JSONDecoder().decode(OpsCampo.self, from: Data(campoJSON.utf8))
    // the element without an id is skipped; the one with odd fields keeps its defaults
    #expect(c.jobs.map(\.code) == ["J-0003", "J-0009"])
    let odd = c.jobs[1]
    #expect(odd.at == nil && odd.startHour == nil && odd.durationH == 1 && odd.access == "road")
    #expect(odd.template.name.es == "Otro trabajo", "an unknown type falls back to 'other'")
    // a bad material is dropped, the good one kept
    #expect(c.jobs[0].materials == [OpsMaterial(id: "coliform", qty: 1)])
    #expect(c.jobs[0].scopeExtra == ["Llevar hielo"])
    let rep = try #require(c.done.first?.report)
    #expect(rep.measures["chlorine"] == .number(0.1) && rep.measures["sent"] == .text("yes"))
}

@Test func todayIsTheDateOrWorkUnderWay() throws {
    let c = try JSONDecoder().decode(OpsCampo.self, from: Data(campoJSON.utf8))
    let s = c.split(today: "2026-11-30")
    #expect(s.today.map(\.code) == ["J-0003"], "in progress counts as today even on another date")
    #expect(s.later.map(\.code) == ["J-0009"])
}

@Test func acceptingMovesAnOfferIntoTheDay() throws {
    var c = try JSONDecoder().decode(OpsCampo.self, from: Data(campoJSON.utf8))
    var j = try #require(c.offers.first)
    j.status = "scheduled"
    c.update(j)
    #expect(c.offers.isEmpty)
    #expect(c.jobs.map(\.code) == ["J-0003", "J-0007", "J-0009"], "route order: date, then start hour")
    j.status = "done"
    c.update(j)
    #expect(c.done.first?.code == "J-0007" && !c.jobs.contains { $0.id == j.id })
}

@Test func templatesMatchTheWebsite() {
    #expect(Set(OpsTemplate.all.keys) == Set(OpsTemplate.types))
    let g = OpsTemplate.for("ground_check")
    #expect(g.scope.count == 4 && g.measures.map(\.key) == ["ditch", "widthM", "flowing", "water"])
    if case .number(let unit) = g.measures[1].kind { #expect(unit == "m") } else { Issue.record("widthM is a number") }
    let w = OpsTemplate.for("water_test")
    #expect(w.measures.map(\.key) == ["chlorine", "turbidity", "sent", "rain"])
    for t in OpsTemplate.all.values {
        for m in t.measures { #expect(m.key.range(of: "^[a-zA-Z]{1,20}$", options: .regularExpression) != nil, "the server drops other keys") }
        #expect(!t.name.es.isEmpty && !t.name.en.isEmpty)
    }
    #expect(OpsNames.requestKinds.allSatisfy { OpsNames.request[$0] != nil })
    #expect(FieldObservation.allCases.allSatisfy { OpsNames.requestKinds.contains(OpsNames.requestKind(for: $0)) })
}

@Test func reportBodyEncodesNumbersAsNumbers() throws {
    let r = OpsReportBody(outcome: "confirmed", measures: ["chlorine": .number(0.2), "sent": .text("yes")], materialsUsed: [OpsMaterial(id: "chlorine", qty: 2)],
                          note: "ok", transcript: "", radar: nil, ai: ["outcome"])
    let d = try JSONEncoder().encode(OpsJobAction(id: "job-0003", action: "done", report: r))
    let o = try #require(try JSONSerialization.jsonObject(with: d) as? [String: Any])
    #expect(o["id"] as? String == "job-0003" && o["action"] as? String == "done")
    let rep = try #require(o["report"] as? [String: Any])
    let m = try #require(rep["measures"] as? [String: Any])
    #expect(m["chlorine"] as? Double == 0.2 && m["sent"] as? String == "yes")
    #expect(o["photo"] == nil, "no photo key when there's no photo")
}

@Test func numbersAndHours() {
    #expect(parseMeasureNumber("0,2") == 0.2)
    #expect(parseMeasureNumber(" 3.5 ") == 3.5)
    #expect(parseMeasureNumber("") == nil && parseMeasureNumber("abc") == nil)
    #expect(opsHourLabel(7) == "7:00" && opsHourLabel(7.5) == "7:30" && opsHourLabel(13.25) == "13:15")
    // 03:00 UTC on Nov 30 is still Nov 29 in Costa Rica
    #expect(opsTodayCR(Date(timeIntervalSince1970: 1_796_007_600)) == "2026-11-29")
}

@Test func outboxKeepsWhatHadNoAnswerAndDropsWhatWasRefused() {
    #expect(Outbox.verdict(status: nil, attempts: 0) == .keep)
    #expect(Outbox.verdict(status: 200, attempts: 0) == .sent)
    #expect(Outbox.verdict(status: 409, attempts: 0) == .drop)
    #expect(Outbox.verdict(status: 403, attempts: 0) == .drop)
    #expect(Outbox.verdict(status: 401, attempts: 0) == .keep, "signed out: it goes after signing in again")
    #expect(Outbox.verdict(status: 503, attempts: 1) == .keep)
    #expect(Outbox.verdict(status: 500, attempts: 8) == .drop)
}

@Test func outboxFileRoundTrips() throws {
    let url = FileManager.default.temporaryDirectory.appending(path: "outbox-\(UUID().uuidString)/outbox.json")
    defer { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
    let f = OutboxFile(url: url)
    #expect(f.load().isEmpty)
    #expect(f.append(OutboxItem(route: "job", body: Data("{\"id\":\"job-0003\"}".utf8), code: "J-0003")))
    #expect(f.append(OutboxItem(route: "job", body: Data("{}".utf8), code: "J-0007")))
    #expect(f.load().map(\.code) == ["J-0003", "J-0007"])
    #expect(f.save([]))
    #expect(f.load().isEmpty)
}

@Test func wavLosesExtraChunks() throws {
    func le32(_ v: Int) -> [UInt8] { [UInt8(v & 0xff), UInt8(v >> 8 & 0xff), UInt8(v >> 16 & 0xff), UInt8(v >> 24 & 0xff)] }
    let fmt: [UInt8] = [1, 0, 1, 0] + le32(16000) + le32(32000) + [2, 0, 16, 0]
    let pcm: [UInt8] = [1, 2, 3, 4, 5, 6]
    let fllr = [UInt8](repeating: 0, count: 10)
    let body = Array("WAVE".utf8) + Array("fmt ".utf8) + le32(16) + fmt + Array("FLLR".utf8) + le32(fllr.count) + fllr + Array("data".utf8) + le32(pcm.count) + pcm
    let file = Data(Array("RIFF".utf8) + le32(body.count) + body)
    let out = try #require(WAV.canonical(file))
    #expect(out.count == 44 + pcm.count)
    #expect([UInt8](out.suffix(pcm.count)) == pcm)
    #expect([UInt8](out[36..<40]) == Array("data".utf8))
    #expect(WAV.canonical(Data("not a wav".utf8)) == nil)
}

@Test func silentOrShortNotesAreNotSent() {
    func wav(seconds: Double, amplitude: Int16) -> Data {
        let n = Int(seconds * 16_000)
        var d = Data(count: 44)
        for i in 0..<n {
            let v = UInt16(bitPattern: i % 2 == 0 ? amplitude : -amplitude)
            d.append(UInt8(v & 0xff)); d.append(UInt8(v >> 8))
        }
        return d
    }
    #expect(!WAV.worthSending(wav(seconds: 3, amplitude: 0)), "silence")
    #expect(!WAV.worthSending(wav(seconds: 0.3, amplitude: 8000)), "too short")
    #expect(WAV.worthSending(wav(seconds: 2, amplitude: 8000)))
    #expect(abs(WAV.level(wav(seconds: 2, amplitude: 8000)).seconds - 2) < 0.01)
}
