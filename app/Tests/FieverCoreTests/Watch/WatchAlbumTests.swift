// The pictures kept while watching along: which are thrown away first, and finding one by its time.

import Foundation
import Testing

@testable import FieverCore

private func page(_ keep: WatchJudge.PageKeep, _ since: Double) -> WatchJudge.KeptPage { .init(keep: keep, since: since) }
private let small = Data(count: 1000)

@Test func aPageThatComesBackNeedsNoNewPicture() {
  var album = WatchAlbum()
  #expect(album.needsPicture(for: page(.new(0), 0)))
  album.add(page(.new(0), 0), until: 30, jpeg: Data([1]))
  album.add(page(.new(1), 30), until: 40, jpeg: Data([2]))
  #expect(!album.needsPicture(for: page(.again(0), 40)))
  album.add(page(.again(0), 40), until: 60, jpeg: nil)
  #expect(album.pictures.count == 2)
  // It was on last, so it is the latest, with its first picture and both its times.
  #expect(album.latest(1).first?.jpeg == Data([1]))
  #expect(album.latest(1).first?.times == [WatchTime(from: 0, to: 30), WatchTime(from: 40, to: 60)])
  // Grown since then: the new picture shows all the old one did.
  album.add(page(.replace(0), 70), until: 80, jpeg: Data([3]))
  #expect(album.pictures.count == 2)
  #expect(album.latest(1).first?.jpeg == Data([3]))
}

@Test func lookingBackFindsWhatWasOn() {
  var album = WatchAlbum()
  #expect(album.between(0, 100).isEmpty)
  album.add(page(.new(0), 0), until: 60, jpeg: Data([1]))
  album.addShot(Data([2]), at: 70)
  album.addShot(Data([3]), at: 90)
  #expect(album.between(20, 30).map(\.jpeg) == [Data([1])])
  #expect(album.between(50, 75).map(\.jpeg) == [Data([1]), Data([2])])
  // Nothing was kept between these two, so the shot before them was still on.
  #expect(album.between(80, 85).map(\.jpeg) == [Data([2])])
  #expect(album.between(500, 600).map(\.jpeg) == [Data([3])])
}

@Test func aPageThatCameBackStaysInItsPlaceInAnEarlierPart() {
  var album = WatchAlbum()
  album.add(page(.new(0), 0), until: 30, jpeg: Data([1]))
  album.add(page(.new(1), 30), until: 40, jpeg: Data([2]))
  album.add(page(.again(0), 100), until: 120, jpeg: nil)
  #expect(album.between(0, 50).map(\.jpeg) == [Data([1]), Data([2])])
  #expect(album.between(0, 130).map(\.jpeg) == [Data([2]), Data([1])])
  // Nothing was kept here, and the second page was the last one on.
  #expect(album.between(60, 70).map(\.jpeg) == [Data([2])])
}

@Test func theTimeUnderAPictureLeadsBackToIt() {
  var album = WatchAlbum()
  album.add(page(.new(0), 0), until: 60.4, jpeg: Data([1]))
  album.addShot(Data([2]), at: 60.4)
  album.addShot(Data([3]), at: 64)
  #expect(album.between(60, 60.999).map(\.jpeg) == [Data([2])])
  #expect(album.between(30, 30.999).map(\.jpeg) == [Data([1])])
}

@Test func aThreeHourFilmFitsAndItsLastMinutesStayDetailed() {
  var album = WatchAlbum()
  let end = 3 * 3600.0
  for time in stride(from: 0, to: end, by: 4) { album.addShot(small, at: time) }
  #expect(album.pictures.count == WatchAlbum.most)
  let times = album.pictures.map(\.until)
  #expect(times == times.sorted())
  // The last two minutes keep a picture every ten seconds or better, and no part of the film is missing altogether.
  #expect(times.count { $0 > end - 120 } >= 12)
  let gaps = zip(times, times.dropFirst()).map { $1 - $0 }
  #expect((gaps.max() ?? .infinity) < 1200)
  #expect(times.first == 0)
}

@Test func slidesOutliveMomentsOfAFilm() {
  var album = WatchAlbum()
  for number in 0..<40 { album.add(page(.new(number), Double(number) * 10), until: Double(number) * 10 + 10, jpeg: small) }
  for shot in 0..<400 { album.addShot(small, at: 400 + Double(shot) * 4) }
  let pages = album.pictures.count { if case .page = $0.kind { true } else { false } }
  #expect(album.pictures.count == WatchAlbum.most)
  #expect(pages >= 25)
}

@Test func bigPicturesAreLimitedByTheirSize() {
  var album = WatchAlbum()
  for shot in 0..<100 { album.addShot(Data(count: 2_000_000), at: Double(shot)) }
  #expect(album.pictures.count == WatchAlbum.mostBytes / 2_000_000)
}
