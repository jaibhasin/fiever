// Pictures for watching along: the small look from a screenshot, and one sheet with several kept
// pictures side by side, each with its time, so the AI can look back over many minutes for the price of
// one picture and then ask for the one it needs.
//
//   ┌────────┬────────┬────────┐
//   │ slide  │ slide  │ code   │   "12:40" under each, in minutes and seconds since watching began
//   │  0:12  │  3:05  │  7:48  │
//   └────────┴────────┴────────┘

import CoreGraphics
import CoreText
import Foundation
import ImageIO

extension WatchLook {
  /// Nil only when macOS can't make the small copy.
  public init?(_ image: CGImage) {
    var pixels = [UInt8](repeating: 0, count: Self.width * Self.height * 4)
    let drawn = pixels.withUnsafeMutableBytes { bytes -> Bool in
      guard let space = CGColorSpace(name: CGColorSpace.sRGB),
        let context = CGContext(
          data: bytes.baseAddress, width: Self.width, height: Self.height, bitsPerComponent: 8, bytesPerRow: Self.width * 4,
          space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { return false }
      context.interpolationQuality = .medium
      context.draw(image, in: CGRect(x: 0, y: 0, width: Self.width, height: Self.height))
      return true
    }
    guard drawn else { return nil }
    self.init(pixels: pixels)
  }
}

/// 245 seconds is "4:05", 3729 is "1:02:09".
public func watchClock(_ seconds: Double) -> String {
  let all = Int(max(0, seconds.isFinite ? seconds : 0))
  let rest = String(format: "%02d", all % 60)
  return all < 3600 ? "\(all / 60):\(rest)" : "\(all / 3600):\(String(format: "%02d", all / 60 % 60)):\(rest)"
}

/// The most pictures on one sheet. More would be too small to read.
public let watchSheetLimit = 12

/// The pictures of a sheet: all of them, or `limit` spread evenly, always with the first and the last.
public func watchSheetPick<T>(_ pictures: [T], limit: Int = watchSheetLimit) -> [T] {
  guard pictures.count > limit, limit > 1 else { return pictures }
  return (0..<limit).map { pictures[$0 * (pictures.count - 1) / (limit - 1)] }
}

/// One JPEG with these pictures in rows, oldest first, each with its label under it.
public func makeWatchSheet(_ pictures: [(jpeg: Data, label: String)]) -> Data? {
  let images = pictures.compactMap { picture in smaller(picture.jpeg, longSide: 1024).map { ($0, picture.label) } }
  guard let first = images.first?.0, first.width > 0, first.height > 0 else { return nil }
  let columns = images.count <= 1 ? 1 : images.count <= 4 ? 2 : images.count <= 9 ? 3 : 4
  let rows = (images.count + columns - 1) / columns
  let gap = 12.0
  let strip = 34.0
  let width = 2048.0
  let tileWidth = (width - gap * Double(columns + 1)) / Double(columns)
  let tileHeight = tileWidth * Double(first.height) / Double(first.width)
  let height = Double(rows) * (tileHeight + strip) + gap
  guard let space = CGColorSpace(name: CGColorSpace.sRGB),
    let context = CGContext(
      data: nil, width: Int(width), height: Int(height.rounded()), bitsPerComponent: 8, bytesPerRow: 0, space: space,
      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { return nil }
  context.setFillColor(CGColor(srgbRed: 0.13, green: 0.13, blue: 0.14, alpha: 1))
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  context.interpolationQuality = .high
  let font = CTFontCreateWithName("Helvetica-Bold" as CFString, 24, nil)
  for (index, (image, label)) in images.enumerated() {
    let x = gap + Double(index % columns) * (tileWidth + gap)
    // CoreGraphics counts y from the bottom.
    let top = height - gap - Double(index / columns) * (tileHeight + strip)
    // Another display's picture may have another shape, so it is fitted into its tile.
    let scale = min(tileWidth / Double(image.width), tileHeight / Double(image.height))
    let size = CGSize(width: Double(image.width) * scale, height: Double(image.height) * scale)
    context.draw(image, in: CGRect(x: x + (tileWidth - size.width) / 2, y: top - size.height, width: size.width, height: size.height))
    let words = NSAttributedString(
      string: label,
      attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(gray: 1, alpha: 1),
      ])
    context.textPosition = CGPoint(x: x + 4, y: top - tileHeight - 25)
    CTLineDraw(CTLineCreateWithAttributedString(words as CFAttributedString), context)
  }
  return context.makeImage().flatMap { makeSnapshot($0, mark: nil, displaySize: .zero) }
}

/// The same picture, smaller: enough to recognise what was on, at a quarter of the price.
public func shrinkWatchPicture(_ jpeg: Data, longSide: Int = 1024) -> Data? {
  smaller(jpeg, longSide: longSide).flatMap { makeSnapshot($0, mark: nil, displaySize: .zero) }
}

private func smaller(_ jpeg: Data, longSide: Int) -> CGImage? {
  guard let source = CGImageSourceCreateWithData(jpeg as CFData, nil) else { return nil }
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: longSide,
    kCGImageSourceCreateThumbnailWithTransform: false,
  ]
  return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
}
