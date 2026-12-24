// The small look made from a real picture, and the sheet for looking back. These need macOS's drawing.

import CoreGraphics
import Foundation
import ImageIO
import Testing

@testable import FieverCore

private func picture(_ width: Int, _ height: Int, _ grey: CGFloat, words: String? = nil) -> CGImage {
  let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  context.setFillColor(CGColor(gray: grey, alpha: 1))
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  // Blocks the size of letters, 26 dots high on a screen 2048 wide.
  context.setFillColor(CGColor(gray: 0.1, alpha: 1))
  for (index, letter) in (words ?? "").unicodeScalars.enumerated() where letter != " " {
    context.fill(CGRect(x: 200 + index * 15, y: height - 300, width: 4 + Int(letter.value % 5), height: 26))
    context.fill(CGRect(x: 200 + index * 15, y: height - 300 + Int(letter.value % 20), width: 11, height: 4))
  }
  return context.makeImage()!
}

@Test func aLineOfTextOnARealScreenIsSeen() throws {
  let empty = try #require(WatchLook(picture(2048, 1280, 1)))
  let one = try #require(WatchLook(picture(2048, 1280, 1, words: "Two keys can land in one bucket")))
  let changed = (0..<WatchLook.cells).count { one.cell($0, differsFrom: empty) }
  #expect(changed >= Int(WatchJudge.news))
  #expect((0..<WatchLook.cells).allSatisfy { !one.cell($0, differsFrom: one) })
}

@Test func oneSheetHoldsUpToTwelvePictures() throws {
  let jpeg = try #require(makeSnapshot(picture(2048, 1280, 0.6, words: "Slide"), mark: nil, displaySize: .zero))
  for count in [1, 2, 5, 12] {
    let sheet = try #require(makeWatchSheet((0..<count).map { (jpeg, watchClock(Double($0) * 70)) }))
    let source = try #require(CGImageSourceCreateWithData(sheet as CFData, nil))
    let image = try #require(CGImageSourceCreateImageAtIndex(source, 0, nil))
    #expect(max(image.width, image.height) <= 2048)
    #expect(image.width >= 1200)
  }
  #expect(makeWatchSheet([]) == nil)
  #expect(makeWatchSheet([(Data([1, 2, 3]), "0:00")]) == nil)
}

@Test func aSmallerCopyGoesWithAQuestion() throws {
  let jpeg = try #require(makeSnapshot(picture(2048, 1280, 0.6), mark: nil, displaySize: .zero))
  let small = try #require(shrinkWatchPicture(jpeg))
  let source = try #require(CGImageSourceCreateWithData(small as CFData, nil))
  let image = try #require(CGImageSourceCreateImageAtIndex(source, 0, nil))
  #expect(image.width == 1024)
  #expect(image.height == 640)
}

@Test func manyPicturesArePickedEvenly() {
  #expect(watchSheetPick(Array(0..<5)) == [0, 1, 2, 3, 4])
  let picked = watchSheetPick(Array(0..<100))
  #expect(picked.count == 12)
  #expect(picked.first == 0)
  #expect(picked.last == 99)
}

@Test func timesReadLikeAPlayersClock() {
  #expect(watchClock(0) == "0:00")
  #expect(watchClock(245.9) == "4:05")
  #expect(watchClock(3729) == "1:02:09")
}
