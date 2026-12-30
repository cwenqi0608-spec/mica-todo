import Foundation
import CoreGraphics

/// AppKit screen coordinates, with the usable margin already removed.
struct OrbGeometry {
    static func area(for point: CGPoint, in areas: [CGRect]) -> CGRect {
        if let screen = areas.first(where: { $0.contains(point) }) { return screen }
        // A saved location can be in a display gap or on a disconnected screen.
        func distanceSquared(_ rect: CGRect) -> CGFloat {
            let dx = max(rect.minX - point.x, 0, point.x - rect.maxX)
            let dy = max(rect.minY - point.y, 0, point.y - rect.maxY)
            return dx * dx + dy * dy
        }
        return areas.min { distanceSquared($0) < distanceSquared($1) } ?? .zero
    }

    // Round edges inward so a fractional screen boundary never clips the window.
    private static func usable(_ area: CGRect) -> CGRect {
        let x = ceil(area.minX), y = ceil(area.minY)
        return CGRect(x: x, y: y, width: max(0, floor(area.maxX) - x),
                      height: max(0, floor(area.maxY) - y))
    }

    static func dock(center: CGPoint, diameter: CGFloat, area: CGRect) -> CGRect {
        let bounds = usable(area)
        let side = min(max(0, diameter.rounded()), bounds.width, bounds.height)
        let x = center.x < area.midX ? bounds.minX : bounds.maxX - side
        let y = min(max((center.y - side / 2).rounded(), bounds.minY), bounds.maxY - side)
        return CGRect(x: x, y: y, width: side, height: side)
    }

    static func card(topLeft: CGPoint, size: CGSize, area: CGRect) -> CGRect {
        let bounds = usable(area)
        let width = min(max(0, ceil(size.width)), bounds.width)
        let height = min(max(0, ceil(size.height)), bounds.height)
        let x = min(max(topLeft.x.rounded(), bounds.minX), bounds.maxX - width)
        let top = min(max(topLeft.y.rounded(), bounds.minY + height), bounds.maxY)
        return CGRect(x: x, y: top - height, width: width, height: height)
    }
}
