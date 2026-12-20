// What the app tells the helper about places, and the small rules for finding them.
//
// Where it fits: the AI asks for "cafés near Gion", the helper sends places.find, PlaceFinder looks it
// up in Apple's maps, and a PlacesAnswer goes back. It holds names, metres and minutes, and never
// coordinates: where the user is stays in the app.

import Foundation

/// One place, as the helper and the AI get to know it.
public struct FoundPlace: Codable, Equatable, Sendable {
  /// The app's own name for this place, so the helper can ask for a map of it later.
  public var placeId: String
  public var title: String
  public var address: String
  /// Nil in a big area such as a city, where a distance from the middle means nothing.
  public var metres: Double?
  public var walkMinutes: Int?
  public var carMinutes: Int?

  public init(
    placeId: String, title: String, address: String, metres: Double? = nil, walkMinutes: Int? = nil,
    carMinutes: Int? = nil
  ) {
    self.placeId = placeId
    self.title = title
    self.address = address
    self.metres = metres
    self.walkMinutes = walkMinutes
    self.carMinutes = carMinutes
  }
}

/// Why there are no places.
public enum PlacesProblem: String, Codable, Sendable, Error {
  /// macOS is asking the user for permission right now.
  case asking
  case notAllowed = "not_allowed"
  case notFound = "not_found"
  case failed
}

public struct PlacesAnswer: Equatable, Sendable {
  /// The area that was searched. Nil when it was around the user.
  public var from: String?
  public var places: [FoundPlace]?
  public var error: PlacesProblem?

  public init(from: String? = nil, places: [FoundPlace]? = nil, error: PlacesProblem? = nil) {
    self.from = from
    self.places = places
    self.error = error
  }
}

/// "130 m from Kyoto" says nothing, but "130 m from Shinjuku Station" does. Neighbourhoods measured
/// 0 to 4 km across and cities about 50, so the line is drawn in between.
public func distancesMakeSense(areaKilometres: Double) -> Bool {
  areaKilometres <= 8
}

/// Travel time in whole minutes, and never zero.
public func wholeMinutes(_ seconds: Double) -> Int {
  max(1, Int((seconds / 60).rounded()))
}
