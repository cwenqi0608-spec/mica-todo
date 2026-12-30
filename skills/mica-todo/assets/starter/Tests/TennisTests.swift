import CoreGraphics
import Foundation
import simd

@main struct TennisTests {
    static func main() {
        // Guide curve samples around both panels: constant width even at
        // the four inflections, unit tangent gradient, no UV discontinuity.
        for i in 0...360 {
            let t=Float(i)*Float.pi/180
            let a:Float=3.2*cos(t)*sin(t)
            let z = -2*a/(1+sqrt(1+4*a*a))
            let p=SIMD3<Float>(cos(t)*sqrt(1-z*z),sin(t)*sqrt(1-z*z),z)
            let (d,n)=TennisBall.seam(p)
            precondition(abs(d)<0.00001 && abs(simd_dot(n,p))<0.00001)
            for sign:Float in [-1,1] {
                let edge=simd_normalize(p+n*sign*0.052)
                precondition(abs(TennisBall.seam(edge).distance-sign*0.052)<0.006)
            }
        }
        func motion(_ fps:Int)->TennisMotion {
            var m=TennisMotion()
            m.coast(SIMD3(4,-6,0))
            m.aim=SIMD3(0.1,-0.2,0)
            for _ in 0..<(fps*2) {m.advance(1/Float(fps))}
            precondition(!m.isActive)
            return m
        }
        let a=motion(60), b=motion(120)
        precondition(abs(simd_dot(a.pose.vector,b.pose.vector))>0.999999)
        var m=TennisMotion()
        m.roll(x:42,y:-37);m.roll(x:-42,y:37)
        precondition(abs(simd_dot(m.pose.vector,TennisBall.initial.vector))>0.999999)
        m.coast(SIMD3(0,50,0));precondition(abs(simd_length(m.spin)-13)<0.01)
        m.advance(0.15);m.stop();precondition(!m.isActive)
        let initial=TennisBall.image()
        let data=initial.dataProvider!.data! as Data
        let turned=TennisBall.image(rotation:m.pose).dataProvider!.data! as Data
        precondition(data != turned && initial.width==88 && data[3]==0)
        var seamPixels=0
        for i in stride(from:0,to:data.count,by:4){
            precondition(data[i]<=data[i+3] && data[i+1]<=data[i+3] && data[i+2]<=data[i+3])
            if data[i+2]>125 && data[i+3]>200{seamPixels+=1}
        }
        precondition(seamPixels>140 && seamPixels<900)
        for _ in 0..<10000 {m.turn(SIMD3(0.18,-0.31,0.01))}
        precondition(abs(simd_length(m.pose.vector)-1)<0.0001)
        print("360° seam, reversible roll, inertia and 60/120 Hz, idle stop, transparent rim and \(seamPixels) ivory pixels passed")
    }
}
