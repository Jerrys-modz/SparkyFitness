import Foundation

#if canImport(ConnectIQ)
import ConnectIQ
#endif

// The iOS side of the Garmin (Connect IQ) link: the second thin transport
// beside Android's `GarminLink.kt`. It only moves bytes and reports watches;
// what each watch gets is decided in TypeScript (`services/garminSync.ts`).
//
// UNVERIFIED: this was written without the Connect IQ iOS SDK to hand (it is
// not vendored and could not be built where it was written). The SDK calls
// below follow Garmin's published iOS API as recalled; compile it against the
// real `ConnectIQ.xcframework` and run it on a device before relying on it.
// Without the framework (`canImport(ConnectIQ)` false) every call reports the
// link as unavailable, so the app still builds.

/// Connect IQ app id of the SparkyFitness watch app (`manifest.xml`
/// `id="e3c1758fa6d74590a5d47005e5806904"`, `GARMIN_APP_ID` in the Kotlin
/// transport): change them together.
let garminAppUuidString = "e3c1758f-a6d7-4590-a5d4-7005e5806904"
/// URL scheme Garmin Connect returns to after the device picker. Registered
/// by `plugins/withGarminIos.ts`, apart from the app's own scheme so Expo's
/// linking never sees it.
let garminReturnUrlScheme = "sparkyfitness-ciq"

final class GarminLink: NSObject {
    static let shared = GarminLink()

    // Callbacks, set by the Expo module.
    var onStatusChange: (([String: Any]) -> Void)?
    var onResync: ((String, GarminResyncReason) -> Void)?
    var onInboundRequest: (() -> Void)?

    private let defaults = UserDefaults.standard
    private let enabledKey = "sparky.garmin.enabled"
    private let devicesKey = "sparky.garmin.devices"
    private let cacheKey = "sparky.garmin.lastSnapshot"
    private let seqKey = "sparky.garmin.lastSeq"
    private let originKey = "sparky.garmin.origin"

    private(set) var jsListening = false
    private var jsHasListened = false
    private var started = false
    private var lastError: String?

    // MARK: - Public API (always on the main thread)

    var isAvailable: Bool {
        #if canImport(ConnectIQ)
        return true
        #else
        return false
        #endif
    }

    func setResyncListening(_ listening: Bool) {
        jsListening = listening
        if listening { jsHasListened = true }
    }

    /// Idempotent. Registers every watch the wearer picked before.
    func start(completion: @escaping ([String: Any]) -> Void) {
        runOnMain { [self] in
            defaults.set(true, forKey: enabledKey)
            #if canImport(ConnectIQ)
            startSdk()
            #endif
            completion(statusPayload())
        }
    }

    func stop(completion: @escaping () -> Void) {
        runOnMain { [self] in
            defaults.set(false, forKey: enabledKey)
            #if canImport(ConnectIQ)
            stopSdk()
            #endif
            completion()
        }
    }

    func status(completion: @escaping ([String: Any]) -> Void) {
        runOnMain { [self] in completion(statusPayload()) }
    }

    /// Opens Garmin Connect's device picker; it comes back through
    /// `handleOpenUrl`. Not part of the Android API (Android reads the watch
    /// list from Garmin Connect itself).
    func showDeviceSelection() {
        #if canImport(ConnectIQ)
        runOnMain { [self] in
            startSdk()
            ConnectIQ.sharedInstance().showDeviceSelection()
        }
        #endif
    }

    func handleOpenUrl(_ url: URL) -> Bool {
        #if canImport(ConnectIQ)
        guard url.scheme == garminReturnUrlScheme else { return false }
        startSdk()
        guard let parsed = ConnectIQ.sharedInstance().parseDeviceSelectionResponse(from: url) else {
            return true
        }
        let picked = parsed.compactMap { $0 as? IQDevice }
        saveDevices(picked)
        registerDevices(picked)
        emitStatus()
        return true
        #else
        return false
        #endif
    }

    func clearAccount(completion: @escaping () -> Void) {
        runOnMain { [self] in
            defaults.removeObject(forKey: cacheKey)
            #if canImport(ConnectIQ)
            failQueued()
            for entry in connected {
                enqueue(message: accountClearedMessage(), deviceId: entry.key) { _ in }
            }
            #endif
            completion()
        }
    }

    func setSnapshotCache(_ message: [String: Any]?) {
        if let message = message, let data = GarminWire.jsonData(GarminWire.cleanMap(message)) {
            defaults.set(data, forKey: cacheKey)
        } else {
            defaults.removeObject(forKey: cacheKey)
        }
    }

    func snapshotCache() -> [String: Any]? {
        guard let data = defaults.data(forKey: cacheKey) else { return nil }
        return GarminWire.fromJsonData(data)
    }

