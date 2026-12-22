import ExpoModulesCore

public class MapTiltModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MapTilt")
    View(MapTiltView.self) {}
  }
}

/// Goes around a map. It looks for the map under the finger, since React Native can swap the map view at any time.
final class MapTiltView: ExpoView {
  private static let mapClass: AnyClass? = NSClassFromString("MLNMapView")

  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    if let map = sequence(first: hit, next: { $0?.superview })
      .prefix(while: { $0 != nil && $0 !== self })
      .compactMap({ $0 })
      .first(where: { view in Self.mapClass.map { view.isKind(of: $0) } ?? false })
    {
      TiltGestureRecognizer.attach(to: map)
    }
    return hit
  }
}
