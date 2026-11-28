import XCTest

/// Best effort: adds the Town Lens widget to the Simulator's Home Screen through Springboard's widget gallery.
final class WidgetTests: XCTestCase {
    let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    func attach(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }

    func testAddWidgetToHomeScreen() throws {
        let a = XCUIApplication(); a.launchArguments = ["-silent", "-skipIntro"]; a.launch() // makes sure the widget extension is installed and registered
        XCUIDevice.shared.press(.home)
        sleep(1)
        sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 1.5)
        attach("1-jiggle")
        let edit = sb.buttons["Edit"]
        if edit.waitForExistence(timeout: 3) {
            edit.tap()
            let add = sb.buttons["Add Widget"]
            XCTAssertTrue(add.waitForExistence(timeout: 3)); add.tap()
        } else {
            let plus = sb.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Add Widget' OR label == 'Add'")).firstMatch
            XCTAssertTrue(plus.waitForExistence(timeout: 3)); plus.tap()
        }
        attach("2-gallery")
        let search = sb.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 4))
        search.tap(); search.typeText("Town Lens")
        sleep(2)
        attach("3-search")
        let hit = sb.cells.matching(NSPredicate(format: "label CONTAINS 'Town Lens'")).firstMatch
        let hit2 = sb.buttons.matching(NSPredicate(format: "label CONTAINS 'Town Lens'")).firstMatch
        if hit.waitForExistence(timeout: 3) { hit.tap() } else { XCTAssertTrue(hit2.waitForExistence(timeout: 3)); hit2.tap() }
        sleep(2)
        attach("4-preview")
        let addButton = sb.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'Add Widget'")).firstMatch
        XCTAssertTrue(addButton.waitForExistence(timeout: 3)); addButton.tap()
        sleep(2)
        sb.buttons["Done"].firstMatch.tap()
        sleep(2)
        attach("5-home")
    }
}
