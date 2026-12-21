import BackgroundTasks
import Security
import WebKit

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class OfflineJobs: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = OfflineJobs()
    private let identifier = "com.evervictus.gurukulgenius.offline"
    private let kinds = ["attendance", "homework", "message"]
    private var gateway: URL?
    private var registered = false
    private var active: [String: URLSessionDataTask] = [:]
    private var running: BGTask?
    private var runID = UUID()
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

    func read(_ kind: String) throws -> Record? {
        var q = query(kind)
        q[kSecReturnData as String] = true
        var result: CFTypeRef?
        let code = SecItemCopyMatching(q as CFDictionary, &result)
        if code == errSecItemNotFound { return nil }
        guard code == errSecSuccess, let data = result as? Data else { throw Failure.storage }
        return try JSONSerialization.jsonObject(with: data) as? Record
    }

    func save(_ kind: String, _ value: Record?) throws {
        var q = query(kind)
        guard let value else {
            let status = SecItemDelete(q as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.storage }
            return
        }
        let data = try JSONSerialization.data(withJSONObject: value)
        let attrs = [kSecValueData as String: data]
        let status = SecItemUpdate(q as CFDictionary, attrs as CFDictionary)
        if status == errSecSuccess { return }
        guard status == errSecItemNotFound else { throw Failure.storage }
        q[kSecAttrAccessible as String] = kind == "session" ?
            kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly : kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        q[kSecValueData as String] = data
        guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else { throw Failure.storage }
    }

    private func schedule(delay: TimeInterval = 0) throws {
        guard registered else { throw Failure.invalid }
        guard try kinds.contains(where: { try read($0)?["body"] != nil }) else {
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
        guard message.frameInfo.isMainFrame, let root = gateway, let page = message.frameInfo.request.url,
              page.scheme == root.scheme, page.host == root.host, page.port == root.port,
              let text = message.body as? String, text.utf8.count < 1_000_000,
              let input = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? Record else {
            replyHandler("unavailable", nil)
            return
        }
        do { replyHandler(try command(input, root), nil) }
        catch { replyHandler("unavailable", nil) }
    }

    func command(_ input: Record, _ root: URL) throws -> String {
        let op = input["op"] as? String
        if op == "clear" {
            try save("calendar",nil)
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
            for kind in kinds {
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
        if op == "cancel" {
            if matches {
                active[kind]?.cancel()
                try save(kind, nil)
                try schedule()
            }
            return "ok"
        }
        guard op == "queue", input["root"] as? String == root.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")),
              let body = input["body"] as? Record, body["token"] is String, body["profileId"] is String,
              let expires = input["expires"] as? Double, expires > now, expires <= now + 28_800_000 else {
            throw Failure.invalid
        }
        if kind == "attendance" {
            guard body["requestId"] as? String == id, body["expectedVersion"] is String else { throw Failure.invalid }
        } else {
            guard body["kind"] as? String == kind, ["save","clear"].contains(body["action"] as? String ?? "") else {
                throw Failure.invalid
            }
        }
        if matches, let status = previous?["status"] as? String { return status }
        active[kind]?.cancel()
        try save(kind, input)
        try schedule()
        return "pending"
    }

    private var now: Double { Date().timeIntervalSince1970 * 1000 }

    private func run(_ task: BGTask) {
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
        guard let root = gateway, running != nil else { return }
        do {
            for kind in kinds where active[kind] == nil {
                guard let record = try read(kind), let body = record["body"] as? Record,
                      let id = record["id"] as? String else { continue }
                guard let expires = record["expires"] as? Double, expires > now,
                      record["root"] as? String == root.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/")) else {
                    try save(kind, nil)
                    continue
                }
                let path = kind == "attendance" ? "attendance/sessions/upsert" : "sync-telemetry/draft"
                var request = URLRequest(url: root.appendingPathComponent("v1/" + path))
                request.httpMethod = "POST"
                request.timeoutInterval = 25
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.httpBody = try JSONSerialization.data(withJSONObject: body)
                let attempt = runID
                let job = session.dataTask(with: request) { [weak self] data, response, error in
                    let code = (response as? HTTPURLResponse)?.statusCode ?? 0
                    let result = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? Record }
                    let ok = result?["ok"] as? Bool == true
                    let transient = error != nil || code == 0 || code >= 500 || code == 408 || code == 429 || code == 401
                    Task { @MainActor in
                        guard let self, self.running != nil, self.runID == attempt else { return }
                        if !transient, let current = try? self.read(kind), current["id"] as? String == id {
                            let status = code == 409 ? "conflict" : ((200...299).contains(code) && ok ? "ok" : "blocked")
                            try? self.save(kind, ["id":id,"status":status])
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

    private func complete(_ success: Bool) {
        active.removeAll()
        let task = running
        running = nil
        try? schedule(delay: 300)
        task?.setTaskCompleted(success: success)
    }
}
