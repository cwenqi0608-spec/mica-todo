// swiftc Tests/Render.swift -o .build/render
// .build/render Web .build/demo.png 360 470 [optional-script.js]
// The optional script is an async function body. It can await UI changes,
// throw on a failed check, and return a JSON-compatible diagnostic value.
import AppKit
import WebKit

private func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data(("render: " + message + "\n").utf8))
    exit(1)
}

@MainActor
private final class Renderer: NSObject, WKNavigationDelegate {
    private let output: URL
    private let script: String
    private let width: Int
    private let height: Int
    private let view: WKWebView
    private let diagnostics = """
      window.__renderErrors = [];
      addEventListener('error', event => {
        const detail = event.message || event.target?.src || event.target?.href;
        if (detail) window.__renderErrors.push(detail + ' @ ' + (event.lineno || 'resource'));
      }, true);
      addEventListener('unhandledrejection', event => window.__renderErrors.push(String(event.reason)));
    """

    init(arguments args: [String]) {
        guard (5...6).contains(args.count),
              let w = Int(args[3]), let h = Int(args[4]),
              (1...4096).contains(w), (1...4096).contains(h) else {
            fail("usage: render <Web directory> <output.png> <width pt> <height pt> [script.js]")
        }
        width = w
        height = h
        output = URL(fileURLWithPath: args[2]).standardizedFileURL
        let root = URL(fileURLWithPath: args[1], isDirectory: true).standardizedFileURL
        let page = root.appendingPathComponent("index.html")
        guard FileManager.default.isReadableFile(atPath: page.path) else {
            fail("Could not read \(page.path)")
        }
        do {
            script = args.count == 6 ? try String(contentsOfFile: args[5], encoding: .utf8) : ""
        } catch { fail(error.localizedDescription) }

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        if ProcessInfo.processInfo.environment["MICA_TIMELINE"] == "1" {
            configuration.userContentController.addUserScript(WKUserScript(
                source:"window.__MICA_RECORDING__=true", injectionTime:.atDocumentStart, forMainFrameOnly:false))
        }
        if #available(macOS 14, *) { configuration.preferences.inactiveSchedulingPolicy = .none }
        configuration.userContentController.addUserScript(WKUserScript(
            source: diagnostics, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: NSRect(x: 0, y: 0, width: w, height: h), configuration: configuration)
        super.init()
        view.setValue(false, forKey: "drawsBackground")
        view.underPageBackgroundColor = .clear
        view.navigationDelegate = self
        view.loadFileURL(page, allowingReadAccessTo: root)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        fail("WebKit process terminated")
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            do {
                let result = try await view.callAsyncJavaScript("""
                  await document.fonts.ready;
                  if (window.__renderErrors.length) throw Error(window.__renderErrors.join(' | '));
                  const result = await (async () => {
                  \(script)
                  })();
                  await document.fonts.ready;
                  return JSON.stringify(result ?? null);
                """, arguments: [:], in: nil, contentWorld: .page)
                if let result = result as? String, result != "null" { print(result) }
                try await Task.sleep(nanoseconds: 600_000_000)
                // Headless WebKit can leave the CSS timeline frozen indefinitely.
                // Finish finite animations so a just-opened menu is visible.
                // Paused effects, including script-selected frames, are preserved.
                if let errors = try await view.evaluateJavaScript("""
                    if (document.hidden) {
                      for (const effect of document.getAnimations()) {
                        if (effect.playState === 'running' && effect.playbackRate !== 0 &&
                            Number.isFinite(effect.effect.getComputedTiming().endTime)) effect.finish();
                      }
                    }
                    window.__renderErrors.join(' | ')
                """) as? String,
                   !errors.isEmpty { fail(errors) }
                try await capture()
                exit(0)
            } catch {
                let info = (error as NSError).userInfo
                fail(info["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription)
            }
        }
    }

    private func capture() async throws {
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        // WebKit multiplies snapshotWidth by the screen's backing scale.
        // On a non-Retina display render the page again at double width.
        var targetWidth = Double(width)
        for _ in 0..<2 {
            config.snapshotWidth = NSNumber(value: targetWidth)
            let image = try await view.takeSnapshot(configuration: config)
            guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff) else {
                fail("Empty snapshot")
            }
            guard bitmap.pixelsWide == width * 2, bitmap.pixelsHigh == height * 2 else {
                targetWidth *= Double(width * 2) / Double(bitmap.pixelsWide)
                continue
            }
            bitmap.size = NSSize(width: width, height: height)
            guard let png = bitmap.representation(using: .png, properties: [:]) else {
                fail("Could not encode PNG")
            }
            try FileManager.default.createDirectory(at: output.deletingLastPathComponent(), withIntermediateDirectories: true)
            try png.write(to: output, options: .atomic)
            print("\(output.path) (\(bitmap.pixelsWide) × \(bitmap.pixelsHigh) px)")
            return
        }
        fail("Could not render expected 2× resolution")
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.prohibited)
    let renderer = Renderer(arguments: CommandLine.arguments)
    DispatchQueue.main.asyncAfter(deadline: .now() + 45) { fail("Timed out waiting for WebKit or script") }
    withExtendedLifetime(renderer) { RunLoop.main.run() }
}
