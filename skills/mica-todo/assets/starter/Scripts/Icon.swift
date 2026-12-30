// swiftc Scripts/Icon.swift -o .build/icon && .build/icon .build/Mica.iconset
import Foundation
import CoreGraphics
import ImageIO

private let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
private func color(_ hex: Int, _ a: CGFloat = 1) -> CGColor {
    let channels = [16, 8, 0].map { CGFloat((hex >> $0) & 255) / 255 }
    return CGColor(colorSpace: rgb, components: channels + [a])!
}

private func canvas(_ width: Int) -> CGContext {
    CGContext(data: nil, width: width, height: width, bitsPerComponent: 8, bytesPerRow: 0, space: rgb,
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
}

private func gradient(_ colors: [CGColor]) -> CGGradient {
    CGGradient(colorsSpace: rgb, colors: colors as CFArray, locations: nil)!
}

private func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

// Continuous-curvature plate, laid out in a 1024pt square with a 100pt clear margin.
private func plate(_ inset: CGFloat) -> CGPath {
    let path = CGMutablePath()
    let half = 412 - inset, r = 185 - inset
    for i in 0..<4 {
        let t = CGAffineTransform(translationX: 512, y: 512).rotated(by: CGFloat(i) * .pi / 2)
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { point(half - x * r, -half + y * r).applying(t) }
        if i == 0 { path.move(to: p(1.53, 0)) } else { path.addLine(to: p(1.53, 0)) }
        path.addCurve(to: p(0.524, 0.075), control1: p(0.974, 0), control2: p(0.696, 0))
        path.addCurve(to: p(0.075, 0.524), control1: p(0.318, 0.163), control2: p(0.163, 0.318))
        path.addCurve(to: p(0, 1.53), control1: p(0, 0.696), control2: p(0, 0.974))
    }
    path.closeSubpath()
    return path
}

// A pressed downstroke and a long, tapering upstroke, drawn as one silhouette.
private func signature() -> CGPath {
    let p = CGMutablePath()
    p.move(to: point(201, 510))
    p.addCurve(to: point(271, 439), control1: point(212, 484), control2: point(243, 439))
    p.addCurve(to: point(410, 607), control1: point(325, 439), control2: point(377, 524))
    p.addCurve(to: point(421, 607), control1: point(413, 615), control2: point(417, 614))
    p.addCurve(to: point(814, 243), control1: point(522, 452), control2: point(666, 313))
    p.addCurve(to: point(824, 255), control1: point(826, 237), control2: point(834, 247))
    p.addCurve(to: point(456, 737), control1: point(660, 388), control2: point(543, 572))
    p.addCurve(to: point(344, 739), control1: point(427, 793), control2: point(361, 794))
    p.addCurve(to: point(210, 526), control1: point(307, 615), control2: point(257, 535))
    p.addCurve(to: point(201, 510), control1: point(200, 524), control2: point(197, 520))
    p.closeSubpath()
    return p
}

private func render() -> CGImage {
    let g = canvas(2048)
    g.translateBy(x: 0, y: 2048)
    g.scaleBy(x: 2, y: -2)
    func clipped(_ shape: CGPath, _ draw: () -> Void) {
        g.saveGState()
        g.addPath(shape)
        g.clip()
        draw()
        g.restoreGState()
    }
    func wash(_ a: CGPoint, _ b: CGPoint, _ colors: CGColor...) {
        g.drawLinearGradient(gradient(colors), start: a, end: b, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    }
    func glow(_ center: CGPoint, _ radius: CGFloat, _ hex: Int, _ intensity: CGFloat) {
        g.drawRadialGradient(gradient([color(hex, intensity), color(hex, 0)]), startCenter: center, startRadius: 0,
                             endCenter: center, endRadius: radius, options: [])
    }
    func stroke(_ shape: CGPath, _ width: CGFloat, _ tint: CGColor) {
        g.addPath(shape)
        g.setStrokeColor(tint)
        g.setLineWidth(width)
        g.strokePath()
    }

    for (offset, blur, alpha) in [(18, 36, 0.22), (4, 8, 0.12)] {
        g.saveGState()
        g.setShadow(offset: CGSize(width: 0, height: -offset * 2), blur: CGFloat(blur * 2), color: color(0x16294b, alpha))
        g.setFillColor(color(0xe0e9f8))
        g.addPath(plate(0))
        g.fillPath()
        g.restoreGState()
    }
    clipped(plate(0)) {
        wash(point(375, 100), point(620, 925), color(0xffffff), color(0xc7d9ec), color(0xf4faff), color(0xaebfd9))
    }
    clipped(plate(4)) {
        wash(point(264, 120), point(830, 931), color(0xffffff), color(0xe3edfa), color(0xffffff), color(0xb8cce6))
    }
    clipped(plate(12)) {
        wash(point(296, 107), point(662, 902), color(0xf0f6ff), color(0xfcfdff), color(0xe5edfa))
        glow(point(247, 203), 426, 0xffffff, 1)
        glow(point(759, 756), 328, 0xffffff, 0.87)
        glow(point(512, 566), 381, 0x3d83ff, 0.24)
    }
    stroke(plate(10), 5, color(0xffffff, 0.68))
    stroke(plate(1), 2, color(0xdce9fc, 0.64))

    let mark = signature()
    for (offset, blur, alpha) in [(15, 23, 0.24), (4, 6, 0.26)] {
        g.saveGState()
        g.setShadow(offset: CGSize(width: 0, height: -offset * 2), blur: CGFloat(blur * 2), color: color(0x154dbf, alpha))
        g.setFillColor(color(0x1841c5))
        g.addPath(mark)
        g.fillPath()
        g.restoreGState()
    }
    clipped(mark) {
        wash(point(365, 770), point(732, 236), color(0x1532aa), color(0x1551e9), color(0x2080ff), color(0x58b8ff))
        glow(point(240, 440), 288, 0x77dbff, 0.88)
        glow(point(412, 608), 152, 0x1014ad, 0.63)
        glow(point(498, 677), 198, 0x0a85ff, 0.61)
        glow(point(333, 570), 196, 0x3f8cff, 0.58)
        let sheen = CGMutablePath()
        sheen.move(to: point(172, 519))
        sheen.addCurve(to: point(400, 670), control1: point(284, 371), control2: point(340, 607))
        sheen.addCurve(to: point(826, 244), control1: point(513, 518), control2: point(628, 378))
        sheen.addLine(to: point(839, 152))
        sheen.addLine(to: point(172, 152))
        sheen.closeSubpath()
        clipped(sheen) {
            wash(point(312, 445), point(479, 626), color(0xffffff, 0.06), color(0xb2edff, 0.39),
                 color(0xc4ebff, 0.04), color(0x9fe5ff, 0.26))
        }
        stroke(mark, 10, color(0x8fd6ff, 0.19))
        stroke(mark, 4, color(0xd4faff, 0.54))
        stroke(mark, 1.5, color(0xffffff, 0.84))
    }
    return g.makeImage()!
}

guard CommandLine.arguments.count == 2 else {
    fatalError("Pass a destination folder ending in .iconset")
}
let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
let master = render()
let icns = folder.deletingPathExtension().appendingPathExtension("icns")
let archive = CGImageDestinationCreateWithURL(icns as CFURL, "com.apple.icns" as CFString, 10, nil)!
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let g = canvas(pixels)
        g.interpolationQuality = .high
        g.draw(master, in: CGRect(x: 0, y: 0, width: pixels, height: pixels))
        let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        let url = folder.appendingPathComponent(name)
        let destination = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        let image = g.makeImage()!
        let dpi = [kCGImagePropertyDPIWidth: 72 * scale, kCGImagePropertyDPIHeight: 72 * scale] as CFDictionary
        CGImageDestinationAddImage(destination, image, dpi)
        CGImageDestinationAddImage(archive, image, dpi)
        guard CGImageDestinationFinalize(destination) else { fatalError("Could not create \(name)") }
    }
}
guard CGImageDestinationFinalize(archive) else { fatalError("Could not write ICNS") }
