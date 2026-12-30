import Foundation
import simd
import CoreGraphics

/// An orthographic sphere. The camera and the large softbox stay still, while
/// the groove, flecks and pile live in the rotating local coordinate system.
enum TennisBall {
    typealias V = SIMD3<Float>
    static let initial = simd_quatf(angle:0.20,axis:V(0,0,1)) *
                         simd_quatf(angle:0.10,axis:V(1,0,0)) *
                         simd_quatf(angle:0.30,axis:V(0,1,0))
    static let light = simd_normalize(V(-0.51,0.69,0.57))
    static let space = CGColorSpace(name:CGColorSpace.sRGB)!
    private static let field:[Float] = {
        var state:UInt64 = 42891
        return (0..<(64*64*64)).map{_ in
            state = state &* 6364136223846793005 &+ 1442695040888963407
            return Float(state >> 40) / 8388608 - 1
        }
    }()
    // A periodic volume avoids a UV seam and pole pinching as the ball rolls.
    @inline(__always) private static func noise(_ p:V, _ values:UnsafePointer<Float>) -> Float {
        let f = p + 512
        let x=Int(f.x), y=Int(f.y), z=Int(f.z)
        let t=f-V(Float(x),Float(y),Float(z))
        let x0=x&63,x1=(x+1)&63,y0=(y&63)<<6,y1=((y+1)&63)<<6
        @inline(__always) func slice(_ offset:Int)->Float {
            let a=values[offset+y0+x0],b=values[offset+y1+x0]
            let c=a+(values[offset+y0+x1]-a)*t.x
            let d=b+(values[offset+y1+x1]-b)*t.x
            return c+(d-c)*t.y
        }
        let lo=slice((z&63)<<12)
        return lo+(slice(((z+1)&63)<<12)-lo)*t.z
    }
    @inline(__always) private static func sat(_ t:Float)->Float {min(1,max(0,t))}
    @inline(__always) private static func smooth(_ t:Float)->Float {let a=sat(t);return a*a*(3-2*a)}
    // Signed geodesic distance to first order, normalised in the tangent plane.
    // The closed seam is the intersection of z = -3.2xy with the unit sphere.
    @inline(__always) static func seam(_ p:V)->(distance:Float,normal:V) {
        let g=V(3.2*p.y,3.2*p.x,1)
        let t=g-simd_dot(g,p)*p
        let inv=1/sqrt(max(0.01,simd_length_squared(t)))
        return ((p.z+3.2*p.x*p.y)*inv,t*inv)
    }
    @inline(__always) private static func sample(_ x:Float, _ y:Float, _ inverse:simd_float3x3,
                                                  _ key:V, _ values:UnsafePointer<Float>,
                                                  _ fine:Float) -> SIMD4<Float> {
        let r2=x*x+y*y
        if r2>1.046{return .zero}
        let z=sqrt(max(0,1-r2))
        let n=V(x,y,z)
        let p=inverse*n
        let cloud=noise(p*9,values)
        let nap=noise(p*39,values)
        let fleck=noise(p*92,values)
        var grain=cloud*0.041+nap*0.081+fleck*0.113
        if fine>0 {grain += noise(p*202,values)*0.17*fine}
        let channel=seam(p)
        let d=abs(channel.distance)+0.007*nap+0.006*fleck
        let thread=smooth((0.062-d)/0.019)
        let valley=smooth((0.098-d)/0.054)*smooth((d-0.020)/0.031)
        let slope=simd_dot(key,channel.normal)*(channel.distance<0 ? -1:1)
        let cosine=simd_dot(light,n)
        let energy=smooth((cosine+0.60)/1.60)
        // Indirect green underneath, chartreuse midtones and softer yellow tips.
        var felt=V(63,100,7)+V(134,132,0)*energy
        felt += V(30,20,49)*(energy*energy*energy)
        let rim=1-z
        let sheen=rim*rim*sat(cosine*0.48+0.58)
        felt += V(49,51,42)*sheen
        felt += V(23,26,5)*smooth((-y-0.73)*4.5)
        felt += V(155,139,76)*grain
        let linen=V(169,176,136)+V(93,83,106)*energy+V(repeating:grain*35)
        var rgb=felt+(linen-felt)*thread
        rgb *= 1-valley*(0.22+0.18*slope)
        let fuzz=nap*0.011+fleck*0.017+grain*0.014
        let opacity=smooth((1.006-r2+fuzz-0.014*thread)*29)
        return SIMD4<Float>(simd_clamp(rgb,V.zero,V(repeating:255))*opacity,255*opacity)
    }
    // Short individual nap, scattered over the sphere with a jittered
    // Fibonacci lattice. The same roots follow the ball at every orientation.
    private struct Fibre {let root:V, tip:V, tone:Float}
    private static func fibres(_ count:Int) -> [Fibre] {
        var state:UInt64 = 8124
        func random()->Float {
            state = state &* 6364136223846793005 &+ 1442695040888963407
            return Float(state >> 40) / 16777216
        }
        var result=[Fibre]()
        for i in 0..<count {
            let h=1-2*(Float(i)+random())/Float(count)
            let radius=sqrt(max(0,1-h*h)), angle=Float(Double(i)*2.399963229728653)
            var p=V(radius*cos(angle),radius*sin(angle),h)
            p=simd_normalize(p+(V(random(),random(),random())-0.5)*0.018)
            let d=abs(seam(p).distance)
            if d<0.057 {continue}
            let bent=V(random(),random(),random())-0.5
            let tangent=bent-simd_dot(p,bent)*p
            let length=Float(0.007)+random()*0.022
            let tip=p*(1+length*random())+tangent*(0.014+0.044*random())
            result.append(Fibre(root:p,tip:tip,tone:random()))
        }
        return result
    }
    private static let shortPile=fibres(12500)
    private static let detailedPile=fibres(116000)

