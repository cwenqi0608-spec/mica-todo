import AppKit
import WebKit

final class Card: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

final class Handle: NSView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
}

final class Surface: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class MicaDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    let fm = FileManager.default
    let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("MicaStarter", isDirectory:true)
    lazy var store = root.appendingPathComponent("Tasks.json")
    lazy var backup = root.appendingPathComponent("Previous.json")
    lazy var inbox = Inbox(root:root)
    let resources = Bundle.main.resourceURL!.appendingPathComponent("Web",isDirectory:true)
    let card = Card(contentRect: NSRect(x:0,y:0,width:354,height:370),styleMask:[.borderless],backing:.buffered,defer:false)
    let status = NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
    let blur = NSVisualEffectView()
    let glass = NSGlassEffectView()
    let handle = Handle()
    let grip = ResizeGrip()
    lazy var folding = FoldController(card:card) { [weak self] in self?.show() }
    private var manualSize:NSSize?
    private var sizingByHand=false
    private var minimumHeight:CGFloat=0
    private var panelOpen=false
    var web: Surface!
    var ready=false, inFlight=false, resizing=false, readOnly=false
    var inboxTimer: Timer?
    var lastError: String?
    var lastHeight: CGFloat = 373
    var anchoredTop: CGFloat = 0
    private var anchoredLeft:CGFloat = 0
    private var heightTimer: Timer?
    private var destination = NSRect.zero
    private var heightOrigin = NSRect.zero
    private var heightStart: TimeInterval = 0
    private var heightDuration: TimeInterval = 0
    private var applyingFrame = false
    var appMenu = NSMenu()

    func applicationDidFinishLaunching(_ notification:Notification) {
        if let id=Bundle.main.bundleIdentifier, let other=NSRunningApplication.runningApplications(withBundleIdentifier:id).first(where:{$0.processIdentifier != ProcessInfo.processInfo.processIdentifier}) {
            other.activate(options:[]); NSApp.terminate(nil); return
        }
        buildMenus()
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self,name:"desktop")
        web=Surface(frame:card.contentView!.bounds,configuration:config)
        web.navigationDelegate=self
        web.setValue(false,forKey:"drawsBackground")
        web.allowsMagnification=false
        web.allowsBackForwardNavigationGestures=false
        card.title="Mica"
        card.isReleasedWhenClosed=false
        card.isOpaque=false
        card.backgroundColor = .clear
        card.hasShadow=true
        card.appearance=NSAppearance(named:.aqua)
        card.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        card.isMovableByWindowBackground=false
        card.acceptsMouseMovedEvents=true
        card.level = .floating
        let host=card.contentView!
        host.wantsLayer=true
        host.layer?.cornerRadius=28
        host.layer?.masksToBounds=true
        blur.state = .active
        blur.blendingMode = .behindWindow
        blur.material = .underWindowBackground
        glass.style = .clear
        glass.cornerRadius=28
        for subview in [blur,glass,web!] {
            subview.frame=host.bounds
            subview.autoresizingMask=[.width,.height]
            host.addSubview(subview)
        }
        handle.frame=NSRect(x:0,y:host.bounds.height-16,width:host.bounds.width-12,height:16)
        handle.autoresizingMask=[.width,.minYMargin]
        host.addSubview(handle)
        grip.frame=NSRect(x:host.bounds.width-25,y:0,width:25,height:25)
        grip.autoresizingMask=[.minXMargin,.maxYMargin]
        grip.toolTip="拖动调整大小 · 双击恢复自动大小"
        grip.setAccessibilityElement(true);grip.setAccessibilityRole(.button)
        grip.setAccessibilityLabel("恢复自动大小")
        grip.onReset={ [weak self] in self?.autoSize() }
        grip.onResize={ [weak self] rect,finished in self?.manualResize(rect,finished:finished) }
        host.addSubview(grip)
        if let raw=UserDefaults.standard.string(forKey:"listSize") {
            let size=NSSizeFromString(raw)
            if size.width>=280,size.height>=140,size.width.isFinite,size.height.isFinite { manualSize=size }
        }
        let visible = (NSScreen.main ?? NSScreen.screens[0]).visibleFrame
        let saved=UserDefaults.standard.string(forKey:"anchor").map{NSPointFromString($0)}
        let origin=saved ?? NSPoint(x:visible.maxX-(manualSize?.width ?? 354)-30,y:visible.maxY-34)
        anchoredTop=origin.y;anchoredLeft=origin.x
        card.setFrameTopLeftPoint(origin)
        fit(lastHeight, force:true)
        card.delegate=self
        web.loadFileURL(resources.appendingPathComponent("index.html"), allowingReadAccessTo:resources)
        NotificationCenter.default.addObserver(self,selector:#selector(workAreaChanged),name:NSApplication.didChangeScreenParametersNotification,object:nil)
        inboxTimer=Timer.scheduledTimer(withTimeInterval:5,repeats:true){ [weak self] _ in self?.checkInbox() }
        inboxTimer?.tolerance=1
    }
    @objc func workAreaChanged(){fit(lastHeight,force:true);folding.workAreaChanged()}
    func windowDidMove(_ notification:Notification) {
        guard ready,!resizing,!applyingFrame,!sizingByHand,card.frame != destination else{return}
        anchor(at:card.frame)
    }
    private func anchor(at rect:NSRect) {
        anchoredLeft=rect.minX;anchoredTop=rect.maxY
        UserDefaults.standard.set(NSStringFromPoint(NSPoint(x:anchoredLeft,y:anchoredTop)),forKey:"anchor")
    }
    private func manualResize(_ frame:NSRect,finished:Bool) {
        guard !folding.folded,!panelOpen else{return}
        heightTimer?.invalidate();heightTimer=nil;resizing=false;sizingByHand=true
        let area=FoldController.workArea(at:NSPoint(x:frame.minX+60,y:frame.maxY-40))
        let size=NSSize(width:min(frame.width,max(280,area.maxX-frame.minX)),
                        height:min(frame.height,max(140,frame.maxY-area.minY)))
        manualSize=size
        let desired=NSSize(width:size.width,height:max(size.height,minimumHeight))
        destination=OrbGeometry.card(topLeft:NSPoint(x:frame.minX,y:frame.maxY),size:desired,area:area)
        applyFrame(destination)
        if finished {
            sizingByHand=false
            anchor(at:destination)
            UserDefaults.standard.set(NSStringFromSize(size),forKey:"listSize")
            card.invalidateShadow()
        }
    }
    @objc func autoSize() {
        if folding.folded {show()}
        sizingByHand=false;manualSize=nil
        UserDefaults.standard.removeObject(forKey:"listSize")
        fit(lastHeight,force:true)
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {hide();return false}
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {show();return false}
    func applicationWillTerminate(_ notification:Notification){inboxTimer?.invalidate();heightTimer?.invalidate()}
    func windowWillMove(_ notification: Notification) {
        if !applyingFrame && heightTimer != nil { completeResize() }
    }
    private func applyFrame(_ rect:NSRect){
        guard rect != card.frame else{return}
        applyingFrame=true
        card.setFrame(rect,display:false)
        applyingFrame=false
    }
    private func completeResize(){
        heightTimer?.invalidate()
        heightTimer=nil
        applyFrame(destination)
        resizing=false
        card.invalidateShadow()
    }
    // Keep the top edge anchored and interrupt at the actual frame on a rapid reversal.
    private func resizeStep(){
        let elapsed=ProcessInfo.processInfo.systemUptime-heightStart
        guard elapsed < heightDuration,card.isVisible else{completeResize();return}
        let t=elapsed/heightDuration
        let f=1.0-pow(1.0-t,3.75)
        let h=(heightOrigin.height+(destination.height-heightOrigin.height)*f).rounded()
        let top=(heightOrigin.maxY+(destination.maxY-heightOrigin.maxY)*f).rounded()
        applyFrame(NSRect(x:destination.minX,y:top-h,width:destination.width,height:h))
    }
    func fit(_ height:CGFloat,force:Bool=false) {
        lastHeight=height
        let prior=card.frame
        guard !sizingByHand else{return}
        let point=NSPoint(x:anchoredLeft+60,y:anchoredTop-45)
        let area=FoldController.workArea(at:point)
        let width=max(manualSize?.width ?? 354,panelOpen ? 326:0)
        let h=manualSize?.height ?? min(max(105,height),660)
        let size=NSSize(width:width,height:max(h,minimumHeight))
        let rect=OrbGeometry.card(topLeft:NSPoint(x:anchoredLeft,y:anchoredTop),size:size,area:area)
        if !force && (heightTimer == nil ? rect == prior : rect == destination) {return}
        heightTimer?.invalidate()
        destination=rect
        let delta=abs(prior.height-rect.height)
        if force || !ready || !card.isVisible || folding.folded || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion || delta<12 {
            completeResize()
            return
        }
        resizing=true
        heightOrigin=prior
        heightStart=ProcessInfo.processInfo.systemUptime
        heightDuration=min(0.30,0.17+delta/2100)
        let timer=Timer(timeInterval:1.0/60.0,repeats:true){[weak self] _ in self?.resizeStep()}
        RunLoop.main.add(timer,forMode:.common)
        heightTimer=timer
    }
    func menuItem(_ title:String,_ action:Selector,_ key:String="")->NSMenuItem {
        let item=NSMenuItem(title:title,action:action,keyEquivalent:key)
        item.target=self;return item
    }
    func buildMenus() {
        if let button=status.button {
            let logo=NSImage(systemSymbolName:"pencil.line",accessibilityDescription:"Mica")
            button.image=logo ?? NSImage(systemSymbolName:"pencil",accessibilityDescription:"Mica")
            button.toolTip="Mica · 显示或隐藏待办"
            button.target=self;button.action = #selector(statusClick)
            button.sendAction(on:[.leftMouseUp,.rightMouseUp])
        }
        appMenu.addItem(menuItem("显示或隐藏待办",#selector(toggle),"w"))
        appMenu.addItem(menuItem("收为悬浮球",#selector(collapse),"m"))
        appMenu.addItem(menuItem("恢复自动大小",#selector(autoSize),"0"))
        appMenu.addItem(menuItem("新建待办",#selector(add),"n"))
        appMenu.addItem(menuItem("外观与偏好…",#selector(preferences),","))
        appMenu.addItem(.separator())
        appMenu.addItem(menuItem("退出 Mica",#selector(quit),"q"))
        let menu=NSMenu()
        let item=menu.addItem(withTitle:"Mica",action:nil,keyEquivalent:"");item.submenu=appMenu
        let edit=NSMenu(title:"编辑")
        for (title,key,action) in [("撤销","z","undo:"),("重做","Z","redo:"),("剪切","x","cut:"),("复制","c","copy:"),("粘贴","v","paste:"),("全选","a","selectAll:")] {
            edit.addItem(withTitle:title,action:Selector(action),keyEquivalent:key)
        }
        menu.addItem(withTitle:"编辑",action:nil,keyEquivalent:"").submenu=edit
        NSApp.mainMenu=menu
    }
    @objc func statusClick(){
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control)==true {
            status.menu=appMenu.copy() as? NSMenu;status.button?.performClick(nil);status.menu=nil
        } else {toggle()}
    }
    @objc func toggle(){if card.isVisible && !folding.folded {hide()} else {show()}}
    @objc func collapse(){
        guard ready,!sizingByHand else{return}
        if folding.folded || !card.isVisible {show();return}
        send("window.command('collapse')")
    }
    @objc func add(){show();send("window.command('new')")}
    @objc func preferences(){show();send("window.command('settings')")}
    @objc func quit(){
        if !ready {NSApp.terminate(nil);return}
        if !card.isVisible || folding.folded {show()}
        send("window.command('requestQuit')")
    }
    func show(){
        let wasFolded=folding.folded
        fit(lastHeight)
        if wasFolded {folding.setFolded(false)}
        NSApp.activate(ignoringOtherApps:true)
        card.makeKeyAndOrderFront(nil)
        card.makeFirstResponder(web)
        if wasFolded {send("window.command('expand')")}
        checkInbox()
    }
    func hide(){send("window.command('hide')");card.orderOut(nil)}
    func send(_ js:String,_ arguments:[String:Any]=[:],completion:((Bool)->Void)?=nil) {
        web.callAsyncJavaScript(js,arguments:arguments,in:nil,in:.page){result in
            switch result {
            case .success:completion?(true)
            case .failure(let e):NSLog("Mica: %@",e.localizedDescription);completion?(false)
            }
        }
    }
    func failure(_ message:String) {
        if lastError != message {send("window.report(message,true)",["message":message]);lastError=message}
    }
    func boot() {
        var data:TaskState.Object?
        let payload: String
        var warning:String?
        do {
            try inbox.prepare()
            if fm.fileExists(atPath:store.path) {
                do {data=try TaskState.read(store)}
                catch let error as CocoaError where error.code == .fileReadCorruptFile || error.code == .propertyListReadCorrupt {
                    let old=try TaskState.read(backup)
                    let untouched=root.appendingPathComponent("Unreadable-"+UUID().uuidString+".json")
                    try fm.moveItem(at:store,to:untouched)
                    try fm.copyItem(at:backup,to:store)
                    data=old;warning="已从上一次保存恢复，原文件已保留"
                }
            }
            payload=try TaskState.bootPayload(data)
        } catch {
            readOnly=true
            ready=false
            send("window.storageFailure()")
            card.orderFrontRegardless()
            return
        }
        readOnly=false
        send(TaskState.bootScript,["stateJSON":payload]){[weak self] ok in
            guard let self=self else{return}
            if !ok {
                self.card.orderFrontRegardless()
                self.failure("未能载入清单，原文件已保留")
                return
            }
            self.ready=true
            if let warning=warning {self.failure(warning)}
            if !self.folding.folded {self.card.orderFrontRegardless()}
            self.checkInbox()
        }
    }
    func persist(_ data:[String:Any],tokens:[String]) {
        defer {if !tokens.isEmpty{inFlight=false}}
        guard !readOnly else{lastError=nil;failure("数据只读，本次更改未保存");return}
        do {
            let bytes=try TaskState.encode(data)
            if let prior=try? Data(contentsOf:store), prior != bytes {
                try prior.write(to:backup,options:.atomic)
            }
            try bytes.write(to:store,options:.atomic)
            if !tokens.isEmpty {try inbox.acknowledge(tokens)}
            lastError=nil
        } catch let error as CocoaError where error.code == .fileReadCorruptFile {
            failure("清单格式异常，未覆盖已保存的内容")
        } catch {failure("保存未完成，请检查本机存储空间")}
    }
    func checkInbox() {
        guard ready,!inFlight,!readOnly else{return}
        do {
            let batch=try inbox.scan()
            guard !batch.isEmpty else{return}
            inFlight=true
            send("window.importBatch(batch)",["batch":batch]){[weak self] ok in if !ok {self?.inFlight=false}}
        } catch {failure("本机收件箱暂时不可用")}
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,let args=message.body as? [String:Any],let action=args["type"] as? String else{return}
        switch action {
        case "ready":boot()
        case "retry":if readOnly && !ready {web.reload()}
        case "save":
            if let data=args["data"] as? [String:Any] {persist(data,tokens:args["tokens"] as? [String] ?? [])}
        case "fit":
            if let h=args["height"] as? Double {
                minimumHeight=args["minimum"] as? Double ?? 0
                panelOpen=args["panel"] as? Bool ?? false
                fit(h)
            }
        case "collapse":
            guard card.isVisible,!panelOpen,!sizingByHand else{return}
            if heightTimer != nil {completeResize()}
            folding.setFolded(true)
        case "autoSize": autoSize()
        case "appearance":
            card.level=(args["pin"] as? Bool ?? true) ? .floating:.normal
            let alpha=CGFloat((args["glass"] as? Double ?? 36)/100)
            blur.alphaValue=1-pow(alpha,2.8)*0.90
            glass.alphaValue=0.85-0.35*alpha
        case "hide":hide()
        case "quit":NSApp.terminate(nil)
        case "folder":NSWorkspace.shared.open(root.appendingPathComponent("Inbox"))
        case "copy":
            if let s=try? String(contentsOf:resources.appendingPathComponent("InboxGuide.txt"),encoding:.utf8) {
                let pb=NSPasteboard.general;pb.clearContents()
                if pb.setString(s,forType:.string) {send("window.report('指令已复制，尚未发送')");return}
            }
            send("window.report('复制失败，请重试')")
        case "overlay":
            handle.isHidden=args["open"] as? Bool ?? false
            grip.isHidden=handle.isHidden
        default:break
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){ready=false;inFlight=false;handle.isHidden=false;grip.isHidden=false;webView.reload()}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        let requested=action.request.url?.standardizedFileURL
        decisionHandler(requested==resources.appendingPathComponent("index.html").standardizedFileURL ? .allow:.cancel)
    }
}

let app=NSApplication.shared
let delegate=MicaDelegate()
app.setActivationPolicy(.accessory)
app.delegate=delegate
app.run()
