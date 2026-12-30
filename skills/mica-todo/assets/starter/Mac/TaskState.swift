import Foundation

/// Persist active tasks and deletion IDs separately, including across a WebKit restart.
enum TaskState {
    typealias Object = [String: Any]
    private static var invalid: CocoaError { CocoaError(.fileReadCorruptFile) }

    private static func valid(_ json: Object) -> Bool {
        guard json["version"] as? Int == 1, json["welcome"] is Bool,
              let tasks = json["tasks"] as? [Object], let prefs = json["prefs"] as? Object,
              let glass = prefs["glass"] as? Double, (0...100).contains(glass),
              prefs["pin"] is Bool, prefs["hideDone"] is Bool else { return false }
        return tasks.allSatisfy { task in
            guard task["id"] is String, task["due"] is String,
                  let runs = task["runs"] as? [Object], !runs.isEmpty else { return false }
            return runs.allSatisfy { $0["text"] is String && $0["ink"] is String && $0["bold"] is Bool }
        }
    }

    static func read(_ url: URL) throws -> Object {
        let contents = try Data(contentsOf: url)
        guard var json = try JSONSerialization.jsonObject(with: contents) as? Object,
              valid(json) else { throw invalid }
        if !(json["removed"] is [String]) {
            // Older WebKit bridges could alias two empty arrays. Only repair an exact
            // mirror in memory. No deletion IDs can be inferred from active rows.
            guard let deleted = json["removed"] as? [Object], !deleted.isEmpty,
                  let active = json["tasks"] as? [Object],
                  (deleted as NSArray).isEqual(to: active) else { throw invalid }
            json["removed"] = [String]()
        }
        return json
    }

    static func encode(_ json: Object) throws -> Data {
        guard valid(json), json["removed"] is [String] else { throw invalid }
        return try JSONSerialization.data(withJSONObject: json, options: [.sortedKeys])
    }

    // Pass one string argument to WebKit, never interpolate the user's text in code.
    // Parsing JSON in the page gives every array and every task its own identity.
    static let bootScript = "window.boot(JSON.parse(stateJSON))"
    static func bootPayload(_ state: Object?) throws -> String {
        guard let state = state else { return "null" }
        return String(decoding: try encode(state), as: UTF8.self)
    }
}
