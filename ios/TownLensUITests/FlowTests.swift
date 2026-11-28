import XCTest

/// Drives the app like a person: every tab, the tools, a field check, the report, the language switch and the demo alert.
final class FlowTests: XCTestCase {
    var app: XCUIApplication!
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-langOverride", "en"]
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

    func tab(_ name: String) { app.buttons[name].firstMatch.tap() }

    func testStatusTab() {
        app.launch()
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["The wetland is drier than normal."].exists)
        XCTAssertTrue(app.staticTexts["−133 ha"].exists)
        app.buttons["Read aloud"].tap()
        XCTAssertTrue(app.buttons["Stop"].waitForExistence(timeout: 3))
        app.buttons["Stop"].tap()
        XCTAssertTrue(app.buttons["Read aloud"].waitForExistence(timeout: 3))
        app.buttons["Sources and limits"].tap()
        XCTAssertTrue(app.staticTexts["Radar does not measure depth."].waitForExistence(timeout: 3))
        // pick an older pass from the strip: the record number changes
        app.buttons["Nov 12, 2026, -36 %"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Record 23"].waitForExistence(timeout: 3))
        shot("status-nov12")
        // a flag opens the map
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'PD-01'")).firstMatch.tap()
        XCTAssertTrue(app.otherElements["wetlandMap"].waitForExistence(timeout: 5))
    }

