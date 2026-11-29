import Foundation
import os

/// Unified logging (Console.app, `log stream --predicate 'subsystem == "com.townlens.app"'`).
/// Personal data (coordinates, notes) is never logged; errors are `.public` so they are readable in the field.
enum Log {
    static let data = Logger(subsystem: "com.townlens.app", category: "data")
    static let checks = Logger(subsystem: "com.townlens.app", category: "checks")
    static let report = Logger(subsystem: "com.townlens.app", category: "report")
    static let ops = Logger(subsystem: "com.townlens.app", category: "ops")
}

/// Launch arguments for UI tests and screenshots (-tab, -seedCheck, -mapSpot …).
/// Compiled out of Release builds, so a shipped app ignores them.
enum LaunchArgs {
    static var all: [String] {
        #if DEBUG
        ProcessInfo.processInfo.arguments
        #else
        []
        #endif
    }

    static func has(_ flag: String) -> Bool { all.contains(flag) }

    static func value(_ flag: String) -> String? {
        let a = all
        guard let i = a.firstIndex(of: flag), i + 1 < a.count else { return nil }
        return a[i + 1]
    }
}

/// "10.88000° N, 84.77400° O": the hemisphere comes from the sign, so a position is never mislabelled.
func formatCoordinate(lat: Double, lon: Double, lang: Lang) -> String {
    let ns = lat >= 0 ? "N" : "S"
    let ew = lon >= 0 ? "E" : (lang == .es ? "O" : "W")
    return String(format: "%.5f° %@, %.5f° %@", abs(lat), ns, abs(lon), ew)
}
