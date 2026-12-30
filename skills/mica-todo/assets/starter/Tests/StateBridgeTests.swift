// Run from the project root in a Mac desktop session. No windows or live task files.
// swiftc -swift-version 5 Mac/TaskState.swift Tests/StateBridgeTests.swift -o .build/test-StateBridge
import AppKit
import WebKit

@main @MainActor
private final class StateBridgeTests: NSObject, WKScriptMessageHandler {
    private let root = URL(fileURLWithPath: "Web", isDirectory: true).standardizedFileURL
    private let file = URL(fileURLWithPath: ".build/bridge-qa", isDirectory: true)
        .appendingPathComponent(UUID().uuidString + ".json")
    private var view: WKWebView!
    private var pass = 0
    private let due = "2030-04-12@afternoon"

    static func main() throws {
        NSApplication.shared.setActivationPolicy(.prohibited)
        let test = StateBridgeTests()
        try FileManager.default.createDirectory(at: test.file.deletingLastPathComponent(),
                                                withIntermediateDirectories: true)
        let state: [String: Any] = ["version": 1, "welcome": false, "tasks": [], "removed": [],
                                    "prefs": ["pin": true, "glass": 62.0, "hideDone": false]]
        try TaskState.encode(state).write(to: test.file, options: .atomic)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.inactiveSchedulingPolicy = .none
        config.userContentController.add(test, name: "desktop")
        test.view = WKWebView(frame: NSRect(x: 0, y: 0, width: 354, height: 395), configuration: config)
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) { test.finish("Timed out") }
        test.start()
        RunLoop.main.run()
    }

    private func start() {
        view.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
    }

    private func finish(_ error: String? = nil) -> Never {
        try? FileManager.default.removeItem(at: file)
        if let error = error {
            FileHandle.standardError.write(Data(("Bridge test: " + error + "\n").utf8))
            exit(1)
        }
        print("WebKit bridge passed: independent arrays, reload, period, deduplication, deletion history")
        exit(0)
    }

    private func load() throws {
        let text = try TaskState.bootPayload(TaskState.read(file))
        let first = ["id": "chat", "title": "模拟沟通", "due": due, "token": "first.json",
                     "updatedAt": "2030-04-01T00:00:00Z"]
        let batch = pass == 0 ? [first] : [
            first.merging(["token": "duplicate.json", "due": "2030-04-12T12:00"]) { _, newer in newer },
            ["id": "deleted", "title": "已删除的示例", "due": due, "token": "deleted.json"],
            ["id": "next", "title": "模拟笔试", "due": "2030-04-13@evening", "token": "next.json"]
        ]
        // Use the same serialized boot argument as the app. Separate empty
        // collections must still be distinct after crossing into JavaScript.
        view.callAsyncJavaScript(TaskState.bootScript + "; window.importBatch(batch)",
            arguments: ["stateJSON": text, "batch": batch], in: nil, in: .page) { result in
            if case .failure(let error) = result { self.finish(error.localizedDescription) }
        }
    }

    private func save(_ message: [String: Any]) throws {
        guard var state = message["data"] as? [String: Any],
              let tasks = state["tasks"] as? [[String: Any]],
              let removed = state["removed"] as? [String],
              removed == (pass == 0 ? [] : ["bot:deleted"]),
              tasks.count == pass + 1, tasks.first?["id"] as? String == "bot:chat",
              tasks.first?["due"] as? String == due else { finish("Corrupt or duplicated task after boot \(pass)") }
        if pass == 0 {
            state["removed"] = ["bot:deleted"]
            try TaskState.encode(state).write(to: file, options: .atomic)
            pass += 1
            start()
        } else {
            guard tasks.last?["id"] as? String == "bot:next",
                  tasks.last?["due"] as? String == "2030-04-13@evening" else { finish("Second import failed") }
            finish()
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let args = message.body as? [String: Any] else { return }
        do {
            switch args["type"] as? String {
            case "ready": try load()
            case "save": try save(args)
            default: break
            }
        } catch { finish(error.localizedDescription) }
    }
}
