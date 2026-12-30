// swiftc -swift-version 5 Mac/Inbox.swift Tests/InboxTests.swift -o /tmp/mica-inbox-tests && /tmp/mica-inbox-tests
import Foundation

@main struct InboxTests {
    static func main() throws {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent("MicaTests-" + UUID().uuidString)
        defer { try? fm.removeItem(at: root) }
        let inbox = Inbox(root: root)
        try inbox.prepare()
        func path(_ name: String) -> URL { root.appendingPathComponent(name) }
        func send(_ name: String, _ fields: [String: Any], age: Double = 5) throws {
            let file = path("Inbox/" + name)
            try JSONSerialization.data(withJSONObject: fields).write(to: file, options: .atomic)
            try fm.setAttributes([.modificationDate: Date(timeIntervalSinceNow: -age)], ofItemAtPath: file.path)
        }
        func expect(_ condition: Bool, _ detail: String) {
            precondition(condition, detail)
        }

        let invite: [String: Any] = [
            "id": "gid/abc:interview", "title": " 或者工作室 · 面试 ", "kind": "interview",
            "due": "2028-02-29T17:15:00Z", "url": "https://mail.google.com/mail/u/0/#inbox/abc",
            "updatedAt": "2028-02-28T12:00:00.125+08:00"
        ]
        try send("a.json", invite, age: 9)
        try send("月.json", ["id": "测试", "title": "在线笔试", "kind": "test", "due": "2028-04"], age: 12)
        try send("b.json", ["id": "b", "title": "Coffee chat", "kind": "chat", "due": "2028-02-29",
                            "url": "https://mail.google.com.example.org/mail"], age: 8)
        try send("c.json", ["id": "c", "title": "reply", "due": "2028-01-01T02:30",
                            "url": "https://mail.google.com@outlook.live.com/"], age: 7)
        try send("d.json", ["id": "d", "title": "reply", "kind": "note", "due": NSNull()], age: 6)
        try send("e.json", ["id": "e", "title": "reply", "due": "2028-01-01T02:30-05:00"])
        try send("f.json", ["id": "f", "title": "reply", "url": "https://outlook.office.com/mail/"])
        try send("skip.tmp", invite)
        try send("skip.txt", invite)
        try send(".skip.json", invite)
        try send("invalid.json", ["id": "bogus", "title": 123])
        try send("missing.json", ["id": ""])
        try send("badyear.json", ["id": "badyear", "title": "check", "due": "0000-02"])
        try send("badmonth.json", ["id": "badmonth", "title": "check", "due": "2027-13"])
        try send("badday.json", ["id": "badday", "title": "check", "due": "2027-02-29"])
        try send("badtime.json", ["id": "badtime", "title": "check", "due": "2027-12-01T24:00"])
        try send("missingID.json", ["title": "missing"])
        try send("empty.json", ["id": "empty", "title": "   "])
        try send("oversize.json", ["id": "big", "title": "large", "raw": String(repeating: "v", count: 66_000)])
        try send("invalidName\\.json", invite)
        try send("escape.json", ["id": "unsafe", "title": "line1\nline2"])
        try Data("{".utf8).write(to: path("Inbox/new.json"))
        try JSONSerialization.data(withJSONObject: invite).write(to: path("outside.json"))
        try fm.createSymbolicLink(at: path("Inbox/symlink.json"), withDestinationURL: path("outside.json"))

        let rows = try inbox.scan()
        let tokens = rows.compactMap { $0["token"] as? String }
        expect(tokens == ["月.json", "a.json", "b.json", "c.json", "d.json", "e.json", "f.json"], "order: \(tokens)")
        expect(rows.compactMap { $0["due"] as? String } ==
               ["2028-04", "2028-03-01T01:15", "2028-02-29", "2028-01-01T02:30", "", "2028-01-01T15:30", ""],
               "date conversions: \(rows)")
        expect(rows[1]["title"] as? String == "或者工作室 · 面试", "trim")
        expect(rows[1]["updatedAt"] as? String == "2028-02-28T04:00:00.125Z", "UTC")
        expect(rows[1]["url"] != nil && rows[2]["url"] == nil && rows[3]["url"] == nil && rows[6]["url"] != nil, "URL safety")
        expect(rows[4]["kind"] as? String == "other", "default kind")
        expect(try fm.contentsOfDirectory(atPath: path("Rejected").path).count == 11, "quarantine")
        expect(fm.fileExists(atPath: path("Inbox/new.json").path), "partial file retained")
        expect(try inbox.scan().count == 7, "redelivery before ack")

        try send("unseen.json", invite)
        try inbox.acknowledge(["../outside.json", "unseen.json", "skip.tmp", "symlink.json"])
        expect(fm.fileExists(atPath: path("outside.json").path), "outside protected")
        expect(fm.fileExists(atPath: path("Inbox/unseen.json").path), "unread protected")
        try send("a.json", ["id": "gid/abc:interview", "title": "New time"])
        _ = try inbox.scan()
        try inbox.acknowledge(tokens + tokens)
        expect(try fm.contentsOfDirectory(atPath: path("Processed").path).count == 6, "old version did not archive new delivery")
        expect(try inbox.scan().contains { $0["title"] as? String == "New time" }, "new delivery remains available")
        try inbox.acknowledge(["a.json"])
        try send("a.json", invite)
        _ = try inbox.scan()
        try inbox.acknowledge(["a.json"])
        expect(try fm.contentsOfDirectory(atPath: path("Processed").path).count == 8, "no archive overwrites")
        Thread.sleep(forTimeInterval: 3.1)
        _ = try inbox.scan()
        expect(try fm.contentsOfDirectory(atPath: path("Rejected").path).count == 13, "partial and link quarantined")
        expect(fm.fileExists(atPath: path("outside.json").path), "symlink target untouched")

        let dayParts = ["2028-02-29@morning", "2027-04-30@afternoon", "2027-12-31@evening"]
        let invalidParts = [
            "2027-02-29@morning", "2028-04-31@afternoon", "2027-13-01@evening",
            "2028-02@morning", "2028-2-9@morning", "2028-02-29T08:30@morning",
            "2028-02-29@Morning", "2028-02-29@night", "2028-02-29@",
            "2028-02-29@@evening", "2028-02-29@evening@morning", "2028-02-29@afternoon\n",
            "2028-02-29@morningZ", "2028-02-29@evening+08:00"
        ]
        for (index, due) in (dayParts + invalidParts).enumerated() {
            try send("slot-\(index).json", ["id": "slot-\(index)", "title": "面试", "due": due])
        }
        let slots = try inbox.scan().filter { ($0["id"] as? String)?.hasPrefix("slot-") == true }
        expect(slots.compactMap { $0["due"] as? String }.sorted() == dayParts.sorted(), "day parts: \(slots)")
        for index in dayParts.count..<(dayParts.count + invalidParts.count) {
            expect(fm.fileExists(atPath: path("Rejected/slot-\(index).json").path), "invalid day part \(index)")
        }
        print("Mica Inbox tests passed")
    }
}
