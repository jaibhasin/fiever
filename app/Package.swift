// swift-tools-version: 6.2
// The Mac app, split in two:
//   FieverCore  rules with no windows or hardware, so every rule can be tested quickly
//   Fiever      the real app: hotkey, microphone, speaker, notch and settings
import PackageDescription

let package = Package(
  name: "Fiever",
  platforms: [.macOS(.v26)],
  targets: [
    .target(name: "FieverCore"),
    .executableTarget(name: "Fiever", dependencies: ["FieverCore"]),
    .testTarget(name: "FieverCoreTests", dependencies: ["FieverCore"]),
    .testTarget(name: "FieverTests", dependencies: ["Fiever", "FieverCore"]),
  ]
)
