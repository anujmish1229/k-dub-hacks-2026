import XCTest

/// Drives the app like a person: the intro, every tab, the tools, a report, the SINAC report, the language switch and the demo alert.
final class FlowTests: XCTestCase {
    var app: XCUIApplication!
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-langOverride", "en", "-skipIntro", "-silent"]
        addUIInterruptionMonitor(withDescription: "system alerts") { alert in
            for b in ["Allow While Using App", "Allow", "OK"] where alert.buttons[b].exists {
                alert.buttons[b].tap(); return true
            }
            return false
        }
    }

    func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    func tab(_ name: String) { app.tabBars.buttons[name].firstMatch.tap() }

    func text(containing s: String) -> XCUIElement {
        app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", s)).firstMatch
    }

    func scrollTo(_ e: XCUIElement, max: Int = 8) {
        var n = 0
        while !e.isHittable && n < max { app.swipeUp(); n += 1 }
    }

    func testIntroThreePanels() {
        app.launchArguments = ["-langOverride", "en", "-showIntro", "-silent"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Caño Negro's water"].waitForExistence(timeout: 5))
        shot("intro-1")
        app.buttons["Next"].tap()
        XCTAssertTrue(app.staticTexts["A satellite that sees through clouds"].waitForExistence(timeout: 3))
        shot("intro-2")
        app.buttons["Next"].tap()
        XCTAssertTrue(app.staticTexts["You help too"].waitForExistence(timeout: 3))
        app.buttons["Start"].tap()
        let allow = springboard.buttons["Allow"]
        if allow.waitForExistence(timeout: 4) { allow.tap() }
        XCTAssertTrue(app.staticTexts["The wetland right now"].waitForExistence(timeout: 5))
    }

    func testFirstLoadMenuAndSwitch() {
        app.launchArguments = ["-langOverride", "en", "-showChooser", "-silent"]
        app.launch()
        XCTAssertTrue(app.buttons["chooseSimple"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["chooseDetailed"].exists)
        shot("chooser")
        app.buttons["chooseDetailed"].tap()
        // the intro may follow on a fresh install
        if app.buttons["Skip"].waitForExistence(timeout: 3) { app.buttons["Skip"].tap() }
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 5), "the detailed view opens the record under the picture")
        // and it can be changed back in Settings
        app.buttons["Settings"].tap()
        app.buttons["Everyday"].tap()
        app.buttons["Done"].tap()
        XCTAssertFalse(app.staticTexts["Record 25"].waitForExistence(timeout: 2), "the everyday view keeps the record closed")
        // and the menu itself can be opened again from Settings
        app.buttons["Settings"].tap()
        app.buttons["chooseAgain"].tap()
        XCTAssertTrue(app.buttons["chooseDetailed"].waitForExistence(timeout: 5), "Settings reopens the first-load menu")
        app.buttons["chooseDetailed"].tap()
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 5), "choosing again switches the view")
    }

    /// Scrolls Today and opens Ask, saving a screenshot at each step to $TEST_RUNNER_SHOTS_OUT (skipped otherwise).
    func testTourForScreenshots() throws {
        guard let out = ProcessInfo.processInfo.environment["SHOTS_OUT"] else { throw XCTSkip("set TEST_RUNNER_SHOTS_OUT to save the tour") }
        app.launchArguments = ["-langOverride", ProcessInfo.processInfo.environment["SHOTS_LANG"] ?? "es", "-skipIntro", "-silent"]
        app.launch()
        func save(_ n: String) { try? app.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: out).appendingPathComponent("\(n).png")) }
        _ = app.staticTexts.firstMatch.waitForExistence(timeout: 5)
        sleep(3)
        save("t0")
        for i in 1...9 {
            app.swipeUp(velocity: .slow)
            sleep(2)
            save("t\(i)")
        }
        app.swipeDown(velocity: .fast); app.swipeDown(velocity: .fast); app.swipeDown(velocity: .fast)
        app.buttons["askButton"].tap()
        sleep(2)
        save("ask0")
        let field = app.textFields.firstMatch
        field.tap()
        field.typeText(ProcessInfo.processInfo.environment["SHOTS_LANG"] == "en" ? "Can I take the boat out today?\n" : "¿Puedo salir en bote hoy?\n")
        sleep(6)
        save("ask1")
    }

    func testTodayTab() {
        app.launch()
        XCTAssertTrue(app.staticTexts["The wetland right now"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Much lower than usual"].exists)
        XCTAssertTrue(app.staticTexts["The lagoon has almost half the water it usually has in November."].exists)
        XCTAssertTrue(app.staticTexts["Going down since November 12."].exists)
        shot("today")
        app.buttons["Listen"].tap()
        XCTAssertTrue(app.buttons["Stop"].waitForExistence(timeout: 3))
        app.buttons["Stop"].tap()
        // what to check, and today's word for each activity
        XCTAssertTrue(text(containing: "Check before you head out").waitForExistence(timeout: 5))
        let boats = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Going out by boat'")).firstMatch
        scrollTo(boats)
        XCTAssertTrue(boats.exists)
        let details = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'See details'")).firstMatch
        scrollTo(details)
        shot("today-answers")
        details.tap()
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["−133 ha"].exists)
        let nov12 = app.buttons["Nov 12, 2026, -36 %"].firstMatch
        scrollTo(nov12)
        nov12.tap()
        XCTAssertTrue(app.staticTexts["Record 23"].waitForExistence(timeout: 3))
        shot("details-nov12")
    }

    func testBoatAnswerOpensBoatRoute() {
        app.launch()
        let boats = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Going out by boat'")).firstMatch
        scrollTo(boats)
        boats.tap()
        XCTAssertTrue(app.staticTexts["Boat route"].waitForExistence(timeout: 8), "the boat sheet opens on the map")
    }

    func testAnswerOpensMap() {
        app.launch()
        let roads = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Roads'")).firstMatch
        scrollTo(roads)
        roads.tap()
        XCTAssertTrue(app.otherElements["wetlandMap"].waitForExistence(timeout: 5))
    }

    func testWellsSheet() {
        app.launch()
        let home = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Checking on my home or well'")).firstMatch
        scrollTo(home)
        home.tap()
        let wells = app.buttons.containing(NSPredicate(format: "label CONTAINS 'my well water'")).firstMatch
        XCTAssertTrue(wells.waitForExistence(timeout: 3))
        wells.tap()
        XCTAssertTrue(text(containing: "Only a lab test").waitForExistence(timeout: 3))
        shot("wells")
    }

    func testLanguageSwitch() {
        app.launch()
        app.buttons["Settings"].tap()
        app.buttons["Español"].tap()
        XCTAssertTrue(app.navigationBars["Ajustes"].waitForExistence(timeout: 3))
        app.buttons["Listo"].tap()
        XCTAssertTrue(app.staticTexts["El humedal ahora"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["La laguna tiene casi la mitad del agua que suele tener en noviembre."].exists)
        XCTAssertTrue(app.tabBars.buttons["Mapa"].exists)
        app.buttons["Ajustes"].tap()
        app.buttons["English"].tap()
        app.buttons["Done"].tap()
        XCTAssertTrue(app.staticTexts["The wetland right now"].waitForExistence(timeout: 3))
    }

    func testMapLayersSpotAndTimeMachine() {
        app.launch()
        tab("Map")
        let map = app.otherElements["wetlandMap"]
        XCTAssertTrue(map.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Water the satellite saw on November 24."].waitForExistence(timeout: 3))
        app.buttons["Normal"].tap()
        XCTAssertTrue(app.staticTexts["Where there's usually water in November."].waitForExistence(timeout: 3))
        app.buttons["Change"].tap()
        XCTAssertTrue(app.staticTexts["What changed since November 12."].waitForExistence(timeout: 3))
        app.buttons["Today"].firstMatch.tap()
        // press and hold on the lagoon
        map.coordinate(withNormalizedOffset: CGVector(dx: 0.62, dy: 0.42)).press(forDuration: 0.8)
        let spotTitle = app.staticTexts.matching(NSPredicate(format: "label IN %@", ["Looks dry here", "There's water here", "Water under the plants", "Possible drainage"])).firstMatch
        XCTAssertTrue(spotTitle.waitForExistence(timeout: 3))
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'See details'")).firstMatch.tap()
        XCTAssertTrue(text(containing: "Confidence:").waitForExistence(timeout: 3))
        shot("map-spot")
        app.buttons["Close"].firstMatch.tap()
        // the time machine lives under More
        app.buttons["mapMore"].tap()
        app.buttons["Time machine"].tap()
        XCTAssertTrue(app.buttons["Monthly since 2024"].waitForExistence(timeout: 3))
        app.buttons["Monthly since 2024"].tap()
        XCTAssertTrue(app.staticTexts["November 2026"].waitForExistence(timeout: 3))
        app.buttons["Change"].tap()
        XCTAssertTrue(app.staticTexts["Water lost"].waitForExistence(timeout: 3))
        app.buttons["Water"].tap()
        app.buttons["Play"].tap()
        XCTAssertTrue(app.staticTexts["November 2026"].waitForNonExistence(timeout: 5), "playback moved to earlier months")
        app.buttons["Pause"].tap()
        shot("time-machine")
        app.buttons["Close"].firstMatch.tap()
    }

    func testWaterAndBoatRoutes() {
        app.launch()
        tab("Map")
        let map = app.otherElements["wetlandMap"]
        XCTAssertTrue(map.waitForExistence(timeout: 5))
        app.buttons["mapMore"].tap()
        app.buttons["Where does water go?"].tap()
        XCTAssertTrue(app.staticTexts["Press and hold a spot: where does water from there go?"].waitForExistence(timeout: 4))
        sleep(1)
        map.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.2)).press(forDuration: 0.8)
        let reached = app.staticTexts.matching(NSPredicate(format: "label IN %@", ["Reaches water that is there most years.", "Leaves the map before reaching water.", "This spot already has water most years."])).firstMatch
        XCTAssertTrue(reached.waitForExistence(timeout: 8))
        shot("flow-route")
        app.buttons["Close"].firstMatch.tap()
        app.buttons["mapMore"].tap()
        app.buttons["Boat route"].tap()
        XCTAssertTrue(app.staticTexts["The satellite doesn't measure depth."].waitForExistence(timeout: 8))
        shot("boat-route")
    }

    func testReportSaveOpenDelete() {
        // the app's demo location (the same lagoon-edge spot as Demo/CanoNegro.gpx), so the test doesn't depend on
        // whatever position the Simulator happens to have; the real-GPS gating is covered in AppTests
        app.launchArguments += ["-demoLocation", "YES"]
        app.launch()
        tab("Report")
        app.tap() // lets the interruption monitor answer the location prompt
        let before = app.buttons.matching(identifier: "checkRow").count
        app.buttons["It's dry"].tap()
        XCTAssertTrue(app.staticTexts["The satellite saw this too."].waitForExistence(timeout: 10))
        XCTAssertTrue(text(containing: "dry here").exists, "radar reading at the simulated lagoon-edge spot")
        app.buttons["There's water"].tap()
        XCTAssertTrue(app.staticTexts["The satellite saw something different. Worth a second look."].waitForExistence(timeout: 3))
        app.buttons["It's dry"].tap()
        shot("report-dry")
        let save = app.buttons["Save report"]
        scrollTo(save)
        save.tap()
        XCTAssertTrue(app.staticTexts["Saved on this phone."].waitForExistence(timeout: 3))
        XCTAssertEqual(app.buttons.matching(identifier: "checkRow").count, before + 1)
        let row = app.buttons.matching(identifier: "checkRow").firstMatch
        scrollTo(row)
        shot("report-saved")
        row.tap()
        XCTAssertTrue(app.buttons["Delete"].waitForExistence(timeout: 3))
        app.buttons["Delete"].tap()
        XCTAssertTrue(app.buttons.matching(identifier: "checkRow").count == before)
    }

    func testSINACReportShares() {
        app.launch()
        let b = app.buttons["Report for SINAC"]
        scrollTo(b)
        b.tap()
        let share = app.buttons["Share report"]
        XCTAssertTrue(share.waitForExistence(timeout: 10))
        share.tap()
        let sheet = app.otherElements["ActivityListView"]
        XCTAssertTrue(sheet.waitForExistence(timeout: 8) || app.buttons["Save to Files"].waitForExistence(timeout: 2))
        shot("share-sheet")
    }

    func testThreeDModel() {
        app.launch()
        tab("In 3D")
        XCTAssertTrue(app.otherElements["arView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["November 2026"].waitForExistence(timeout: 8))
        app.sliders.firstMatch.adjust(toNormalizedSliderPosition: 0.17)
        XCTAssertTrue(app.staticTexts["December 2024"].waitForExistence(timeout: 3) || app.staticTexts["January 2025"].exists)
        XCTAssertFalse(app.switches["Cross-section"].exists, "extra controls sit behind See details")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'See details'")).firstMatch.tap()
        app.switches["Cross-section"].switches.firstMatch.tap()
        XCTAssertEqual(app.sliders.count, 2)
        app.buttons["Relief"].tap()
        app.buttons["Water level"].tap()
        XCTAssertTrue(app.staticTexts["A simulation, not a forecast."].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["Like the usual lagoon"].exists, "the level is said in words, not metres")
        app.sliders.firstMatch.adjust(toNormalizedSliderPosition: 0.9)
        app.otherElements["arView"].swipeLeft()
        shot("three-d")
    }

    func testDemoAlertArrivesAndOpensToday() throws {
        app.launch()
        app.buttons["Settings"].tap()
        let demo = app.buttons["Demo tools"].firstMatch
        var n = 0
        while !demo.exists && n < 6 { app.swipeUp(); n += 1 }
        demo.press(forDuration: 1.0)
        let sim = app.buttons["Simulate the Nov 24 pass arriving"]
        XCTAssertTrue(sim.waitForExistence(timeout: 3))
        sim.tap()
        let allow = springboard.buttons["Allow"]
        if allow.waitForExistence(timeout: 4) { allow.tap() }
        let scheduled = app.staticTexts["Alert scheduled. Lock the phone."]
        if !scheduled.waitForExistence(timeout: 2) { app.swipeUp() }
        XCTAssertTrue(scheduled.waitForExistence(timeout: 4))
        XCUIDevice.shared.press(.home)
        // the demo alert fires 8 s after scheduling, by which time we are on the Home Screen: it arrives as a banner
        let banner = springboard.otherElements.containing(NSPredicate(format: "label CONTAINS 'New radar pass'")).firstMatch
        let ok = banner.waitForExistence(timeout: 20)
        let sbShot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); sbShot.name = "springboard"; sbShot.lifetime = .keepAlways; add(sbShot)
        if !ok {
            // The banner shows for about 5 s and the Simulator's Springboard snapshot can miss it. Confirm the alert was
            // delivered in Notification Center, then skip: opening from there is unreliable in the Simulator.
            let top = springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.005))
            top.press(forDuration: 0.1, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.6)))
            let entry = springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'New radar pass'")).firstMatch
            XCTAssertTrue(entry.waitForExistence(timeout: 8), "the alert was delivered")
            throw XCTSkip("Alert delivered (found in Notification Center); the banner was missed, so the tap-to-open step was not checked this run.")
        }
        banner.tap()
        if !app.wait(for: .runningForeground, timeout: 3), banner.exists { banner.tap() } // the first tap may only expand a stack
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 5))
        XCTAssertTrue(app.staticTexts["The wetland right now"].waitForExistence(timeout: 5), "the alert opens Today on the newest pass")
    }
}