    func send(deviceId: String, message: [String: Any], completion: @escaping (GarminSendResult) -> Void) {
        runOnMain { [self] in
            #if canImport(ConnectIQ)
            let clean = GarminWire.cleanMap(message)
            if GarminWire.estimateSerializedBytes(clean) > garminSendCapBytes {
                completion(.tooLarge)
                return
            }
            enqueue(message: clean, deviceId: deviceId, completion: completion)
            #else
            completion(.failed)
            #endif
        }
    }

    func openApp(deviceId: String, completion: @escaping (String) -> Void) {
        runOnMain { [self] in
            #if canImport(ConnectIQ)
            guard let device = devices[deviceId] else { completion("noDevice"); return }
            guard connected[deviceId] == true else { completion("failed"); return }
            let app = appFor(device)
            ConnectIQ.sharedInstance().openApp(app) { result in
                completion(result == .success ? "promptShown" : "failed")
            }
            #else
            completion("failed")
            #endif
        }
    }

    // MARK: - Status

    private func statusPayload() -> [String: Any] {
        var payload: [String: Any] = [:]
        #if canImport(ConnectIQ)
        let ready = started && lastError == nil
        payload["state"] = !defaults.bool(forKey: enabledKey) ? "unavailable"
            : (ready ? "ready" : (lastError == nil ? "starting" : "error"))
        if let error = lastError { payload["error"] = error }
        payload["devices"] = devices.values.map { device -> [String: Any] in
            let id = device.uuid.uuidString
            return [
                "id": id,
                "name": device.friendlyName ?? device.modelName ?? "Garmin",
                "connected": connected[id] == true,
                "app": (appState[id] ?? .unknown).rawValue,
            ]
        }
        // iOS has no binder or simulator mode: Garmin Connect relays everything.
        payload["delivery"] = ready ? "broadcast" : "none"
        #else
        payload["state"] = "unavailable"
        payload["devices"] = [[String: Any]]()
        payload["delivery"] = "none"
        #endif
        return payload
    }

    private func emitStatus() {
        onStatusChange?(statusPayload())
    }

    private func runOnMain(_ work: @escaping () -> Void) {
        if Thread.isMainThread { work() } else { DispatchQueue.main.async(execute: work) }
    }

    private func accountClearedMessage() -> [String: Any] {
        ["type": garminTypeAccountCleared, "v": garminProtocolVersion]
    }

    #if canImport(ConnectIQ)
    // MARK: - SDK state

    private var devices: [String: IQDevice] = [:]
    private var connected: [String: Bool] = [:]
    private var appState: [String: GarminAppState] = [:]
    private var heardFromWatch: Set<String> = []

    private struct Job {
        let message: [String: Any]
        let deviceId: String
        let completion: (GarminSendResult) -> Void
    }
    private var queue: [Job] = []
    private var sending = false

    private func startSdk() {
        guard !started else { return }
        ConnectIQ.sharedInstance().initialize(
            withUrlScheme: garminReturnUrlScheme,
            uiOverrideDelegate: nil
        )
        started = true
        lastError = nil
        registerDevices(loadDevices())
        emitStatus()
    }

    private func stopSdk() {
        guard started else { return }
        let sdk = ConnectIQ.sharedInstance()
        for device in devices.values {
            sdk.unregister(forDeviceEvents: device, delegate: self)
        }
        sdk.unregisterForAllAppMessages(self)
        devices = [:]
        connected = [:]
        appState = [:]
        heardFromWatch = []
        failQueued()
        started = false
        emitStatus()
    }

    private var appUuid: UUID { UUID(uuidString: garminAppUuidString)! }

    private func appFor(_ device: IQDevice) -> IQApp {
        IQApp(uuid: appUuid, store: nil, device: device)
    }

    private func registerDevices(_ list: [IQDevice]) {
        let sdk = ConnectIQ.sharedInstance()
        for device in list {
            let id = device.uuid.uuidString
            if devices[id] != nil { continue }
            devices[id] = device
            sdk.register(forDeviceEvents: device, delegate: self)
            sdk.register(forAppMessages: appFor(device), delegate: self)
            connected[id] = sdk.getDeviceStatus(device) == .connected
            refreshAppState(device)
        }
    }

    private func refreshAppState(_ device: IQDevice) {
        let id = device.uuid.uuidString
        ConnectIQ.sharedInstance().getAppStatus(appFor(device)) { [weak self] info in
            self?.runOnMain {
                guard let self = self else { return }
                let reported: GarminAppState = info == nil ? .unknown
                    : (info!.isInstalled ? .installed : .notInstalled)
                // A watch that already talked to us has the app, whatever Garmin Connect says.
                self.appState[id] =
                    (self.heardFromWatch.contains(id) && self.appState[id] == .installed)
                    ? .installed : reported
                self.emitStatus()
            }
        }
    }

