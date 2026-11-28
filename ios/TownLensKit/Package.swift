// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "TownLensKit",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "TownLensKit", targets: ["TownLensKit"])],
    targets: [
        .target(name: "TownLensKit"),
        .testTarget(
            name: "TownLensKitTests",
            dependencies: ["TownLensKit"]
        ),
    ],
    swiftLanguageModes: [.v5]
)
