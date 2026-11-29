import XCTest

/// The field office on the phone, against a running server with the seeded database:
///   TEST_RUNNER_OPS_URL=http://localhost:5173 xcodebuild test … -only-testing:TownLensUITests/OpsTests
/// Skipped without it (CI has no server). testCrewDay accepts Karla's offer if there is one, so re-offer it from the
/// web board afterwards; testOutbox marks her on site at J-0003. None of them sends a report.
final class OpsTests: XCTestCase {
    var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        guard let url = ProcessInfo.processInfo.environment["OPS_URL"] else { throw XCTSkip("set TEST_RUNNER_OPS_URL to a Town Lens server") }
        app = XCUIApplication()
        app.launchArguments = ["-langOverride", "es", "-skipIntro", "-silent", "-opsBaseURL", url]
    }

    func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    /// Settings > Oficina de campo: sign out if needed, sign in as the demo ranger, land on Trabajo.
    func testSignInFromSettings() {
        app.launch()
        app.buttons["Ajustes"].firstMatch.tap()
        app.buttons["opsSignIn"].firstMatch.tap()
        if app.buttons["opsSignOut"].waitForExistence(timeout: 4) {
            app.buttons["opsSignOut"].tap()
        }
        XCTAssertTrue(app.buttons["opsAsCrew"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["opsAsResident"].exists && app.buttons["opsAsOffice"].exists)
        shot("ops-sign-in")
        app.buttons["opsAsCrew"].tap()
        XCTAssertTrue(app.staticTexts["Mi trabajo"].waitForExistence(timeout: 10), "signing in as crew opens Trabajo")
        XCTAssertTrue(app.tabBars.buttons["Trabajo"].exists)
        XCTAssertTrue(app.staticTexts["Karla Vargas"].exists)
    }

    /// The first-launch menu's "Guardaparques: entrar" signs in and lands on Trabajo.
    func testSignInFromFirstLaunchMenu() {
        app.launchArguments = ["-langOverride", "es", "-showChooser", "-silent", "-opsBaseURL", app.launchArguments.last ?? ""]
        app.launch()
        XCTAssertTrue(app.buttons["chooseSignIn"].waitForExistence(timeout: 5))
        app.buttons["chooseSignIn"].tap()
        if app.buttons["opsSignOut"].waitForExistence(timeout: 3) { app.buttons["opsSignOut"].tap() }
        XCTAssertTrue(app.buttons["opsAsCrew"].waitForExistence(timeout: 5))
        app.buttons["opsAsCrew"].tap()
        // the intro may follow on a fresh install
        if app.buttons["Saltar"].waitForExistence(timeout: 4) { app.buttons["Saltar"].tap() }
        XCTAssertTrue(app.staticTexts["Mi trabajo"].waitForExistence(timeout: 10))
    }

    /// Offers, accept, today's job and its report form.
    func testCrewDay() {
        app.launchArguments += ["-opsDemo", "crew"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Mi trabajo"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["Hoy"].waitForExistence(timeout: 10))
        shot("ops-work")
        let accept = app.buttons["opsAccept"].firstMatch
        if accept.exists {
            accept.tap()
            XCTAssertTrue(app.staticTexts["Lo que viene"].waitForExistence(timeout: 10), "the accepted offer moves into the coming days")
            shot("ops-accepted")
        }
        let today = app.buttons["todayJob"].firstMatch
        XCTAssertTrue(today.waitForExistence(timeout: 5))
        today.tap()
        XCTAssertTrue(app.staticTexts["Qué revisar"].waitForExistence(timeout: 5))
        shot("ops-job")
        let voice = app.buttons["opsVoice"]
        var n = 0
        while !voice.isHittable && n < 6 { app.swipeUp(); n += 1 }
        XCTAssertTrue(voice.exists)
        XCTAssertTrue(app.staticTexts["Resultado"].exists)
        shot("ops-report")
        n = 0
        while !app.buttons["opsSendReport"].isHittable && n < 8 { app.swipeUp(); n += 1 }
        XCTAssertTrue(app.buttons["opsSendReport"].exists)
        shot("ops-report-bottom")
    }

    /// Nothing answers (TEST_RUNNER_OPS_DEAD_URL, e.g. http://localhost:5999): "Ya llegué" waits on the phone, and
    /// goes on the next launch that reaches the server.
    func testOutbox() throws {
        guard let live = ProcessInfo.processInfo.environment["OPS_URL"], let dead = ProcessInfo.processInfo.environment["OPS_DEAD_URL"] else {
            throw XCTSkip("set TEST_RUNNER_OPS_DEAD_URL to an address where nothing listens")
        }
        let base = ["-langOverride", "es", "-skipIntro", "-silent", "-tab", "work"]
        app.launchArguments += ["-opsDemo", "crew"]
        app.launch()
        XCTAssertTrue(app.buttons["todayJob"].firstMatch.waitForExistence(timeout: 10), "a fresh copy of the day is saved on the phone")
        app.terminate()

        app.launchArguments = base + ["-opsBaseURL", dead]
        app.launch()
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "Sin conexión")).firstMatch.waitForExistence(timeout: 15))
        app.buttons["todayJob"].firstMatch.tap()
        let step = app.buttons["opsOnSite"].exists ? app.buttons["opsOnSite"] : app.buttons["opsEnRoute"]
        XCTAssertTrue(step.waitForExistence(timeout: 5))
        step.tap()
        let outbox = app.descendants(matching: .any).matching(identifier: "opsOutbox").firstMatch
        XCTAssertTrue(outbox.waitForExistence(timeout: 30), "the step waits in the outbox")
        shot("ops-outbox")
        app.terminate()

        app.launchArguments = base + ["-opsBaseURL", live]
        app.launch()
        XCTAssertTrue(app.staticTexts["Mi trabajo"].waitForExistence(timeout: 10))
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: app.descendants(matching: .any).matching(identifier: "opsOutbox").firstMatch)
        wait(for: [gone], timeout: 20)
        shot("ops-outbox-sent")
    }

    /// A recorded note (TEST_RUNNER_OPS_VOICE_FILE, a WAV) fills the report through the server's AI; nothing is sent.
    func testVoiceFillsTheReport() throws {
        guard let f = ProcessInfo.processInfo.environment["OPS_VOICE_FILE"] else { throw XCTSkip("set TEST_RUNNER_OPS_VOICE_FILE to a spoken WAV") }
        app.launchArguments += ["-opsDemo", "crew", "-opsVoiceFile", f]
        app.launch()
        app.buttons["todayJob"].firstMatch.tap()
        let voice = app.buttons["opsVoice"]
        var n = 0
        while !voice.isHittable && n < 6 { app.swipeUp(); n += 1 }
        voice.tap()
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for b in ["Allow", "OK", "Permitir"] where springboard.buttons[b].waitForExistence(timeout: 2) { springboard.buttons[b].tap(); break }
        XCTAssertTrue(app.buttons.containing(NSPredicate(format: "label BEGINSWITH %@", "Grabando")).firstMatch.waitForExistence(timeout: 5))
        sleep(2)
        voice.tap()
        XCTAssertTrue(app.staticTexts["Lo que entendió"].waitForExistence(timeout: 60), "the transcript comes back")
        shot("ops-voice")
        app.swipeUp()
        app.swipeUp()
        shot("ops-voice-fields")
    }

    /// A resident saves a field check and sends it to the office. It writes a request and a draft job to the server's
    /// database, so it runs only with TEST_RUNNER_OPS_WRITE=1 (decline the request on the web board afterwards).
    func testResidentSendsACheck() throws {
        guard ProcessInfo.processInfo.environment["OPS_WRITE"] == "1" else { throw XCTSkip("set TEST_RUNNER_OPS_WRITE=1: this test creates a request") }
        app.launchArguments += ["-opsDemo", "resident", "-tab", "check", "-checkObs", "dry"]
        addUIInterruptionMonitor(withDescription: "location") { alert in
            for b in ["Allow While Using App", "Allow", "OK"] where alert.buttons[b].exists { alert.buttons[b].tap(); return true }
            return false
        }
        app.launch()
        let save = app.buttons["Guardar reporte"]
        var n = 0
        while !save.isHittable && n < 6 { app.swipeUp(); n += 1 }
        let enabled = expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: save)
        wait(for: [enabled], timeout: 15)
        save.tap()
        let send = app.buttons["opsSendToOffice"]
        XCTAssertTrue(send.waitForExistence(timeout: 10), "a signed-in resident can send the saved check")
        shot("resident-saved")
        send.tap()
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "Mandado a la oficina")).firstMatch.waitForExistence(timeout: 30))
        shot("resident-sent")
    }

    /// The whole report, start to finish, on a job set aside for it (TEST_RUNNER_OPS_REPORT_JOB, a code such as J-0019,
    /// scheduled today for Karla): on my way, answers, a note, send. Writes a report, so it also needs OPS_WRITE=1.
    func testReportGoesThrough() throws {
        let env = ProcessInfo.processInfo.environment
        guard env["OPS_WRITE"] == "1", let code = env["OPS_REPORT_JOB"] else { throw XCTSkip("set TEST_RUNNER_OPS_WRITE=1 and TEST_RUNNER_OPS_REPORT_JOB") }
        app.launchArguments += ["-opsDemo", "crew"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Mi trabajo"].waitForExistence(timeout: 10))
        let row = app.buttons.containing(NSPredicate(format: "label CONTAINS %@", code)).firstMatch
        var n = 0
        while !row.isHittable && n < 6 { app.swipeUp(); n += 1 }
        row.tap()
        if app.buttons["opsEnRoute"].waitForExistence(timeout: 5) { app.buttons["opsEnRoute"].tap() }
        XCTAssertTrue(app.buttons["opsOnSite"].waitForExistence(timeout: 10), "on my way, then on site")
        app.buttons["No se confirmó"].tap()
        n = 0
        while !app.buttons["Seco"].isHittable && n < 6 { app.swipeUp(); n += 1 }
        app.buttons["Seco"].tap()
        let note = app.descendants(matching: .any)["opsNote"]
        n = 0
        while !note.isHittable && n < 4 { app.swipeUp(); n += 1 }
        note.tap()
        note.typeText("Prueba desde el iPhone: no se vio el agua reportada.")
        n = 0
        while !app.buttons["opsSendReport"].isHittable && n < 8 { app.swipeUp(); n += 1 }
        shot("report-filled")
        app.buttons["opsSendReport"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["opsReportSent"].waitForExistence(timeout: 30), "the report went")
        shot("report-sent")
    }
}
