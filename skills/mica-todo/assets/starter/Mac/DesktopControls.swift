import AppKit
import simd

/// AppKit reports mouse positions in a changing window coordinate system.
/// Convert every event to screen space before computing either drag delta.
private extension NSEvent {
    var desktopPoint: NSPoint { window?.convertPoint(toScreen: locationInWindow) ?? NSEvent.mouseLocation }
}

final class ResizeGrip: NSView {
    var onResize: ((NSRect, Bool) -> Void)?
    var onReset: (() -> Void)?
    private var start: (point:NSPoint, frame:NSRect)?
    private var moved = false

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func resetCursorRects() {
        addCursorRect(bounds, cursor: .frameResize(position:.bottomRight, directions:.all))
    }
    override func mouseDown(with event: NSEvent) {
        guard let window else { return }
        if event.clickCount == 2 { start=nil; onReset?(); return }
        start=(event.desktopPoint, window.frame)
        moved=false
    }
    private func resize(_ event:NSEvent, finished:Bool) {
        guard let start else { return }
        let p=event.desktopPoint
        let dx=(p.x-start.point.x).rounded(), dy=(p.y-start.point.y).rounded()
        if !moved && max(abs(dx),abs(dy))<2 { return }
        moved=true
        let old=start.frame
        let width=max(280,old.width+dx), height=max(140,old.height-dy)
        onResize?(NSRect(x:old.minX,y:old.maxY-height,width:width,height:height),finished)
    }
    override func mouseDragged(with event:NSEvent) { resize(event,finished:false) }
    override func mouseUp(with event:NSEvent) { resize(event,finished:true);start=nil }
    override func accessibilityPerformPress() -> Bool { onReset?();return true }
}

