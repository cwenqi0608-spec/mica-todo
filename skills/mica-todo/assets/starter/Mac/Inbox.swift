import Foundation
import Darwin

/// Local, one-JSON-per-file bridge. Keep one Inbox alive across scan and commit.
/// Producers should give each delivery a new filename and use a stable JSON id.
struct Inbox {
    private let root: URL
    private let pending = Pending()
    private static let limit = 64 * 1024
    private var input: URL { root.appendingPathComponent("Inbox", isDirectory: true) }

    private final class Pending {
        let lock = NSLock()
        var files: [String: Stamp] = [:]
    }

    /// Deliberately use lstat, including for the inbox folders. Never read a link's target.
    private struct Stamp: Equatable {
        let device: dev_t
        let inode: ino_t
        let type: mode_t
        let size: off_t
        let modified: time_t
        let nanos: Int

        init(_ info: stat) {
            device = info.st_dev
            inode = info.st_ino
            type = info.st_mode & S_IFMT
            size = info.st_size
            modified = info.st_mtimespec.tv_sec
            nanos = info.st_mtimespec.tv_nsec
        }

        init?(_ file: URL) {
            var info = stat()
            guard lstat(file.path, &info) == 0 else { return nil }
            self.init(info)
        }

        var time: TimeInterval { Double(modified) + Double(nanos) / 1e9 }
    }

    init(root: URL) { self.root = root }

