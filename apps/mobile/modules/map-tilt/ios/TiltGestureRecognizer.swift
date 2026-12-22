import UIKit
import UIKit.UIGestureRecognizerSubclass

/// MapLibre has its own tilt gesture, but whichever of tilt, pinch and turn starts first shuts the others out. With
/// the fingers apart, a tiny pinch nearly always wins. This one watches alongside them, slows nothing down, and takes
/// over once the fingers clearly go up or down together. MapLibre still does the tilting.
final class TiltGestureRecognizer: UIPanGestureRecognizer, UIGestureRecognizerDelegate {
  private static let tiltMap = NSSelectorFromString("handleTwoFingerDragGesture:")
  private var starts: [UITouch: CGPoint] = [:]
  private var tilting = false

  /// Adds one to a MapLibre map that has none yet.
  static func attach(to map: UIView) {
    guard map.responds(to: tiltMap),
      map.gestureRecognizers?.contains(where: { $0 is TiltGestureRecognizer }) != true
    else { return }
    map.addGestureRecognizer(TiltGestureRecognizer(map: map))
  }

  private init(map: UIView) {
    super.init(target: map, action: Self.tiltMap)
    minimumNumberOfTouches = 2
    maximumNumberOfTouches = 2
    delegate = self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesBegan(touches, with: event)
    // Both count from when the second finger lands: the first may already have moved.
    (Array(starts.keys) + touches).forEach { starts[$0] = $0.location(in: view) }
    if starts.count > 2 && !tilting { state = .failed }
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    if tilting {
      super.touchesMoved(touches, with: event)
      return
    }
    let fingers = Array(starts)
    guard fingers.count == 2 else { return }
    switch TwoFingerDrag.read(
      from: (fingers[0].value, fingers[1].value),
      to: (fingers[0].key.location(in: view), fingers[1].key.location(in: view)))
    {
    case .undecided:
      break
    case .other:
      state = .failed
    case .tilt:
      tilting = true
      stopOthers()
      super.touchesMoved(touches, with: event)
      // From here on, or the map would jump by the distance it took to decide.
      setTranslation(.zero, in: view)
    }
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesEnded(touches, with: event)
    touches.forEach { starts[$0] = nil }
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    super.touchesCancelled(touches, with: event)
    touches.forEach { starts[$0] = nil }
  }

  override func reset() {
    super.reset()
    starts = [:]
    tilting = false
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
  ) -> Bool {
    true
  }

  /// Turning a recognizer off and on makes it drop the fingers that are down now.
  private func stopOthers() {
    view?.gestureRecognizers?
      .filter {
        $0 !== self && $0.isEnabled
          && ($0 is UIPanGestureRecognizer || $0 is UIPinchGestureRecognizer
            || $0 is UIRotationGestureRecognizer)
      }
      .forEach {
        $0.isEnabled = false
        $0.isEnabled = true
      }
  }
}
