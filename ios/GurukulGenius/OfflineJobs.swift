import BackgroundTasks
import CryptoKit
import Security
import WebKit
import UserNotifications

enum OfflineAccess {
    // Only called with the native gateway response, not WebView metadata.
    static func issue(_ record: inout [String:Any], _ profile: [String:Any]) throws {
        let now = Date().timeIntervalSince1970 * 1000
        guard let days = profile["offlineAccessDays"] as? Int, (1...7).contains(days),
              let verified = profile["verifiedAtMs"] as? Double, abs(now-verified) <= 300000,
              let owner = record["owner"] as? String else { throw CocoaError(.fileReadCorruptFile) }
        record["verified"] = verified
        record["until"] = verified + Double(days)*86400000
        record["wall"] = now
        record["elapsed"] = ProcessInfo.processInfo.systemUptime*1000
        record["boundOwner"] = owner
    }

    static func remaining(_ record:[String:Any], now:Double = Date().timeIntervalSince1970*1000,
                          uptime:Double = ProcessInfo.processInfo.systemUptime*1000) -> Double {
        guard let verified = record["verified"] as? Double, verified > 0,
              let until = record["until"] as? Double, until > verified, until-verified <= 604800000,
              let wall = record["wall"] as? Double, wall > 0, now >= wall-120000,
              let elapsed = record["elapsed"] as? Double, elapsed > 0,
              let owner = record["owner"] as? String, !owner.isEmpty,
              record["boundOwner"] as? String == owner else { return 0 }
        return max(0,until-max(now,verified+max(0,now-wall,uptime-elapsed)))
    }
}

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class OfflineJobs: NSObject, WKScriptMessageHandlerWithReply {
    weak var shell: PushDelegate?
    static let shared = OfflineJobs()
    private let identifier = (Bundle.main.bundleIdentifier ?? "com.evervictus.gurukulgenius") + ".offline"
    static let queueKinds = ["attendance", "homework", "message", "workflows"] + (0..<100).map { "workspace\($0)" }
    private var kinds: [String] { Self.queueKinds }

    // List only account names for this app's service, never batch-load upload bodies.
    func storedKinds() throws -> [String] {
        let q: Record = [kSecClass as String: kSecClassGenericPassword,
                         kSecAttrService as String: identifier,
                         kSecReturnAttributes as String: true,
                         kSecMatchLimit as String: kSecMatchLimitAll]
        var result: CFTypeRef?
        let code = SecItemCopyMatching(q as CFDictionary, &result)
        if code == errSecItemNotFound { return [] }
        guard code == errSecSuccess, let records = result as? [Record] else { throw Failure.storage }
        let names = Set(records.compactMap { $0[kSecAttrAccount as String] as? String })
        return kinds.filter { names.contains($0) }
    }
    private var gateway: URL?
    private var registered = false
    private var active: [String: URLSessionDataTask] = [:]
    private var running: BGTask?
    private var signal: ((UIBackgroundFetchResult) -> Void)?
    private var lastSignal = Date.distantPast
    private var processing: Bool { running != nil || signal != nil }
    private var changed = false
    private var runID = UUID()
    private var refreshed = false
    private(set) var renewing = false
    var foregroundUntil = Date.distantPast
    private let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
    typealias Record = [String: Any]
    private enum Failure: Error { case storage, invalid }

    func start(_ root: URL) {
        gateway = root
        guard !registered,
              let permitted = Bundle.main.object(forInfoDictionaryKey: "BGTaskSchedulerPermittedIdentifiers") as? [String],
              permitted.contains(identifier) else { return }
        registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { task in
            Task { @MainActor in self.run(task) }
        }
        try? schedule()
    }

    private func query(_ kind: String) -> Record {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: identifier,
         kSecAttrAccount as String: kind]
    }

    // Raw JSON is the legacy inline format. Binary references cannot be supplied by the WebView.
    private func stored(_ kind: String) throws -> Data? {
        var q = query(kind)
        q[kSecReturnData as String] = true
        var result: CFTypeRef?
        let code = SecItemCopyMatching(q as CFDictionary, &result)
        if code == errSecItemNotFound { return nil }
        guard code == errSecSuccess, let data = result as? Data else { throw Failure.storage }
        return data
    }

    private func fileURL(_ ref: Data) throws -> URL {
        guard ref.count == 69, ref.first == 1,
              let name = String(data: ref.suffix(36), encoding: .utf8), UUID(uuidString: name) != nil
        else { throw Failure.storage }
        let manager = FileManager.default
        var dir = try manager.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                  appropriateFor: nil, create: true).appendingPathComponent("PendingUploads", isDirectory: true)
        try manager.createDirectory(at: dir, withIntermediateDirectories: true)
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try dir.setResourceValues(flags)
        return dir.appendingPathComponent(name)
    }

    func read(_ kind: String) throws -> Record? {
        guard var data = try stored(kind) else { return nil }
        if data.first == 1 {
            let url = try fileURL(data)
            let key = SymmetricKey(data: data.dropFirst().prefix(32))
            let box = try AES.GCM.SealedBox(combined: Data(contentsOf: url))
            data = try AES.GCM.open(box, using: key, authenticating: Data((identifier + kind).utf8))
        }
        return try JSONSerialization.jsonObject(with: data) as? Record
    }

    func save(_ kind: String, _ value: Record?) throws {
        let old = kind.hasPrefix("workspace") ? try stored(kind) : nil
        let previous = old.flatMap { try? fileURL($0) }
        var next: URL?
        var committed = false
        defer {
            if let obsolete = committed ? previous : next { try? FileManager.default.removeItem(at: obsolete) }
        }
        var q = query(kind)
        guard let value else {
            cancelReminder(kind)
            let status = SecItemDelete(q as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.storage }
            committed = true
            return
        }
        if value["status"] as? String == "ok" { cancelReminder(kind) }
        var data = try JSONSerialization.data(withJSONObject: value, options: .withoutEscapingSlashes)
        if kind.hasPrefix("workspace"), data.count > 4096 {
            let key = SymmetricKey(size: .bits256)
            let ref = Data([1]) + key.withUnsafeBytes { Data($0) } + Data(UUID().uuidString.utf8)
            let url = try fileURL(ref)
            let box = try AES.GCM.seal(data, using: key, authenticating: Data((identifier + kind).utf8))
            guard let bytes = box.combined else { throw Failure.storage }
            next = url
            try bytes.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            data = ref
        }
        let attrs = [kSecValueData as String: data]
        let status = SecItemUpdate(q as CFDictionary, attrs as CFDictionary)
        if status == errSecSuccess { committed = true; return }
        guard status == errSecItemNotFound else { throw Failure.storage }
        q[kSecAttrAccessible as String] = kind == "session" ?
            kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly : kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        q[kSecValueData as String] = data
        guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else { throw Failure.storage }
        committed = true
    }

    private func cancelReminder(_ kind: String) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers:["draft."+kind])
        center.removeDeliveredNotifications(withIdentifiers:["draft."+kind])
    }

    private func remind(_ kind: String, _ expires: Double) {
        cancelReminder(kind)
        let content = UNMutableNotificationContent()
        content.title = "A saved draft expires within 24 hours"
        content.body = "Open Sync Center to review or sync your work."
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval:max(1,(expires-now)/1000-86400),repeats:false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier:"draft."+kind,content:content,trigger:trigger))
    }

    func expire() throws {
        if let session = try read("session"), let owner = session["owner"] as? String,
           let handle = session["draftSession"] as? String {
            try save("reauth",["owner":owner,"draftSession":handle])
        }
        try save("session",nil)
        try save("calendar",nil)
        runID = UUID()
        active.values.forEach { $0.cancel() }
        if processing { complete(false) }
        for kind in try storedKinds() {
            guard var job = try read(kind), (job["expires"] as? Double ?? 0)>now else {
                try save(kind,nil)
                continue
            }
            guard var body = job["body"] as? Record else { continue }
            body.removeValue(forKey:"token")
            job["body"] = body
            if job["status"] == nil { job["status"] = "auth" }
            try save(kind,job)
        }
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier:identifier)
    }

    private func schedule(delay: TimeInterval = 0) throws {
        guard registered else { throw Failure.invalid }
        guard try storedKinds().contains(where: { try (read($0)?["body"] as? Record)?["token"] != nil }) else {
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
            return
        }
        let request = BGProcessingTaskRequest(identifier: identifier)
        request.requiresNetworkConnectivity = true
        request.requiresExternalPower = false
        if delay > 0 { request.earliestBeginDate = Date(timeIntervalSinceNow: delay) }
        try BGTaskScheduler.shared.submit(request)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard shell?.allowsBridge(message) == true, let root = gateway,
              let text = message.body as? String, text.utf8.count < 12_000_000,
              var input = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? Record,
              text.utf8.count < 1_000_000 || ((input["kind"] as? String)?.hasPrefix("workspace") == true &&
                ["chat","homework","publishWork"].contains(((input["body"] as? Record)?["items"] as? [Record])?.first?["op"] as? String ?? "")) else {
            replyHandler("unavailable", nil)
            return
        }
        do {
            if let op=input["op"] as? String, ["queue","restore"].contains(op) {
                guard var body=input["body"] as? Record, let saved=try read("session"),
                      saved["persist"] as? Bool == true, saved["root"] as? String == root.absoluteString,
                      let owner=saved["owner"] as? String,
                      let scope=try JSONSerialization.jsonObject(with:Data(owner.utf8)) as? [Any],scope.count==5,
                      let school=scope[1] as? String,school==body["institutionId"] as? String,
                      let profile=scope[2] as? String,profile==body["profileId"] as? String,
                      let ref=body["token"] as? String, saved["session"] as? String == ref,
                      let token=saved["token"] as? String else { throw Failure.invalid }
                body["token"]=token
                input["body"]=body
            }
            replyHandler(try command(input, root), nil)
        }
        catch { replyHandler("unavailable", nil) }
    }

    func command(_ input: Record, _ root: URL) throws -> String {
        let op = input["op"] as? String
        if op == "switchCheck" {
            for kind in try storedKinds() {
                if let item = try read(kind), item["status"] as? String != "ok" {
                    if kind.hasPrefix("workspace"), (item["expires"] as? Double ?? 0) <= now { continue }
                    return "pending"
                }
            }
            return "ready"
        }
        if op == "clear" {
            try save("reauth",nil)
            try save("calendar",nil)
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
            for kind in try storedKinds() {
                active[kind]?.cancel()
                try save(kind, nil)
            }
            return "ok"
        }
        guard registered, let kind = input["kind"] as? String, kinds.contains(kind),
              let id = input["id"] as? String, UUID(uuidString: id) != nil else { throw Failure.invalid }
        let previous = try read(kind)
        let matches = previous?["id"] as? String == id
        if op == "status" { return matches ? (previous?["status"] as? String ?? "pending") : "missing" }
        if op == "review", kind != "attendance" {
            if matches, previous?["status"] == nil, let expiry = previous?["expires"] as? Double {
                active[kind]?.cancel()
                try save(kind,["id":id,"status":"blocked","expires":expiry])
            }
            return "ok"
        }
        if op == "cancel" {
            if matches {
                active[kind]?.cancel()
                try save(kind, nil)
                try schedule()
            }
            return "ok"
        }
        if kind.hasPrefix("workspace"), !matches, let old = previous, old["status"] as? String != "ok",
           (old["expires"] as? Double ?? 0) > now { return "occupied" }
        if op == "restore", let old = previous, matches || old["status"] as? String != "ok" { return "occupied" }
        guard op == "queue" || op == "restore", input["root"] as? String == root.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")),
              let body = input["body"] as? Record, body["token"] is String, body["profileId"] is String,
              let expires = input["expires"] as? Double, expires > now else {
            throw Failure.invalid
        }
        if kind == "attendance" {
            guard body["requestId"] as? String == id, body["expectedVersion"] is String else { throw Failure.invalid }
        } else if kind == "workflows" || kind.hasPrefix("workspace") {
            guard body["requestId"] as? String == id, let items = body["items"] as? [Record],
                  (1...100).contains(items.count) else { throw Failure.invalid }
        } else {
            guard body["kind"] as? String == kind, ["save","clear"].contains(body["action"] as? String ?? "") else {
                throw Failure.invalid
            }
        }
        let draft = ["homework","message"].contains(kind) && body["action"] as? String == "save"
        guard expires <= now + (draft ? 604_800_000 : 28_800_000) else { throw Failure.invalid }
        if matches, let status = previous?["status"] as? String, status != "auth" { return status }
        var item = input
        let deadline = matches ? min(expires,previous?["expires"] as? Double ?? expires) : expires
        guard deadline > now else { throw Failure.invalid }
        item["expires"] = deadline
        active[kind]?.cancel()
        try save(kind, item)
        if draft { remind(kind,deadline) } else { cancelReminder(kind) }
        try schedule()
        return "pending"
    }

    private var now: Double { Date().timeIntervalSince1970 * 1000 }

    func recover(_ done: @escaping (UIBackgroundFetchResult) -> Void) {
        guard !processing, gateway != nil, Date().timeIntervalSince(lastSignal) >= 300 else {
            done(.noData); return
        }
        do {
            guard try storedKinds().contains(where: { try (read($0)?["body"] as? Record)?["token"] != nil }) else {
                done(.noData); return
            }
        } catch { done(.failed); return }
        lastSignal = Date()
        signal = done
        refreshed = false
        changed = false
        runID = UUID()
        let attempt = runID
        try? schedule(delay: 300)
        DispatchQueue.main.asyncAfter(deadline: .now()+22) { [weak self] in
            guard let self, self.runID == attempt, self.signal != nil else { return }
            self.active.values.forEach { $0.cancel() }
            self.complete(false)
        }
        next()
    }

    private func run(_ task: BGTask) {
        guard !processing else { task.setTaskCompleted(success: false); return }
        changed = false
        refreshed = false
        runID = UUID()
        running = task
        task.expirationHandler = {
            Task { @MainActor in
                guard self.running === task else { return }
                self.active.values.forEach { $0.cancel() }
                self.complete(false)
            }
        }
        // Leave a retry scheduled in case the system terminates the process.
        try? schedule(delay: 300)
        next()
    }

    private func next() {
        guard let root = gateway, processing else { return }
        do {
            for kind in try storedKinds() where active[kind] == nil {
                guard let record = try read(kind), let body = record["body"] as? Record, body["token"] is String,
                      let id = record["id"] as? String else { continue }
                guard let expires = record["expires"] as? Double, expires > now,
                      record["root"] as? String == root.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")) else {
                    try save(kind, nil)
                    continue
                }
                let path = kind == "attendance" ? "attendance/sessions/upsert" :
                    ((kind == "workflows" || kind.hasPrefix("workspace")) ? "sync-telemetry/workflows" : "sync-telemetry/draft")
                var request = URLRequest(url: root.appendingPathComponent("v1/" + path))
                request.httpMethod = "POST"
                request.timeoutInterval = 25
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.httpBody = try JSONSerialization.data(withJSONObject: body, options: .withoutEscapingSlashes)
                let attempt = runID
                let job = session.dataTask(with: request) { [weak self] data, response, error in
                    let code = (response as? HTTPURLResponse)?.statusCode ?? 0
                    let result = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? Record }
                    let ok = result?["ok"] as? Bool == true
                    let transient = error != nil || code == 0 || code >= 500 || code == 408 || code == 429 || code == 401
                    Task { @MainActor in
                        guard let self, self.processing, self.runID == attempt else { return }
                        guard let current = try? self.read(kind), current["id"] as? String == id,
                              let currentBody = current["body"] as? Record,
                              currentBody["token"] as? String == body["token"] as? String else {
                            self.next()
                            return
                        }
                        if code == 401 || (code == 403 && result?["error"] as? String == "Profile unavailable") {
                            if !self.refreshed {
                                self.refreshed = true
                                if (try? await self.refresh(body,root,attempt)) == true, self.runID == attempt {
                                    self.active[kind] = nil
                                }
                            }
                        } else if !transient && (((200...299).contains(code) && ok) ||
                            ([400,403,409,413,422].contains(code) && result?["ok"] as? Bool == false)) {
                            let status = code == 409 ? "conflict" : ((200...299).contains(code) && ok ? "ok" : "blocked")
                            do {
                                try self.save(kind, ["id":id,"status":status,"expires":expires])
                                self.changed = true
                            } catch { self.complete(false); return }
                        }
                        self.next()
                    }
                }
                active[kind] = job
                job.resume()
                return
            }
            complete(true)
        } catch { complete(false) }
    }

    // Refresh credentials never leave the passcode-protected session item except
    // for this direct request to the configured gateway. Locked devices retry later.
    private func refresh(_ body: Record, _ root: URL, _ attempt: UUID) async throws -> Bool {
        guard !renewing, foregroundUntil < Date(), var saved = try read("session"),
              saved["root"] as? String == root.absoluteString, saved["persist"] as? Bool == true,
              let old = saved["token"] as? String, old == body["token"] as? String,
              let credential = saved["refreshToken"] as? String, !credential.isEmpty else { return false }
        renewing = true
        defer { renewing = false }
        var request = URLRequest(url:root.appendingPathComponent("v1/auth/refresh"))
        request.httpMethod = "POST"
        request.timeoutInterval = 15
        request.setValue("application/json",forHTTPHeaderField:"Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject:["refreshToken":credential])
        let (data,response) = try await session.data(for:request)
        if runID == attempt, processing, let status = (response as? HTTPURLResponse)?.statusCode,
           [401,403].contains(status), try read("session")?["refreshToken"] as? String == credential {
            saved.removeValue(forKey:"until")
            try save("session",saved)
            return false
        }
        guard runID == attempt, processing, (response as? HTTPURLResponse)?.statusCode == 200,
              let out = try JSONSerialization.jsonObject(with:data) as? Record,
              out["ok"] as? Bool == true,
              let profile = out["activeProfile"] as? Record,
              let tenant = profile["tenantId"] as? String, tenant == body["institutionId"] as? String,
              let user = profile["profileId"] as? String, user == body["profileId"] as? String,
              let token = out["token"] as? String, !token.isEmpty,
              let next = out["refreshToken"] as? String, !next.isEmpty,
              let expiry = out["expiresAt"] as? String,
              try read("session")?["refreshToken"] as? String == credential else { return false }
        let scope:[Any] = [root.absoluteString.trimmingCharacters(in:CharacterSet(charactersIn:"/"))] +
            ["tenantId","profileId","campusId","roleCode"].map{profile[$0] ?? NSNull()}
        let owner = String(decoding:try JSONSerialization.data(withJSONObject:scope,options:.withoutEscapingSlashes),as:UTF8.self)
        guard saved["owner"] as? String == owner, out["requiresPasswordChange"] as? Bool == false else {
            saved.removeValue(forKey:"until")
            try save("session",saved)
            return false
        }
        try OfflineAccess.issue(&saved,profile)
        saved["token"] = token
        saved["refreshToken"] = next
        saved["expiresAt"] = expiry
        try save("session",saved)
        for kind in try storedKinds() {
            guard var job = try read(kind), var payload = job["body"] as? Record,
                  payload["token"] as? String == old, payload["profileId"] as? String == user,
                  payload["institutionId"] as? String == tenant else { continue }
            payload["token"] = token
            job["body"] = payload
            try save(kind,job)
        }
        return true
    }

    private func complete(_ success: Bool) {
        runID = UUID()
        let done = signal
        signal = nil
        active.removeAll()
        let task = running
        running = nil
        try? schedule(delay: 300)
        task?.setTaskCompleted(success: success)
        done?(success ? (changed ? .newData : .noData) : .failed)
    }
}
