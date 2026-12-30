import Foundation
import CoreGraphics

/// Screen-space points per second. Keep only the tail of the gesture so a
/// quick change of direction or a pause before lifting has the expected effect.
struct ReleaseVelocity {
    private var samples: [(point: CGPoint, time: Double)] = []

    mutating func add(_ point: CGPoint, at time: Double) {
        if let last = samples.last, time < last.time { samples.removeAll() }
        samples.removeAll { time - $0.time > 0.09 }
        if samples.last?.time == time { samples.removeLast() }
        samples.append((point, time))
    }

    var value: CGPoint {
        guard let first = samples.first, let last = samples.last,
              last.time > first.time else { return .zero }
        let dt = max(0.008, last.time - first.time)
        let x = (last.point.x - first.point.x) / dt
        let y = (last.point.y - first.point.y) / dt
        let speed = hypot(x, y)
        guard speed > 20 else { return .zero }
        let factor = 1050 * tanh(speed / 1050) / speed
        return CGPoint(x: x * factor, y: y * factor)
    }
}

/// A single throw stays on the display under the release point. Sampling by
/// elapsed time keeps travel, impact and rest independent of display refresh.
struct OrbFlight {
    struct Sample {
        let center: CGPoint
        let squeezeX, squeezeY: CGFloat
    }
    let goal: CGPoint
    let duration: Double
    private let x, y: Axis

    init(origin: CGPoint, velocity: CGPoint, area: CGRect, diameter: CGFloat) {
        let carry = 0.074
        let projected = CGPoint(x: origin.x + velocity.x * carry, y: origin.y + velocity.y * carry)
        let rest = OrbGeometry.dock(center: projected, diameter: diameter, area: area)
        let left = ceil(area.minX) + rest.width / 2
        let right = floor(area.maxX) - rest.width / 2
        let bottom = ceil(area.minY) + rest.height / 2
        let top = floor(area.maxY) - rest.height / 2
        goal = CGPoint(x: rest.midX, y: rest.midY)
        x = Axis(from: origin.x, to: goal.x, speed: velocity.x,
                 wall: goal.x == left ? -1 : 1, room: right - left)
        let verticalWall: CGFloat = projected.y < bottom ? -1 : projected.y > top ? 1 : 0
        y = Axis(from: origin.y, to: goal.y, speed: velocity.y,
                 wall: verticalWall, room: top - bottom, coast: carry * 3)
        duration = max(x.duration, y.duration)
    }

    func sample(at seconds: Double) -> Sample {
        let a = x.sample(max(0, seconds)), b = y.sample(max(0, seconds))
        return Sample(center: CGPoint(x: a.position, y: b.position), squeezeX: a.squeeze, squeezeY: b.squeeze)
    }

    private struct Axis {
        let start, end, direction, launch, impact, height, room: CGFloat
        let arrival: Double
        static let contact = 0.017
        static let rebound = 0.19
        var duration: Double { arrival + (height > 0 ? Self.contact + Self.rebound : 0) }

        init(from start: CGFloat, to end: CGFloat, speed: CGFloat, wall: CGFloat,
             room: CGFloat, coast: Double = 0) {
            self.start = start
            self.end = end
            self.room = max(0, room)
            direction = wall
            let distance = abs(end - start)
            launch = speed * wall
            if wall == 0 || room <= 0 {
                // Free vertical travel eases to rest unless it meets a boundary.
                arrival = distance > 0 ? coast : 0
                impact = 0
                height = 0
                return
            }
            let natural = min(0.45, 0.155 + sqrt(distance) * 0.010)
            if distance == 0 && launch >= 0 {
                arrival = 0
                impact = launch
            } else {
                arrival = launch > 0 ? min(natural, 1.75 * distance / launch) : natural
                let average = distance / arrival
                impact = min(370, average * 0.62 + max(0, launch) * 0.14)
            }
            height = min(6, room, impact * 0.026, 1.1 + impact * 0.013)
        }

        func sample(_ time: Double) -> (position: CGFloat, squeeze: CGFloat) {
            if time >= duration { return (end, 0) }
            if direction == 0 {
                return (end + (start - end) * pow(1 - time / arrival, 3), 0)
            }
            let elapsed = time - arrival
            // Keep the contact brief, including one full frame at the wall.
            let pulse = max(0, 1 - abs(elapsed - 0.013) / 0.040)
            let squeeze = height * 0.007 * pulse * pulse * (3 - 2 * pulse)
            if elapsed < 0 {
                // Hermite tangents preserve the release velocity and a finite
                // approach speed. Opposing throws can first move away from rest.
                let t = time / arrival, u = 1 - t
                let initial = launch * arrival * t * u * u * (launch < 0 ? u : 1)
                let incoming = impact * arrival * t * t * u
                let remaining = abs(end - start) * u * u * (1 + 2 * t) - initial + incoming
                return (end - direction * min(room, max(0, remaining)), squeeze)
            }
            // One inward excursion, peaking at u = 1/3, with zero final speed.
            let u = max(0, (elapsed - Self.contact) / Self.rebound)
            let offset = height * 6.75 * u * (1 - u) * (1 - u)
            return (end - direction * offset, squeeze)
        }
    }
}
