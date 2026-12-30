import Foundation

@main enum TaskStateTests {
    static func main() throws {
        typealias Object = TaskState.Object
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: file) }
        let run: Object = ["text": #"下午 · '"排练"' 🎾"#, "bold": true, "ink": "green"]
        let a: Object = ["id": "local:1", "runs": [run], "due": "2031-03-14@afternoon"]
        let b: Object = ["id": "bot:2", "runs": [run], "due": "2031-03-14T19:30"]
        let valid: Object = ["version": 1, "prefs": ["glass": 65.0, "hideDone": false, "pin": true],
                             "tasks": [a,b], "removed": ["bot:10"], "probed": 42, "welcome": false]
        let newPayload = try TaskState.bootPayload(nil)
        precondition(newPayload == "null")
        try TaskState.encode(valid).write(to: file)
        let good = try TaskState.read(file)
        precondition((good as NSDictionary).isEqual(to:valid))
        var mirrored = valid
        mirrored["removed"] = [a,b]
        let raw = try JSONSerialization.data(withJSONObject:mirrored)
        try raw.write(to:file)
        let recovered = try TaskState.read(file)
        let original = try Data(contentsOf:file)
        precondition(original == raw)
        precondition((recovered["removed"] as? [String]) == [])
        precondition((recovered["tasks"] as! NSArray).isEqual(to:[a,b]))
        let payload = try TaskState.bootPayload(recovered)
        let parsed = try JSONSerialization.jsonObject(with:Data(payload.utf8)) as! NSDictionary
        precondition(parsed.isEqual(to:recovered))
        try TaskState.encode(recovered).write(to:file)
        let restarted = try TaskState.read(file)
        precondition((restarted as NSDictionary).isEqual(to:recovered))
        precondition((try? TaskState.encode(mirrored)) == nil)
        for invalid in [[a], [b,a], [["unrelated":true]]] as [[Object]] {
            mirrored["removed"]=invalid
            try JSONSerialization.data(withJSONObject:mirrored).write(to:file)
            precondition((try? TaskState.read(file)) == nil)
        }
        mirrored["tasks"] = [["id":"local:incomplete"]]
        mirrored["removed"] = mirrored["tasks"]
        try JSONSerialization.data(withJSONObject:mirrored).write(to:file)
        precondition((try? TaskState.read(file)) == nil)
        print("State passed: independent arrays, legacy mirror, no rewrite, strict save, periods, reload, deletion IDs")
    }
}
