// AppKit session, no visible window, no desktop event tap or task store.
import AppKit

@main struct OrbGestureTests {
    @MainActor static func main() {
        _ = NSApplication.shared
        let panel = OrbPanel()
        panel.setFrameOrigin(CGPoint(x:200,y:200))
        let button = panel.button
        var grabbed=0, opened=0
        var releases=[CGPoint]()
        button.onPress={ opened+=1 }
        button.onGrab={ grabbed+=1 }
        button.onDrag={ center, done, velocity in
            panel.setFrameOrigin(CGPoint(x:center.x-22,y:center.y-22))
            if done { releases.append(velocity) }
        }
        func mouse(_ type:NSEvent.EventType, _ x:CGFloat, _ y:CGFloat, _ time:Double) {
            let local=panel.convertPoint(fromScreen:CGPoint(x:x,y:y))
            let event=NSEvent.mouseEvent(with:type,location:local,modifierFlags:[],timestamp:time,
                windowNumber:panel.windowNumber,context:nil,eventNumber:1,clickCount:1,pressure:1)!
            switch type {
            case .leftMouseDown:button.mouseDown(with:event)
            case .leftMouseDragged:button.mouseDragged(with:event)
            case .leftMouseUp:button.mouseUp(with:event)
            default:fatalError()
            }
        }
        mouse(.leftMouseDown,222,222,0.01)
        mouse(.leftMouseDragged,234,228,0.03)
        mouse(.leftMouseDragged,246,234,0.05)
        mouse(.leftMouseUp,246,234,0.055)
        precondition(releases.count==1 && releases[0].x > 400 && releases[0].y > 200)
        precondition(panel.frame.midX==246 && panel.frame.midY==234)
        // Press immediately following release. The old flight must be cancelled
        // before reaching the four-point movement threshold for a new drag.
        mouse(.leftMouseDown,246,234,0.07)
        precondition(grabbed==2 && opened==0 && releases.count==1)
        mouse(.leftMouseDragged,230,234,0.10)
        mouse(.leftMouseUp,230,234,0.32)
        precondition(releases.count==2 && releases.last == .zero && opened==0)
        mouse(.leftMouseDown,230,234,0.41)
        mouse(.leftMouseUp,232,234,0.45)
        precondition(opened==1 && releases.count==2 && !panel.isVisible)
        button.prepare()
        print("AppKit drag, immediate re-grab, pause and click passed")
    }
}