    func prepare() throws {
        for folder in [root, input, root.appendingPathComponent("Processed"), root.appendingPathComponent("Rejected")] {
            if Stamp(folder) == nil {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
                                                        attributes: [.posixPermissions: 0o700])
            }
            guard Stamp(folder)?.type == S_IFDIR else { throw CocoaError(.fileReadInvalidFileName) }
        }
    }

    func scan() throws -> [[String: Any]] {
        pending.lock.lock()
        defer { pending.lock.unlock() }
        try prepare()
        let files = try FileManager.default.contentsOfDirectory(at: input, includingPropertiesForKeys: nil,
                                                               options: [.skipsHiddenFiles])
        let sorted = files.compactMap { file -> (URL, Stamp)? in
            guard file.pathExtension.lowercased() == "json", let stamp = Stamp(file),
                  stamp.type == S_IFREG || stamp.type == S_IFLNK else { return nil }
            return (file, stamp)
        }.sorted { ($0.1.time, $0.0.lastPathComponent) < ($1.1.time, $1.0.lastPathComponent) }
        var result: [[String: Any]] = []
        for (file, stamp) in sorted {
            let token = file.lastPathComponent
            // A new file with the same name must wait for the old delivery's acknowledgement.
            if let previous = pending.files[token], previous != stamp { continue }
            guard let row = Self.read(file, stamp) else {
                if Date().timeIntervalSince1970 - stamp.time >= 3 {
                    try archive(file, stamp, into: "Rejected")
                }
                continue
            }
            pending.files[token] = stamp
            result.append(row)
        }
        return result
    }

    /// Call only after the receiving store has persisted the batch. Redelivery is safe by id.
    func acknowledge(_ tokens: [String]) throws {
        pending.lock.lock()
        defer { pending.lock.unlock() }
        try prepare()
        for token in Set(tokens) {
            guard let stamp = pending.files[token] else { continue }
            try archive(input.appendingPathComponent(token), stamp, into: "Processed")
            pending.files.removeValue(forKey: token)
        }
    }

    private func archive(_ file: URL, _ expected: Stamp, into folder: String) throws {
        guard Stamp(file) == expected else { return }
        let dest = root.appendingPathComponent(folder)
        var target = dest.appendingPathComponent(file.lastPathComponent)
        // Never overwrite an older receipt. Move a symlink itself, never its destination.
        if renamex_np(file.path, target.path, UInt32(RENAME_EXCL)) != 0 {
            if errno == ENOENT { return }
            guard errno == EEXIST else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
            target = dest.appendingPathComponent(UUID().uuidString + ".json")
            try FileManager.default.moveItem(at: file, to: target)
        }
        // A producer may have replaced the file between lstat and the rename.
        if Stamp(target) != expected {
            try FileManager.default.moveItem(at: target, to: input.appendingPathComponent(UUID().uuidString + ".json"))
        }
    }

    private static func read(_ file: URL, _ stamp: Stamp) -> [String: Any]? {
        let token = file.lastPathComponent
        guard stamp.type == S_IFREG, (1...limit).contains(Int(stamp.size)),
              !token.contains("/"), !token.contains("\\"), clean(token, max: 255) == token else { return nil }
        let fd = open(file.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC)
        guard fd >= 0 else { return nil }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? handle.close() }
        var info = stat()
        guard fstat(fd, &info) == 0, Stamp(info) == stamp,
              let data = try? handle.read(upToCount: limit + 1), data.count == stamp.size, Stamp(file) == stamp,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let id = clean(json["id"], max: 512), let title = clean(json["title"], max: 500),
              let due = dueString(json["due"]) else { return nil }
        let kind = json["kind"] as? String ?? "other"
        var row: [String: Any] = ["token": token, "id": id, "title": title, "due": due,
                                  "kind": ["interview", "test", "chat"].contains(kind) ? kind : "other"]
        if let raw = clean(json["url"], max: 2048), let url = URLComponents(string: raw),
           url.scheme?.lowercased() == "https", url.user == nil, url.password == nil, url.port == nil,
           ["mail.google.com", "outlook.live.com", "outlook.office.com", "outlook.office365.com"].contains(url.host?.lowercased()),
           let safe = url.string {
            row["url"] = safe
        }
        if let raw = json["updatedAt"] as? String, let date = zonedDate(raw) {
            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            row["updatedAt"] = iso.string(from: date)
        }
        return row
    }

    private static func clean(_ value: Any?, max: Int) -> String? {
        guard let raw = value as? String else { return nil }
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.count <= max, text.rangeOfCharacter(from: .controlCharacters) == nil,
              text.rangeOfCharacter(from: .newlines) == nil else { return nil }
        return text
    }

    private static var calendar: Calendar {
        var result = Calendar(identifier: .gregorian)
        result.timeZone = TimeZone(identifier: "Asia/Hong_Kong")!
        return result
    }

    private static func validLocal(_ raw: String) -> Bool {
        guard raw.range(of: #"^[0-9]{4}-[0-9]{2}(-[0-9]{2}(T[0-9]{2}:[0-9]{2})?)?\z"#,
                        options: .regularExpression) != nil else { return false }
        let fields = raw.split(whereSeparator: { "-T:".contains($0) }).compactMap { Int($0) }
        return DateComponents(year: fields[0], month: fields[1], day: fields.count >= 3 ? fields[2] : 1,
                              hour: fields.count == 5 ? fields[3] : 0, minute: fields.count == 5 ? fields[4] : 0)
            .isValidDate(in: calendar)
    }

    private static func zonedDate(_ raw: String) -> Date? {
        guard raw.range(of: #"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-5][0-9](\.[0-9]+)?)?(Z|[+-](0[0-9]|1[0-4]):[0-5][0-9])\z"#,
                        options: .regularExpression) != nil, validLocal(String(raw.prefix(16))) else { return nil }
        var full = raw
        let index = full.index(full.startIndex, offsetBy: 16)
        if full[index] != ":" { full.insert(contentsOf: ":00", at: index) }
        let iso = ISO8601DateFormatter()
        if full.contains(".") { iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds] }
        return iso.date(from: full)
    }

    private static func dueString(_ value: Any?) -> String? {
        if value == nil || value is NSNull { return "" }
        guard let raw = value as? String else { return nil }
        // Preserve a day part as given, without inventing a local clock time.
        if let separator = raw.firstIndex(of: "@") {
            let day = String(raw[..<separator])
            let part = raw[raw.index(after: separator)...]
            guard day.count == 10, validLocal(day),
                  ["morning", "afternoon", "evening"].contains(part) else { return nil }
            return raw
        }
        if raw.isEmpty || validLocal(raw) { return raw }
        guard let date = zonedDate(raw) else { return nil }
        let c = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        return String(format: "%04d-%02d-%02dT%02d:%02d", c.year!, c.month!, c.day!, c.hour!, c.minute!)
    }
}
