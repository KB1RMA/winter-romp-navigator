import CoreGraphics

/// What two fingers are doing, from where they came down and where they are now.
enum TwoFingerDrag {
  case undecided
  /// Both going up or down together.
  case tilt
  /// A pinch, a turn or a sideways drag, which the map already handles.
  case other

  /// Points both fingers must cover together before this counts as a drag.
  private static let clear: CGFloat = 8
  /// Points one finger may cover while the other stays put. Gloved fingers rarely start together.
  private static let alone: CGFloat = 22
  /// Points the fingers may drift apart or together, plus a share of how far they went.
  private static let drift: CGFloat = 8

  static func read(from start: (CGPoint, CGPoint), to now: (CGPoint, CGPoint)) -> TwoFingerDrag {
    let across = CGPoint(x: start.1.x - start.0.x, y: start.1.y - start.0.y)
    // One finger above the other: up and down would be a pinch as often as a drag.
    if abs(across.y) > abs(across.x) { return .other }

    let first = CGPoint(x: now.0.x - start.0.x, y: now.0.y - start.0.y)
    let second = CGPoint(x: now.1.x - start.1.x, y: now.1.y - start.1.y)
    let least = min(abs(first.y), abs(second.y))
    let most = max(abs(first.y), abs(second.y))
    let up = (first.y + second.y) / 2
    let sideways = (first.x + second.x) / 2
    let spread =
      hypot(now.1.x - now.0.x, now.1.y - now.0.y) - hypot(across.x, across.y)

    if abs(spread) > drift + abs(up) * 0.4 { return .other }
    if first.y * second.y < 0 && least > 4 { return .other }
    if abs(sideways) > clear && abs(sideways) > abs(up) { return .other }
    if first.y * second.y > 0 && least >= clear && abs(up) > abs(sideways) * 1.5 {
      return least > most * 0.4 ? .tilt : .other
    }
    return most > alone && least < clear ? .other : .undecided
  }
}