/// First mouse still expands the checklist. Scrolling and secondary dragging
/// rotate in place, leaving the window's docking geometry completely alone.
final class OrbButton: NSView {
    var onPress: (() -> Void)?
    var onGrab: (() -> Void)?
    var onDrag: ((NSPoint, Bool, CGPoint) -> Void)?
    private var velocity = ReleaseVelocity()
    private var squeeze = CGPoint.zero
    private var offset = CGPoint.zero
    private var start: (point:NSPoint, center:NSPoint)?
    private var secondary: (point:NSPoint,time:Double)?
    private var throwSpeed=SIMD3<Float>.zero
    private var moved=false
    private var tracking: NSTrackingArea?
    private var motion=TennisMotion()
    private let surface=CALayer()
    private var ticker:Timer?
    private var lastTick:TimeInterval=0
    private var pressure:CGFloat=0
    private var motionOff:Bool { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
    private var pressing:Bool { secondary != nil || (start != nil && !moved) }

    override init(frame:NSRect) {
        super.init(frame:frame)
        wantsLayer=true
        surface.frame=bounds
        surface.contentsScale=2
        layer?.addSublayer(surface)
        setAccessibilityElement(true)
        setAccessibilityRole(.button)
        setAccessibilityLabel("网球 · 展开 Mica 待办")
        setAccessibilityHelp("点按展开，拖动后松手，网球会轻弹贴边。双指滑动、滚动滚轮或右键拖动可原地旋转")
        toolTip="点按展开 · 松手轻弹贴边 · 滚动或右拖旋转"
    }
    required init?(coder:NSCoder) { fatalError() }
    override func accessibilityPerformPress() -> Bool { onPress?();return true }
    override func acceptsFirstMouse(for event:NSEvent?) -> Bool { true }
    override func resetCursorRects(){ addCursorRect(bounds,cursor:.pointingHand) }
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area=NSTrackingArea(rect:.zero,options:[.activeAlways,.inVisibleRect,.mouseEnteredAndExited,.mouseMoved],owner:self,userInfo:nil)
        addTrackingArea(area);tracking=area
    }
    private func redraw(_ pose:simd_quatf) {
        let image=TennisBall.image(rotation:pose)
        CATransaction.begin();CATransaction.setDisableActions(true)
        surface.contents=image
        let scale = 1 - 0.06 * pressure
        surface.setAffineTransform(CGAffineTransform(a:scale-squeeze.x+0.4*squeeze.y, b:0, c:0,
                                                    d:scale-squeeze.y+0.4*squeeze.x, tx:offset.x, ty:offset.y))
        CATransaction.commit()
    }
    // Coalesce high-rate trackpad input. The timer exists only while moving.
    private func schedule() {
        guard ticker == nil else{return}
        lastTick=ProcessInfo.processInfo.systemUptime
        let timer=Timer(timeInterval:1/60,repeats:true){[weak self] timer in
            MainActor.assumeIsolated {
                guard let self else{timer.invalidate();return}
                self.tick()
            }
        }
        ticker=timer;RunLoop.main.add(timer,forMode:.common)
    }
    private func tick() {
        let now=ProcessInfo.processInfo.systemUptime
        let dt=now-lastTick
        lastTick=now
        if motionOff {motion.stop()}
        motion.advance(Float(dt))
        let target:CGFloat=pressing && !motionOff ? 1:0
        pressure += (target-pressure)*(1-exp(-32*dt))
        if abs(target-pressure)<0.009 {pressure=target}
        redraw(motion.presentation)
        if !motion.isActive && pressure==target { ticker?.invalidate();ticker=nil }
    }
    func prepare() {
        ticker?.invalidate();ticker=nil
        start=nil;secondary=nil;moved=false;throwSpeed = .zero
        motion.stop();pressure=0
        offset = .zero; squeeze = .zero
        redraw(motion.pose)
    }
    func transit(_ amount:CGFloat, direction:CGFloat) {
        if !motionOff {
            let angle=Float((1-amount)*direction)
            redraw(TennisMotion.rotation(SIMD3(0.32,1.28,0.18)*angle)*motion.pose)
        }
    }
    func roll(from:NSPoint,to:NSPoint) {
        guard !motionOff,from != to else{return}
        motion.roll(x:Float(to.x-from.x),y:Float(to.y-from.y))
        schedule()
    }
    // AppKit positions the panel on whole points. Preserve fractional travel in
    // the drawing layer, especially during the final few points of the rebound.
    func present(_ sample: OrbFlight.Sample, windowCenter: CGPoint, previous: CGPoint) {
        if !motionOff {
            motion.roll(x:Float(sample.center.x-previous.x),y:Float(sample.center.y-previous.y))
        }
        squeeze = CGPoint(x:sample.squeezeX,y:sample.squeezeY)
        offset = CGPoint(x:sample.center.x-windowCenter.x,y:sample.center.y-windowCenter.y)
        redraw(motion.presentation)
    }
    override func mouseEntered(with event:NSEvent){ mouseMoved(with:event) }
    override func mouseMoved(with event:NSEvent){
        guard !motionOff,start == nil,secondary == nil,window?.ignoresMouseEvents == false else{return}
        let p=convert(event.locationInWindow,from:nil)
        motion.aim=SIMD3(Float(bounds.midY-p.y),Float(p.x-bounds.midX),0)*0.014
        schedule()
    }
    override func mouseExited(with event:NSEvent){
        if motion.aim != .zero {motion.aim = .zero;schedule()}
    }
    override func mouseDown(with event:NSEvent) {
        guard let rect=window?.frame,secondary==nil else{return}
        onGrab?()
        offset = .zero; squeeze = .zero
        velocity = ReleaseVelocity()
        velocity.add(event.desktopPoint, at:event.timestamp)
        start=(event.desktopPoint,NSPoint(x:rect.midX,y:rect.midY))
        moved=false;motion.aim = .zero;motion.coast(.zero);schedule()
    }
    private func drag(_ event:NSEvent, finished:Bool) {
        guard let start else{return}
        let p=event.desktopPoint, dx=p.x-start.point.x, dy=p.y-start.point.y
        velocity.add(p, at:event.timestamp)
        if !moved && hypot(dx,dy)<4 {return}
        moved=true
        onDrag?(NSPoint(x:start.center.x+dx,y:start.center.y+dy),finished,finished ? velocity.value : .zero)
    }
    override func mouseDragged(with event:NSEvent) { drag(event,finished:false) }
    override func mouseUp(with event:NSEvent) {
        guard start != nil else{return}
        drag(event,finished:true)
        start=nil
        if moved {schedule()} else {onPress?()}
    }
    override func scrollWheel(with event:NSEvent) {
        guard start==nil,secondary==nil else{return}
        let precise=event.hasPreciseScrollingDeltas
        if !event.momentumPhase.isEmpty && (motionOff || !precise) {return}
        let axis=SIMD3(-Float(event.scrollingDeltaY),Float(event.scrollingDeltaX),0)
        guard axis != .zero else{return}
        if precise || motionOff {
            // macOS supplies momentum phases for a trackpad. Do not apply it twice.
            motion.coast(.zero);motion.turn(axis*(precise ? 0.023:0.46))
        } else {
            motion.coast(motion.spin*0.6+axis*3.5)
        }
        schedule()
    }
    override func rotate(with event:NSEvent) {
        guard start==nil,secondary==nil else{return}
        motion.coast(.zero)
        motion.turn(SIMD3(0,0,Float(event.rotation)*(.pi/180)))
        schedule()
    }
    override func rightMouseDown(with event:NSEvent) {
        guard start==nil else{return}
        motion.coast(.zero);motion.aim = .zero;throwSpeed = .zero
        secondary=(event.desktopPoint,event.timestamp);schedule()
    }
    override func rightMouseDragged(with event:NSEvent) {
        guard let previous=secondary else{return}
        let p=event.desktopPoint
        let arc=SIMD3(Float(previous.point.y-p.y),Float(p.x-previous.point.x),0)*0.036
        let dt=max(0.006,Float(event.timestamp-previous.time))
        motion.turn(arc)
        throwSpeed=throwSpeed*0.45+(arc/dt)*0.55
        secondary=(p,event.timestamp)
        schedule()
    }
    override func rightMouseUp(with event:NSEvent) {
        guard let last=secondary else{return}
        if !motionOff && event.timestamp-last.time<0.09 {motion.coast(throwSpeed)}
        secondary=nil;schedule()
    }
    override func cancelOperation(_ sender:Any?) {prepare()}
}

