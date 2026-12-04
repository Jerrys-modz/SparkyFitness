import Foundation

// Connect IQ protocol rules for the iOS Garmin link. Nothing here touches the
// Connect IQ SDK, so it compiles and can be tested without the framework. It
// mirrors `modules/watch-connectivity/android/.../garmin/GarminProtocol.kt` and
// `GarminWire.kt`: change them together, and see `agent-docs/garmin.md` for the
// protocol itself.

let garminProtocolVersion = 1
let garminTypeAccountCleared = "accountCleared"
let garminTypeRequestContext = "requestContext"

/// Types the phone accepts from a watch. The SDK delivers any message from any
/// app that holds the watch app's id, so anything not listed is dropped.
let garminInboundTypes: Set<String> = [garminTypeRequestContext]

/// The watch app's mailbox holds 8 KB from the phone (Connect IQ SDK 2.2.0).
let garminMessageByteCap = 8 * 1024
/// Room kept for the `seq` and `origin` keys added as a message is sent.
let garminStampBytes = 64
let garminSendCapBytes = garminMessageByteCap - garminStampBytes

enum GarminSendResult: String {
    case sent
    case notConnected
    case tooLarge
    case failed
}

enum GarminResyncReason: String {
    case connected
    case requested
    case ready
}

enum GarminAppState: String {
    case installed
    case notInstalled
    case unknown
}

enum GarminResyncAction {
    case emitToJs
    case replayCache
    case sendAccountCleared
    case nothing
}

enum GarminResyncPolicy {
    /// What to do when a watch needs the latest snapshot. JS decides while it
    /// listens; otherwise the cache answers a watch that asked, and a watch
    /// that only connected gets it once JS has listened in this process.
    static func decide(
        jsListening: Bool,
        jsHasListened: Bool,
        reason: GarminResyncReason,
        hasCache: Bool
    ) -> GarminResyncAction {
        if jsListening { return .emitToJs }
        if !jsHasListened && reason != .requested { return .nothing }
        if hasCache { return .replayCache }
        if reason == .requested { return .sendAccountCleared }
        return .nothing
    }
}

enum GarminSendSequence {
    /// One more than the last send, or the clock in ms when higher, so within
    /// one origin it only rises whatever the clock does.
    static func next(last: Int64, nowMillis: Int64) -> Int64 {
        max(last + 1, nowMillis)
    }

    static func newOrigin() -> String {
        String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(12))
    }
}

enum GarminWire {
    /// Upper bound of the serializer's framing.
    private static let headerBytes = 16

    /// Cleans a value from JS for the Connect IQ serializer, which knows only
    /// Int, Long, Float, Double, String, Boolean, Array and Dictionary. Nulls,
    /// NaN, infinities and unknown types come back nil and are left out of
    /// their container, so an absent key always means none. A whole number
    /// becomes an integer so the watch gets a Number rather than a Float.
    static func clean(_ value: Any?) -> Any? {
        guard let value = value else { return nil }
        if value is NSNull { return nil }
        if let string = value as? String { return string }
        if let number = value as? NSNumber {
            // NSNumber also bridges Bool; CFBoolean is its own type.
            if CFGetTypeID(number) == CFBooleanGetTypeID() { return number.boolValue }
            return finiteNumber(number.doubleValue)
        }
        if let int = value as? Int { return int }
        if let double = value as? Double { return finiteNumber(double) }
        if let dict = value as? [String: Any] { return cleanMap(dict) }
        if let array = value as? [Any] { return array.compactMap { clean($0) } }
        return nil
    }

    static func cleanMap(_ map: [String: Any]) -> [String: Any] {
        var out: [String: Any] = [:]
        for (key, value) in map {
            if let cleaned = clean(value) { out[key] = cleaned }
        }
        return out
    }

    private static func finiteNumber(_ value: Double) -> Any? {
        guard value.isFinite else { return nil }
        // Int64.max as a Double is 2^63, one past the last Int64, hence `<`.
        if value.truncatingRemainder(dividingBy: 1) == 0,
            value >= Double(Int64.min), value < Double(Int64.max)
        {
            let whole = Int64(value)
            if whole >= Int64(Int32.min) && whole <= Int64(Int32.max) { return Int(whole) }
            return whole
        }
        return value
    }

    /// An upper bound of what the serializer produces for a cleaned message:
    /// every string stored separately and every Double kept a Double.
    static func estimateSerializedBytes(_ message: [String: Any]) -> Int {
        headerBytes + estimateValueBytes(message)
    }

    private static func estimateValueBytes(_ value: Any?) -> Int {
        guard let value = value else { return 1 }
        if let string = value as? String { return 5 + 2 + string.utf8.count + 1 }
        if let bool = value as? Bool, type(of: value) == type(of: bool) { return 2 }
        if value is Int || value is Int32 { return 5 }
        if value is Int64 || value is Double { return 9 }
        if let dict = value as? [String: Any] {
            return 5 + dict.reduce(0) { $0 + estimateValueBytes($1.key) + estimateValueBytes($1.value) }
        }
        if let array = value as? [Any] {
            return 5 + array.reduce(0) { $0 + estimateValueBytes($1) }
        }
        return 9
    }

    static func jsonData(_ message: [String: Any]) -> Data? {
        try? JSONSerialization.data(withJSONObject: message, options: [.sortedKeys])
    }

    static func fromJsonData(_ data: Data) -> [String: Any]? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        return cleanMap(object)
    }
}