    func testLanguageSwitch() {
        app.launch()
        app.buttons["Settings"].tap()
        app.buttons["Español"].tap()
        XCTAssertTrue(app.staticTexts["Ajustes"].waitForExistence(timeout: 3))
        app.buttons["Listo"].tap()
        XCTAssertTrue(app.staticTexts["Acta 25"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.buttons["Mapa"].exists)
        app.buttons["Ajustes"].tap()
        app.buttons["English"].tap()
        app.buttons["Done"].tap()
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 3))
    }

    func testMapTimeMachineAndSpotCard() {
        app.launch()
        tab("Map")
        let map = app.otherElements["wetlandMap"]
        XCTAssertTrue(map.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["295"].waitForExistence(timeout: 5))
        // press and hold on the lagoon
        map.coordinate(withNormalizedOffset: CGVector(dx: 0.43, dy: 0.55)).press(forDuration: 0.8)
        XCTAssertTrue(app.staticTexts["Is there water here?"].waitForExistence(timeout: 3))
        shot("map-spot")
        app.buttons["Close"].firstMatch.tap()
        // months, change, play
        app.buttons["Monthly since 2024"].tap()
        XCTAssertTrue(app.staticTexts["November 2026"].waitForExistence(timeout: 3))
        app.buttons["Change"].tap()
        XCTAssertTrue(app.staticTexts["Water lost"].waitForExistence(timeout: 3))
        app.buttons["How often"].tap()
        app.buttons["Water"].tap()
        XCTAssertTrue(app.staticTexts["November 2026"].exists)
        app.buttons["Play"].tap()
        sleep(2)
        XCTAssertFalse(app.staticTexts["November 2026"].exists, "playback moved to earlier months")
        app.buttons["Pause"].tap()
        let paused = app.staticTexts.matching(NSPredicate(format: "label MATCHES '^[A-Z][a-z]+ 202[4-6]$'")).firstMatch.label
        sleep(2)
        XCTAssertTrue(app.staticTexts[paused].exists, "pause holds the month")
        shot("map-playing")
    }

    func testWaterAndBoatRoutes() {
        app.launch()
        tab("Map")
        let map = app.otherElements["wetlandMap"]
        XCTAssertTrue(map.waitForExistence(timeout: 5))
        app.buttons["Where does water go?"].tap()
        map.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.3)).press(forDuration: 0.8)
        let km = app.staticTexts["km"]
        XCTAssertTrue(km.waitForExistence(timeout: 8))
        shot("flow-route")
        app.buttons["Boat route"].tap()
        XCTAssertTrue(app.staticTexts["Open water, passable"].waitForExistence(timeout: 8))
        shot("boat-route")
    }

    func testFieldCheckSaveOpenDelete() {
        app.launch()
        tab("Check")
        app.tap() // lets the interruption monitor answer the location prompt
        XCTAssertTrue(app.staticTexts["dry here."].waitForExistence(timeout: 10), "radar reading at the simulated lagoon-edge spot")
        let before = app.buttons.matching(identifier: "checkRow").count
        app.buttons["Dry"].tap()
        XCTAssertTrue(app.staticTexts["Agrees."].waitForExistence(timeout: 3))
        app.buttons["Water"].tap()
        XCTAssertTrue(app.staticTexts["Disagrees, worth a second look."].waitForExistence(timeout: 3))
        app.buttons["Dry"].tap()
        app.buttons["Save check"].tap()
        XCTAssertTrue(app.staticTexts["Saved on this phone."].waitForExistence(timeout: 3))
        XCTAssertEqual(app.buttons.matching(identifier: "checkRow").count, before + 1)
        shot("check-saved")
        // it shows on the map as a pin, then open and delete it
        app.buttons.matching(identifier: "checkRow").firstMatch.tap()
        XCTAssertTrue(app.buttons["Delete"].waitForExistence(timeout: 3))
        app.buttons["Delete"].tap()
        XCTAssertTrue(app.buttons.matching(identifier: "checkRow").count == before)
    }

    func testReportShares() {
        app.launch()
        app.buttons["Create report"].tap()
        let share = app.buttons["Share report"]
        XCTAssertTrue(share.waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["Wetland water report"].exists)
        share.tap()
        // the system share sheet
        let sheet = app.otherElements["ActivityListView"]
        XCTAssertTrue(sheet.waitForExistence(timeout: 8) || app.buttons["Save to Files"].waitForExistence(timeout: 2))
        shot("share-sheet")
    }

    func testTableModel() {
        app.launch()
        tab("Table")
        XCTAssertTrue(app.otherElements["arView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["November 2026"].waitForExistence(timeout: 8))
        let slider = app.sliders.firstMatch
        slider.adjust(toNormalizedSliderPosition: 0.17) // about December 2024
        XCTAssertTrue(app.staticTexts["December 2024"].waitForExistence(timeout: 3) || app.staticTexts["January 2025"].exists)
        app.buttons["Cross-section"].tap()
        XCTAssertEqual(app.sliders.count, 2)
        app.buttons["Relief"].tap()
        app.buttons["Water level"].tap()
        XCTAssertTrue(app.staticTexts["A simulation, not a forecast."].waitForExistence(timeout: 3))
        app.sliders.firstMatch.adjust(toNormalizedSliderPosition: 0.9)
        // drag to orbit the preview
        app.otherElements["arView"].swipeLeft()
        shot("table-level")
    }

    func testDemoAlertArrivesAndOpensStatus() {
        app.launch()
        tab("Map") // so we can see the alert take us back to Status
        app.buttons["Settings"].tap()
        app.staticTexts["Demo tools"].press(forDuration: 1.0)
        let sim = app.buttons["Simulate the Nov 24 pass arriving"]
        XCTAssertTrue(sim.waitForExistence(timeout: 3))
        sim.tap()
        // notification permission, answered on the springboard
        let allow = springboard.buttons["Allow"]
        if allow.waitForExistence(timeout: 4) { allow.tap() }
        XCTAssertTrue(app.staticTexts["Alert scheduled. Lock the phone."].waitForExistence(timeout: 5))
        XCUIDevice.shared.press(.home)
        let banner = springboard.otherElements.containing(NSPredicate(format: "label CONTAINS 'New radar pass'")).firstMatch
        XCTAssertTrue(banner.waitForExistence(timeout: 15), "notification banner")
        let shotA = XCTAttachment(screenshot: springboard.screenshot()); shotA.name = "alert-banner"; shotA.lifetime = .keepAlways; add(shotA)
        banner.tap()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 5))
        XCTAssertTrue(app.staticTexts["Record 25"].waitForExistence(timeout: 5), "the alert opens Status on the newest pass")
    }
}