/// The desktop outside these 44 points stays clickable. The list remains a
/// separate, ordered-out window so folding never resizes the web editor.
final class OrbPanel: NSPanel {
    static let diameter:CGFloat=44
    let button=OrbButton(frame:NSRect(x:0,y:0,width:diameter,height:diameter))
    init() {
        super.init(contentRect:button.bounds,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        title="Mica · 悬浮球"
        isReleasedWhenClosed=false
        isOpaque=false;backgroundColor = .clear
        hidesOnDeactivate=false;hasShadow=true
        level = .floating
        collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        isMovableByWindowBackground=false
        acceptsMouseMovedEvents=true
        contentView=button
    }
    override var canBecomeKey: Bool {false}
    override var canBecomeMain: Bool {false}
}

@MainActor
final class FoldController {
    private let card: NSWindow
    private let orb=OrbPanel()
    private let diameter=OrbPanel.diameter
    private var animation: Timer?
    private(set) var folded=false
    private var motionOff: Bool { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
    private let positionKey = "orbCenter"

    init(card:NSWindow, expand:@escaping () -> Void) {
        self.card=card
        orb.button.onPress=expand
        orb.button.onGrab={ [weak self] in
            self?.animation?.invalidate()
            self?.animation=nil
        }
        orb.button.onDrag={ [weak self] point, finished, velocity in
            self?.drag(point,finished:finished,velocity:velocity)
        }
    }
    static func workArea(at point:NSPoint) -> NSRect {
        OrbGeometry.area(for:point,in:NSScreen.screens.map{$0.visibleFrame.insetBy(dx:8,dy:8)})
    }
    private var center:NSPoint { NSPoint(x:orb.frame.midX,y:orb.frame.midY) }
    private func dock(_ point:NSPoint) -> NSPoint {
        let r=OrbGeometry.dock(center:point,diameter:diameter,area:Self.workArea(at:point))
        return NSPoint(x:r.midX,y:r.midY)
    }
    private func place(_ point:NSPoint) {
        orb.setFrameOrigin(NSPoint(x:(point.x-diameter/2).rounded(),y:(point.y-diameter/2).rounded()))
    }
    private func tween(_ duration:Double, paint:@escaping (CGFloat) -> Void, done:@escaping () -> Void) {
        animation?.invalidate();animation=nil
        guard !motionOff, duration > 0 else{paint(1);done();return}
        let start=ProcessInfo.processInfo.systemUptime
        paint(0)
        let timer=Timer(timeInterval:1/Double(max(60,orb.screen?.maximumFramesPerSecond ?? 60)),repeats:true){[weak self] timer in
            MainActor.assumeIsolated {
                guard let self else {timer.invalidate();return}
                let fraction=self.motionOff ? 1 : min(1,(ProcessInfo.processInfo.systemUptime-start)/duration)
                paint(fraction)
                if fraction>=1 {timer.invalidate();self.animation=nil;done()}
            }
        }
        animation=timer;RunLoop.main.add(timer,forMode:.common)
    }
    private func drag(_ point:NSPoint,finished:Bool,velocity:CGPoint) {
        guard folded else{return}
        animation?.invalidate();animation=nil
        let area=Self.workArea(at:point)
        let legal=OrbGeometry.card(topLeft:NSPoint(x:point.x-diameter/2,y:point.y+diameter/2),
                                   size:orb.frame.size,area:area)
        let before=center
        orb.setFrameOrigin(legal.origin)
        orb.button.roll(from:before,to:center)
        guard finished else{return}
        let flight=OrbFlight(origin:center,velocity:motionOff ? .zero : velocity,area:area,diameter:diameter)
        UserDefaults.standard.set(NSStringFromPoint(flight.goal),forKey:positionKey)
        var previous=center
        tween(flight.duration,paint:{ [weak self] t in
            guard let self else{return}
            let sample=flight.sample(at:t * flight.duration)
            self.place(sample.center)
            self.orb.button.present(sample,windowCenter:self.center,previous:previous)
            previous=sample.center
        },done:{})
    }
    func workAreaChanged() {
        if folded { finish();orb.button.prepare();place(dock(center)) }
    }
    private func finish() {
        animation?.invalidate();animation=nil
        if folded {card.orderOut(nil)} else {orb.orderOut(nil)}
        card.contentView?.layer?.sublayerTransform=CATransform3DIdentity
        card.alphaValue=1;card.hasShadow=true;card.ignoresMouseEvents=false
        orb.alphaValue=1;orb.ignoresMouseEvents=false
    }
    func setFolded(_ value:Bool) {
        guard folded != value else{return}
        if animation != nil {finish()}
        folded=value
        let frame=card.frame
        let button=NSPoint(x:frame.maxX-62,y:frame.maxY-32)
        let saved=UserDefaults.standard.string(forKey:positionKey).map{NSPointFromString($0)}
        let rest = value ? dock(saved ?? NSPoint(x:frame.midX,y:button.y)) : center
        orb.button.prepare()
        if value {
            place(button)
            orb.alphaValue=0
            orb.orderFrontRegardless()
        } else {
            card.alphaValue=0
            card.orderFrontRegardless()
        }
        card.ignoresMouseEvents=true;orb.ignoresMouseEvents=true;card.hasShadow=false
        // Animate presentation only. The live WebKit frame, draft, selection
        // and scroll position never pass through a 44-point layout.
        tween(value ? 0.30 : 0.32,paint:{ [weak self] t in
            guard let self else{return}
            let f=t*t*(3-2*t), u=value ? f : 1-f
            let scale=1-0.86*u
            let x=button.x+(rest.x-button.x)*u, y=button.y+(rest.y-button.y)*u
            self.place(NSPoint(x:x,y:y))
            self.orb.button.transit(u,direction:rest.x>button.x ? -1:1)
            self.orb.alphaValue=min(1,max(0,(u-0.14)*1.65))
            self.card.alphaValue=max(0,1-u*1.16)
            var transform=CATransform3DMakeScale(scale,scale,1)
            transform.m41=(button.x-frame.minX)*(1-scale)
            transform.m42=(button.y-frame.minY)*(1-scale)
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            self.card.contentView?.layer?.sublayerTransform=transform
            CATransaction.commit()
        },done:{[weak self] in self?.finish()})
    }
}
