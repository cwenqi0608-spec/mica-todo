import Foundation
import simd

/// A rotation is an axis multiplied by an angle, in screen space. Integrate
/// damping in seconds, so the same throw travels as far at 60 and 120 Hz.
struct TennisMotion {
    typealias V = SIMD3<Float>
    private(set) var pose=TennisBall.initial
    private(set) var spin=V.zero
    private(set) var tilt=V.zero
    var aim=V.zero
    var isActive:Bool { spin != .zero || tilt != aim }
    static func rotation(_ arc:V) -> simd_quatf {
        let a=simd_length(arc)
        return a>0.000001 ? simd_quatf(angle:a,axis:arc/a) : simd_quatf(real:1,imag:.zero)
    }
    var presentation:simd_quatf { Self.rotation(tilt)*pose }
    mutating func turn(_ arc:V) {
        guard arc != .zero else{return}
        pose=simd_normalize(Self.rotation(arc)*pose)
    }
    mutating func roll(x:Float,y:Float) {
        // Reduced mechanical travel for long drags across a full display.
        turn(V(-y,x,0)*0.017)
    }
    mutating func coast(_ speed:V) {
        let magnitude=simd_length(speed)
        spin=magnitude>0.035 ? speed*min(1,13/magnitude) : .zero
    }
    mutating func stop(){
        spin = .zero;aim = .zero;tilt = .zero
    }
    mutating func advance(_ elapsed:Float) {
        let dt=max(0,elapsed)
        if spin != .zero {
            let drag:Float=5.8
            let remaining=exp(-drag*dt)
            turn(spin*((1-remaining)/drag))
            spin *= remaining
            if simd_length_squared(spin)<0.0012 {spin = .zero}
        }
        if tilt != aim {
            tilt += (aim-tilt)*(1-exp(-23*dt))
            if simd_length_squared(tilt-aim)<0.000002 {tilt=aim}
        }
    }
}
