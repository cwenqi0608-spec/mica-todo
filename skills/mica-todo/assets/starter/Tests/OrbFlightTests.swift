import Foundation
import CoreGraphics

@main struct OrbFlightTests {
    static func main() {
        let work = CGRect(x: 8, y: 8, width: 704, height: 462)
        func toss(_ x: CGFloat, _ y: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> OrbFlight {
            OrbFlight(origin: CGPoint(x:x,y:y),velocity: CGPoint(x:vx,y:vy),area:work,diameter:44)
        }
        var speed = ReleaseVelocity()
        speed.add(.zero, at:0)
        speed.add(CGPoint(x:30,y:40), at:0.05)
        precondition(speed.value.x > 400 && speed.value.y > 500)
        speed.add(CGPoint(x:30,y:40), at:0.051)
        precondition(speed.value.y > 500, "One duplicate up event shouldn't kill a flick")
        speed.add(CGPoint(x:30,y:40), at:0.16)
        precondition(speed.value == .zero, "No stale velocity after holding still")
        speed.add(CGPoint(x:-300,y:400), at:0.16001)
        precondition(speed.value.x < 0 && speed.value.y > 0)
        precondition(hypot(speed.value.x,speed.value.y) <= 1050.01)
        let left = toss(100,302,-406,224)
        let right = toss(620,302,406,224)
        precondition(left.goal == CGPoint(x:30,y:319) && right.goal == CGPoint(x:690,y:319))
        precondition(toss(30,80,0,0).duration == 0, "No movement at rest")
        precondition(toss(30,80,-700,0).sample(at:0.075).center.x > 33)
        precondition(toss(100,100,500,0).sample(at:0.018).center.x > 100)
        precondition(toss(340,100,600,0).goal.x == 690)
        precondition(toss(340,100,0,0).goal == CGPoint(x:30,y:100))
        let corner=toss(45,440,-700,500)
        precondition(corner.goal == CGPoint(x:30,y:448))
        for fps in [60, 90, 120, 144] {
            let moments = (0...fps).map { Double($0) / Double(fps) }
            let path = moments.map { left.sample(at:$0) }
            let hit = path.firstIndex { $0.center.x == 30 }!
            let peak = path[hit...].map { $0.center.x }.max()!
            precondition((33...36).contains(peak) && path[hit].squeezeX > 0)
            var rising = true
            for i in path.indices {
                let p = path[i], r = right.sample(at:moments[i])
                precondition(abs(p.center.x + r.center.x - 720) < 0.00001)
                if i > hit {
                    if p.center.x < path[i-1].center.x { rising=false }
                    if !rising { precondition(p.center.x <= path[i-1].center.x, "Extra rebound") }
                }
            }
            precondition(!rising && path.last!.center == left.goal)
            print("\(fps) Hz: \(peak-30) pt rebound")
        }
        var count = 0
        for screen in [work,CGRect(x:-1911.3,y:-816.2,width:1905,height:1040)] {
            let bounds=screen.insetBy(dx:22,dy:22)
            for x in [ceil(bounds.minX),ceil(bounds.minX)+1,round(bounds.midX),floor(bounds.maxX)-35,floor(bounds.maxX)] {
                for y in [ceil(bounds.minY),round(bounds.midY),floor(bounds.maxY)-4,floor(bounds.maxY)] {
                    for vx in [-1050.0,-350,0,70,1050] {
                        for vy in [-1050.0,0,700] {
                            let p=CGPoint(x:x,y:y)
                            let f=OrbFlight(origin:p,velocity:CGPoint(x:vx,y:vy),area:screen,diameter:44)
                            precondition(f.sample(at:0).center == p && f.duration <= 0.66)
                            let end=f.sample(at:f.duration)
                            precondition(end.center == f.goal && end.squeezeX == 0 && end.squeezeY == 0)
                            for i in 0...120 {
                                let s=f.sample(at:Double(i)/120)
                                precondition((bounds.minX...bounds.maxX).contains(s.center.x))
                                precondition((bounds.minY...bounds.maxY).contains(s.center.y))
                                precondition((0...0.0421).contains(s.squeezeX) && (0...0.0421).contains(s.squeezeY))
                            }
                            count+=1
                        }
                    }
                }
            }
        }
        print("Passed \(count) screen and gesture combinations")
    }
}
