// swiftc Mac/OrbGeometry.swift Tests/OrbGeometryTests.swift -o .build/geometry && .build/geometry
import Foundation
import CoreGraphics

@main struct OrbGeometryTests {
    static func main() {
        let laptop = CGRect(x: 8, y: 50, width: 1424, height: 808)
        let left = CGRect(x: -1912, y: -820, width: 1904, height: 1040)
        let above = CGRect(x: 510, y: 920, width: 1280, height: 720)
        let screens = [laptop, left, above]
        func screen(_ x: CGFloat, _ y: CGFloat) -> CGRect {
            OrbGeometry.area(for: CGPoint(x: x, y: y), in: screens)
        }
        precondition(screen(-211, -600) == left)
        precondition(screen(100, 896) == laptop)
        precondition(screen(1780, 873) == above)
        precondition(screen(-1, 100) == left)
        precondition(screen(0, 100) == laptop, "Stable tie in the inter-display gap")
        precondition(OrbGeometry.area(for: CGPoint(x: -300, y: -400), in: [laptop]) == laptop)
        precondition(OrbGeometry.area(for: .zero, in: []) == .zero)

        func dock(_ x: CGFloat, _ y: CGFloat) -> CGRect {
            OrbGeometry.dock(center: CGPoint(x: x, y: y), diameter: 44, area: laptop)
        }
        precondition(dock(500, 220) == CGRect(x: 8, y: 198, width: 44, height: 44))
        precondition(dock(720, 220) == CGRect(x: 1388, y: 198, width: 44, height: 44))
        precondition(dock(-300, 0).minY == laptop.minY)
        precondition(dock(1800, 1200).maxY == laptop.maxY)
        let anchor = CGPoint(x: -1024, y: -10)
        let size = CGSize(width: 354, height: 373)
        let restored = OrbGeometry.card(topLeft: anchor, size: size, area: left)
        precondition(restored == CGRect(x: -1024, y: -383, width: 354, height: 373))
        let afterUnplug = OrbGeometry.card(topLeft: anchor, size: size, area: laptop)
        precondition(afterUnplug.origin == laptop.origin && afterUnplug.size == size)

        let tiny = CGRect(x: 5.25, y: -46.3, width: 39.5, height: 32.2)
        for area in screens + [tiny] {
            for x in [area.minX - 120, area.midX, area.maxX + 20] {
                for y in [area.minY, area.midY + 0.4, area.maxY + 100] {
                    let point = CGPoint(x: x, y: y)
                    let ball = OrbGeometry.dock(center: point, diameter: 45, area: area)
                    let card = OrbGeometry.card(topLeft: point, size: size, area: area)
                    precondition(area.contains(ball) && ball == ball.integral)
                    precondition(area.contains(card) && card == card.integral)
                    precondition(ball.width == ball.height)
                    precondition(ball.minX == ceil(area.minX) || ball.maxX == floor(area.maxX))
                    let center = CGPoint(x: ball.midX, y: ball.midY)
                    precondition(OrbGeometry.dock(center: center, diameter: ball.width, area: area) == ball)
                }
            }
        }
        print("Mica orb geometry tests passed")
    }
}