    private static func comb(_ pixels:UnsafeMutableBufferPointer<UInt8>,_ n:Int,_ pose:simd_float3x3) {
        let size=Float(n)/2.065, half=Float(n-1)*0.5
        let amount:Float=n>220 ? 0.54:0.28
        for f in n>220 ? detailedPile : shortPile {
            let p=pose*f.root
            if p.z < -0.09 {continue}
            let v=pose*(f.tip-f.root)
            let x=p.x*size+half, y=half-p.y*size
            let dx=v.x*size,dy = -v.y*size
            let steps=max(1,Int(max(abs(dx),abs(dy))+0.85))
            let edge=sat(1-abs(p.z)*4)
            let tone=sat((simd_dot(light,p)+0.66)*0.64+0.68*(f.tone-0.5)+edge*0.13)
            let rgb=V(56,92,20)+V(199,163,96)*tone
            let opacity=amount*(0.73+0.26*edge)
            for i in 0..<steps {
                let u=(Float(i)+0.5)/Float(steps)
                let a=x+dx*u,b=y+dy*u
                let ix=Int(a),iy=Int(b)
                if ix<0 || iy<0 || ix>=n-1 || iy>=n-1 {continue}
                let tx=a-Float(ix),ty=b-Float(iy)
                let alpha=opacity*(1-u*0.6)
                @inline(__always) func dab(_ idx:Int,_ w:Float) {
                    let c=sat(w*alpha),base=idx*4
                    for j in 0..<3 {
                        let old=Float(pixels[base+j])
                        pixels[base+j]=UInt8(old+(rgb[j]-old)*c+0.5)
                    }
                    let old=Float(pixels[base+3])
                    pixels[base+3]=UInt8(old+(255-old)*c+0.5)
                }
                let base=iy*n+ix
                dab(base,(1-tx)*(1-ty));dab(base+1,tx*(1-ty))
                dab(base+n,(1-tx)*ty);dab(base+n+1,tx*ty)
            }
        }
    }

    static func image(rotation:simd_quatf=initial, pixels:Int=88) -> CGImage {
        let inverse=simd_float3x3(rotation.inverse)
        let lightLocal=inverse*light
        let n=max(8,pixels)
        let fine=sat(Float(n-88)/170)
        let step=2.065/Float(n)
        var bytes=Data(count:n*n*4)
        field.withUnsafeBufferPointer { field in
            let values=field.baseAddress!
            bytes.withUnsafeMutableBytes { buffer in
                let rgba=buffer.bindMemory(to:UInt8.self)
                for row in 0..<n {
                    let y=(Float(n)*0.5-Float(row)-0.5)*step
                    for col in 0..<n {
                        let x=(Float(col)+0.5-Float(n)*0.5)*step
                        let e=step*0.25
                        let a=sample(x-e,y-e,inverse,lightLocal,values,fine)
                        let b=sample(x+e,y-e,inverse,lightLocal,values,fine)
                        let c=sample(x-e,y+e,inverse,lightLocal,values,fine)
                        let d=sample(x+e,y+e,inverse,lightLocal,values,fine)
                        let v=(a+b+c+d)*0.25+0.5
                        let i=4*(row*n+col)
                        rgba[i]=UInt8(v.x);rgba[i+1]=UInt8(v.y);rgba[i+2]=UInt8(v.z);rgba[i+3]=UInt8(v.w)
                    }
                }
                comb(rgba,n,simd_float3x3(rotation))
            }
        }
        return CGImage(width:n,height:n,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:n*4,space:space,
                       bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.premultipliedLast.rawValue),
                       provider:CGDataProvider(data:bytes as CFData)!,decode:nil,shouldInterpolate:true,intent:.defaultIntent)!
    }
}