    private func saveDevices(_ list: [IQDevice]) {
        let rows = list.map { device -> [String: String] in
            [
                "id": device.uuid.uuidString,
                "model": device.modelName ?? "",
                "name": device.friendlyName ?? "",
            ]
        }
        defaults.set(rows, forKey: devicesKey)
    }

    private func loadDevices() -> [IQDevice] {
        let rows = defaults.array(forKey: devicesKey) as? [[String: String]] ?? []
        return rows.compactMap { row in
            guard let id = row["id"], let uuid = UUID(uuidString: id) else { return nil }
            return IQDevice(id: uuid, modelName: row["model"] ?? "", friendlyName: row["name"] ?? "")
        }
    }

    // MARK: - Sends (one at a time across all watches)

    private func enqueue(
        message: [String: Any],
        deviceId: String,
        completion: @escaping (GarminSendResult) -> Void
    ) {
        queue.append(Job(message: message, deviceId: deviceId, completion: completion))
        pump()
    }

    private func failQueued() {
        let pending = queue
        queue = []
        pending.forEach { $0.completion(.failed) }
    }

    private func pump() {
        guard !sending, !queue.isEmpty else { return }
        let job = queue.removeFirst()
        guard let device = devices[job.deviceId] else {
            job.completion(.failed)
            pump()
            return
        }
        guard connected[job.deviceId] == true else {
            job.completion(.notConnected)
            pump()
            return
        }
        sending = true
        var finished = false
        let finish: (GarminSendResult) -> Void = { [weak self] result in
            guard let self = self, !finished else { return }
            finished = true
            self.sending = false
            job.completion(result)
            self.pump()
        }
        let seq = nextSeq()
        var stamped = job.message
        stamped["seq"] = seq
        stamped["origin"] = origin()
        ConnectIQ.sharedInstance().sendMessage(
            stamped,
            to: appFor(device),
            progress: nil
        ) { [weak self] result in
            self?.runOnMain { finish(result == .success ? .sent : .failed) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) { finish(.failed) }
    }

    private func origin() -> String {
        if let stored = defaults.string(forKey: originKey) { return stored }
        let made = GarminSendSequence.newOrigin()
        defaults.set(made, forKey: originKey)
        return made
    }

    private func nextSeq() -> Int64 {
        let last = (defaults.object(forKey: seqKey) as? NSNumber)?.int64Value ?? 0
        let next = GarminSendSequence.next(last: last, nowMillis: Int64(Date().timeIntervalSince1970 * 1000))
        defaults.set(NSNumber(value: next), forKey: seqKey)
        return next
    }

    // MARK: - Resync

    private func resync(deviceId: String, reason: GarminResyncReason) {
        let cache = snapshotCache()
        switch GarminResyncPolicy.decide(
            jsListening: jsListening,
            jsHasListened: jsHasListened,
            reason: reason,
            hasCache: cache != nil
        ) {
        case .emitToJs:
            onResync?(deviceId, reason)
        case .replayCache:
            if let cache = cache { enqueue(message: cache, deviceId: deviceId) { _ in } }
        case .sendAccountCleared:
            enqueue(message: accountClearedMessage(), deviceId: deviceId) { _ in }
        case .nothing:
            break
        }
    }
    #endif
}

#if canImport(ConnectIQ)
extension GarminLink: IQDeviceEventDelegate, IQAppMessageDelegate {
    func deviceStatusChanged(_ device: IQDevice!, status: IQDeviceStatus) {
        runOnMain { [self] in
            let id = device.uuid.uuidString
            let isConnected = status == .connected
            let was = connected[id] == true
            connected[id] = isConnected
            if isConnected {
                heardFromWatch.remove(id)
                refreshAppState(device)
            }
            emitStatus()
            if isConnected && !was { resync(deviceId: id, reason: .connected) }
        }
    }

    func receivedMessage(_ message: Any!, from app: IQApp!) {
        runOnMain { [self] in
            guard let device = app?.device else { return }
            let id = device.uuid.uuidString
            heardFromWatch.insert(id)
            appState[id] = .installed
            // Only listed types get through: the SDK delivers a message from any
            // sender that knows the app id.
            guard let map = message as? [String: Any], let type = map["type"] as? String,
                garminInboundTypes.contains(type)
            else { return }
            if type == garminTypeRequestContext {
                onInboundRequest?()
                resync(deviceId: id, reason: .requested)
            }
        }
    }
}
#endif
