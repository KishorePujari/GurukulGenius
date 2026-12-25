import UIKit
import CoreLocation
import WebKit
import LocalAuthentication
import UserNotifications
#if canImport(FirebaseMessaging)
import FirebaseCore
import FirebaseMessaging
extension PushDelegate: MessagingDelegate {}
#endif

@MainActor
private final class BusLocation: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let gps = CLLocationManager()
    private let client = URLSession(configuration:.ephemeral,delegate:NoRedirect(),delegateQueue:nil)
    private var scope = [String:String]()
    private var token = ""
    private var last: CLLocation?
    private var nextAttempt = Date.distantPast
    private var upload: URLSessionDataTask?
    private var limit: Timer?
    private var deadline = Date.distantPast
    private var state = "Stopped"
    private var generation = UUID()

    func stop() {
        generation = UUID()
        gps.stopUpdatingLocation()
        gps.allowsBackgroundLocationUpdates = false
        upload?.cancel()
        upload = nil
        if !token.isEmpty {
            var body:[String:Any] = scope
            body["stop"] = true
            client.dataTask(with:makeRequest(body)).resume()
        }
        nextAttempt = .distantPast
        limit?.invalidate()
        limit = nil
        scope.removeAll()
        token = ""
        state = "Stopped"
        last = nil
    }

    func command(_ input:[String:Any], session:[String:Any]?) -> [String:Any]? {
        switch input["action"] as? String {
        case "stop": stop()
        case "start":
            guard scope.isEmpty, UIApplication.shared.applicationState == .active,
                  let saved = session, saved["root"] as? String == PushDelegate.webRoot.absoluteString,
                  let credential = input["credential"] as? String, credential.hasPrefix("trip_") else { return nil }
            var ids = [String:String]()
            for key in ["profileId","institutionId","campusId","route","trip"] {
                guard let value = input[key] as? String, UUID(uuidString:value) != nil else { return nil }
                ids[key] = value
            }
            scope = ids
            token = credential
            state = "Waiting for GPS"
            deadline = Date(timeIntervalSinceNow:7200)
            limit = Timer.scheduledTimer(withTimeInterval:7200,repeats:false) { [weak self] _ in
                Task { @MainActor in self?.stop() }
            }
            gps.delegate = self
            if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() }
            else { locationManagerDidChangeAuthorization(gps) }
        case "status": break
        default: return nil
        }
        return ["supported":true,"trip":scope["trip"] ?? "","state":state]
    }

    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager) {
        guard !scope.isEmpty else { return }
        switch gps.authorizationStatus {
        case .authorizedAlways,.authorizedWhenInUse:
            gps.activityType = .automotiveNavigation
            gps.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
            gps.pausesLocationUpdatesAutomatically = false
            gps.allowsBackgroundLocationUpdates = true
            gps.showsBackgroundLocationIndicator = true
            gps.startUpdatingLocation()
        case .notDetermined: break
        default: stop()
        }
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error) {
        if (error as? CLError)?.code == .denied { stop() }
    }
    func locationManager(_ manager:CLLocationManager,didUpdateLocations locations:[CLLocation]) {
        if Date() >= deadline { stop(); return }
        guard !scope.isEmpty, upload == nil, Date() >= nextAttempt, let fix = locations.last,
              (0...200).contains(fix.horizontalAccuracy), abs(fix.timestamp.timeIntervalSinceNow)<30 else { return }
        if let last {
            let moving = fix.distance(from:last)>max(20,fix.horizontalAccuracy)
            if fix.timestamp.timeIntervalSince(last.timestamp)<(moving ? 12 : 60) { return }
        }
        var body:[String:Any] = scope
        body["lat"] = fix.coordinate.latitude
        body["lng"] = fix.coordinate.longitude
        body["accuracy"] = fix.horizontalAccuracy
        let request = makeRequest(body)
        nextAttempt = Date(timeIntervalSinceNow:12)
        let id = generation
        upload = client.dataTask(with:request) { [weak self] _,response,_ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 503
            Task { @MainActor in
                guard let self, self.generation == id else { return }
                self.upload = nil
                if status == 200 { self.last = fix; self.state = "Sharing bus location" }
                else if status >= 500 || status == 429 { self.state = "Waiting for school service" }
                else { self.stop() }
            }
        }
        upload?.resume()
    }
    private func makeRequest(_ body:[String:Any]) -> URLRequest {
        var request = URLRequest(url:PushDelegate.webRoot.appendingPathComponent("v1/transport/position"))
        request.timeoutInterval = 12
        request.httpMethod = "POST"
        request.setValue("application/json",forHTTPHeaderField:"Content-Type")
        request.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")
        request.httpBody = try? JSONSerialization.data(withJSONObject:body)
        return request
    }
}

final class PushDelegate: NSObject, UIApplicationDelegate, ObservableObject,
                          UNUserNotificationCenterDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    static let webRoot: URL = {
        if let value = Bundle.main.object(forInfoDictionaryKey: "GGWebOrigin") as? String,
           let url = URL(string: value), url.scheme == "https", url.host != nil,
           url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
           url.path == "" || url.path == "/" { return url }
        #if DEBUG
        return URL(string: "http://localhost:8080")!
        #else
        preconditionFailure("Configure GGWebOrigin with the HTTPS web gateway origin")
        #endif
    }()

    @Published var loadFailed = false
    @Published var locked = true
    @Published var offlineSummary = ""
    private var authenticating = false
    private var temporary: [String:Any]?
    private var loginGrant: [String:Any]?
    private let records=OfflineDatabase()
    private let storage=DispatchQueue(label:"gg.offline.records")
    private var calls = [String:Task<Void,Never>]()
    private let transport: URLSession = {
        let config=URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies=false
        config.httpCookieStorage=nil
        config.urlCredentialStorage=nil
        config.urlCache=nil
        config.timeoutIntervalForRequest=40
        return URLSession(configuration:config,delegate:NoRedirect(),delegateQueue:nil)
    }()
    private var context: LAContext?
    private let store = OfflineJobs.shared
    private let bus = BusLocation()
    weak var browser: WKWebView?
    private var fcmToken: String?
    private var pendingPage: String?
    private var pendingThread: String?

    private var recentHints: [String] {
        let defaults = UserDefaults.standard
        if let recent = defaults.stringArray(forKey: "syncHints") { return recent }
        return Array((defaults.dictionary(forKey: "syncHints") as? [String:String] ?? [:]).values)
    }

    private func sendHints() {
        guard !locked, let browser, Self.trustedPage(browser.url) else { return }
        browser.callAsyncJavaScript("window.GGShell?.receiveHints?.(hints, 1)",
            arguments: ["hints": recentHints], in: nil, in: .page, completionHandler: nil)
    }

    private func recordHint(_ info: [AnyHashable:Any]) {
        guard let hint = info["gg_refresh"] as? String, hint.count <= 80,
              hint.range(of: #"^(homework|timetable|roster|notices|marks_entry|planning|transport|hostel|library|school_store):[a-f0-9]{32}:[a-f0-9]{32}$"#,
                         options: .regularExpression) != nil else { return }
        let key = hint.dropLast(32)
        let updated = recentHints.filter { !$0.hasPrefix(key) } + [hint]
        UserDefaults.standard.set(Array(updated.suffix(40)), forKey: "syncHints")
        sendHints()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async {
            self.recordHint(notification.request.content.userInfo)
            done([])
        }
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler done: @escaping (UIBackgroundFetchResult) -> Void) {
        recordHint(userInfo)
        guard userInfo["gg_sync"] as? String == "recover-v1" else { done(.noData); return }
        store.recover(done)
    }

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        OfflineJobs.shared.start(Self.webRoot)
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            #if canImport(FirebaseMessaging)
            if granted, Bundle.main.path(forResource:"GoogleService-Info",ofType:"plist") != nil {
                DispatchQueue.main.async { application.registerForRemoteNotifications() }
            }
            #endif
        }
        #if canImport(FirebaseMessaging)
        guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil else { return true }
        FirebaseApp.configure()
        Messaging.messaging().delegate = self
        #endif
        return true
    }

    #if canImport(FirebaseMessaging)
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        Messaging.messaging().apnsToken = token
        Messaging.messaging().token { [weak self] value, _ in
            DispatchQueue.main.async { self?.fcmToken = value; self?.sync() }
        }
    }

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken token: String?) {
        DispatchQueue.main.async { self.fcmToken = token; self.sync() }
    }
    #endif

    func attach(_ view: WKWebView) {
        browser = view
        store.shell = self
        view.navigationDelegate = self
        DispatchQueue.main.async { self.unlock() }
    }

    private var accessTimer: DispatchWorkItem?

    private func accessAllowed() -> Bool {
        do {
            guard let saved = try store.read("session") else { return true }
            return saved["root"] as? String == Self.webRoot.absoluteString && OfflineAccess.remaining(saved)>0
        } catch { return false }
    }

    private func checkAccess() -> Bool {
        accessTimer?.cancel()
        do {
            guard let saved = try store.read("session") else { return true }
            let remaining = OfflineAccess.remaining(saved)
            guard remaining > 0, saved["root"] as? String == Self.webRoot.absoluteString else {
                bus.stop()
                pendingPage = nil
                loginGrant = nil
                storage.async { [records] in records.close() }
                browser?.loadHTMLString("",baseURL:nil)
                try store.expire()
                browser?.load(URLRequest(url:URL(string:"/index.html?reason=offline-expired",relativeTo:Self.webRoot)!.absoluteURL))
                return false
            }
            let timer = DispatchWorkItem { [weak self] in
                guard let self, !self.locked else { return }
                _ = self.checkAccess()
            }
            accessTimer = timer
            DispatchQueue.main.asyncAfter(deadline:.now()+min(60,remaining/1000),execute:timer)
            return true
        } catch { locked = true; return false }
    }

    func lock() {
        accessTimer?.cancel()
        storage.async { [records] in records.close() }
        context?.invalidate()
        authenticating = false
        context = nil
        locked = true
        if temporary != nil {
            temporary = nil
            try? clearSession()
            browser?.loadHTMLString("", baseURL: nil)
        }
    }

    func unlock() {
        guard locked, !authenticating, browser != nil else { return }
        let check = LAContext()
        guard check.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else {
            try? clearSession()
            locked = false
            retry()
            return
        }
        let hasSession: Bool
        do { hasSession = try store.read("session") != nil } catch { return }
        if !hasSession {
            locked = false
            retry()
            return
        }
        authenticating = true
        context = check
        check.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock Gurukul Genius") { success, _ in
            DispatchQueue.main.async {
                guard self.context === check else { return }
                self.authenticating = false
                guard success else { return }
                self.locked = false
                guard self.checkAccess() else { return }
                if self.pendingPage != nil { self.openPendingPage() }
                else if self.browser?.url == nil || self.loadFailed { self.retry() }
                else {
                    self.sendHints()
                    self.browser?.evaluateJavaScript("window.dispatchEvent(new Event('gg:unlocked'))")
                }
            }
        }
    }

    private func clearSession() throws {
        storage.async { [records] in try? records.erase() }
        bus.stop()
        temporary = nil
        try store.save("session",nil)
        _ = try store.command(["op":"clear"],Self.webRoot)
    }

    func signOut() {
        do { try clearSession(); retry() } catch { locked = true }
    }

    func offline() {
        guard !locked else { return }
        offlineSummary = ""
        if (try? store.read("session")) != nil {
            let now = Date().timeIntervalSince1970 * 1000
            let count = ["attendance","homework","message","workflows"].filter { kind in
                guard let item = try? store.read(kind) else { return false }
                return (item["expires"] as? Double ?? 0) > now
            }.count
            offlineSummary = "Waiting for upload: " + String(count)
            if let summary = try? store.read("calendar"), (summary["expires"] as? Double ?? 0) > now {
                offlineSummary += "\nCached calendar events: " + String(summary["count"] as? Int ?? 0)
            }
        }
        loadFailed = true
    }

    private static func trustedPage(_ url: URL?) -> Bool {
        guard let url, url.scheme == webRoot.scheme, url.host == webRoot.host,
              url.port == webRoot.port, url.user == nil, url.password == nil,
              let path = URLComponents(url: url, resolvingAgainstBaseURL: true)?.percentEncodedPath else { return false }
        return path.isEmpty || path == "/" || path.range(of: #"^/[a-zA-Z0-9_-]+\.html$"#, options: .regularExpression) != nil
    }

    func allowsBridge(_ message: WKScriptMessage) -> Bool {
        guard !locked, accessAllowed(), let browser, message.webView === browser, message.frameInfo.isMainFrame,
              Self.trustedPage(browser.url), Self.trustedPage(message.frameInfo.request.url) else { return false }
        let origin = message.frameInfo.securityOrigin
        return origin.protocol == Self.webRoot.scheme && origin.host == Self.webRoot.host &&
            (origin.port == (Self.webRoot.port ?? 443) || (origin.port == 0 && Self.webRoot.port == nil))
    }

    private enum GatewayError: Error { case invalid }
    private func currentSession() throws -> [String:Any]? {
        guard let record=try temporary ?? store.read("session"),
              record["root"] as? String == Self.webRoot.absoluteString else { return nil }
        return record
    }
    private func httpReply(_ id:String,_ event:[String:Any]) {
        guard !locked, Self.trustedPage(browser?.url), calls[id] != nil else { return }
        browser?.callAsyncJavaScript("window.GGHttpReply?.(id,event)",arguments:["id":id,"event":event],
                                     in:nil,in:.page,completionHandler:nil)
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        loginGrant=nil
        for task in calls.values { task.cancel() }
        calls.removeAll()
    }

    private func sendHttp(_ input:[String:Any],_ id:String) async throws {
        let invalid=GatewayError.invalid
        guard !locked, let path=input["path"] as? String, path.utf8.count<=16384,
              let parts=URLComponents(string:path), parts.fragment==nil,
              parts.scheme==nil, parts.host==nil, parts.user==nil,
              parts.percentEncodedPath.range(of:#"^/v1/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*$"#,options:.regularExpression) != nil,
              parts.queryItems?.contains(where:{$0.name.lowercased()=="token"}) != true,
              let url=parts.url(relativeTo:Self.webRoot)?.absoluteURL,
              url.scheme==Self.webRoot.scheme, url.host==Self.webRoot.host, url.port==Self.webRoot.port,
              let method=input["method"] as? String, ["GET","POST","PATCH","PUT","DELETE"].contains(method),
              let ref=input["session"] as? String else { throw invalid }
        let route=parts.path
        guard !route.lowercased().hasPrefix("/v1/auth/") || route==route.lowercased() else {throw invalid}
        let login=["/v1/auth/login","/v1/auth/otp/verify","/v1/auth/demo/start"].contains(route)
        let refresh=route=="/v1/auth/refresh"
        let switching=route=="/v1/auth/profile/select"
        let saved=try currentSession()
        let before=saved?["session"] as? String
        func stillCurrent() throws -> Bool {
            let current=try currentSession()
            return !Task.isCancelled && current?["session"] as? String==before &&
                current?["owner"] as? String==saved?["owner"] as? String
        }
        var request=URLRequest(url:url)
        request.httpMethod=method
        var body=input["body"] as? [String:Any]
        if login {
            guard method=="POST",ref.isEmpty,body?["token"]==nil else { throw invalid }
            if route != "/v1/auth/demo/start" {
                var installation = try store.read("installation") ?? ["id":UUID().uuidString,"platform":"iOS"]
                try store.save("installation",installation)
                if let owner = try store.read("reauth")?["owner"] as? String,
                   let scope = try JSONSerialization.jsonObject(with:Data(owner.utf8)) as? [Any],
                   scope.count == 5,scope[0] as? String == Self.webRoot.absoluteString.trimmingCharacters(in:CharacterSet(charactersIn:"/")) {
                    installation["resumeProfile"] = scope[2]
                }
                body?["installation"] = installation
            }
        } else {
            guard before==ref, let token=saved?["token"] as? String else { throw invalid }
            if refresh {
                guard method=="POST", !store.renewing, store.foregroundUntil<Date(),
                      let credential=saved?["refreshToken"] as? String else { throw invalid }
                if saved?["expiresAt"] as? String != input["expiry"] as? String {
                    try rotated(id,ref,saved ?? [:]);return
                }
                store.foregroundUntil=Date(timeIntervalSinceNow:60)
                body=["refreshToken":credential]
            } else {
                request.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")
                if body?["token"] != nil {
                    guard body?["token"] as? String==ref else { throw invalid }
                    body?["token"]=token
                }
            }
        }
        defer { if refresh { store.foregroundUntil = .distantPast } }
        for (key,header) in ["app":"X-GG-App","rows":"X-GG-Rows"] {
            if let value=input[key] as? String,!value.isEmpty {
                guard value.utf8.count<=5000,value.utf8.allSatisfy({32...126 ~= $0}) else {throw invalid}
                request.setValue(value,forHTTPHeaderField:header)
            }
        }
        if let body {
            let data=try JSONSerialization.data(withJSONObject:body)
            guard method != "GET",data.count<=12*1024*1024 else {throw invalid}
            request.setValue("application/json",forHTTPHeaderField:"Content-Type")
            request.httpBody=data
        }
        let (bytes,response)=try await transport.bytes(for:request)
        guard let http=response as? HTTPURLResponse, !(300...399).contains(http.statusCode),
              try stillCurrent() else { throw invalid }
        let type=response.mimeType ?? "application/octet-stream"
        var event:[String:Any]=["status":http.statusCode,"type":type]
        if type=="text/event-stream", !login, !refresh {
            event["stream"]=true
            httpReply(id,event)
            var line=Data()
            for try await byte in bytes {
                line.append(byte)
                guard line.count<=65536 else {throw invalid}
                if byte != 10 {continue}
                guard !locked,!Task.isCancelled,
                      try stillCurrent() else {throw invalid}
                httpReply(id,["chunk":line.base64EncodedString()])
                line.removeAll(keepingCapacity:true)
            }
            httpReply(id,["done":true]);return
        }
        var data=Data()
        for try await byte in bytes {
            guard data.count<16*1024*1024 else {throw invalid}
            data.append(byte)
        }
        guard try stillCurrent() else {throw invalid}
        if (login || refresh || switching) && (200...299).contains(http.statusCode) {
            guard var grant=try JSONSerialization.jsonObject(with:data) as? [String:Any],
                  grant["ok"] as? Bool==true, let profile=grant["activeProfile"] as? [String:Any] else {throw invalid}
            let scope:[Any]=[Self.webRoot.absoluteString.trimmingCharacters(in:CharacterSet(charactersIn:"/"))] +
                ["tenantId","profileId","campusId","roleCode"].map{profile[$0] ?? NSNull()}
            let owner=String(decoding:try JSONSerialization.data(withJSONObject:scope,options:.withoutEscapingSlashes),as:UTF8.self)
            if switching {
                guard var current=try currentSession() else {throw invalid}
                current["owner"]=owner
                if temporary == nil { try OfflineAccess.issue(&current,profile) }
                if temporary != nil {temporary=current} else {try store.save("session",current)}
                _ = checkAccess()
            } else {
                guard let token=grant["token"] as? String, grant["refreshToken"] is String else {throw invalid}
                if refresh {
                    guard var next=saved,try currentSession()?["token"] as? String==next["token"] as? String else {throw invalid}
                    guard next["owner"] as? String==owner else {httpReply(id,["status":401]);return}
                    guard grant["requiresPasswordChange"] as? Bool == false else {httpReply(id,["status":401]);return}
                    try OfflineAccess.issue(&next,profile)
                    for field in ["token","refreshToken","expiresAt"] { next[field]=grant[field] }
                    if temporary != nil {temporary=next} else {try store.save("session",next)}
                    for kind in ["attendance","homework","message","workflows"] {
                        guard var job=try? store.read(kind),var payload=job["body"] as? [String:Any],
                              payload["token"] as? String==saved?["token"] as? String else {continue}
                        payload["token"]=token
                        job["body"]=payload
                        try store.save(kind,job)
                    }
                    try rotated(id,ref,grant);return
                }
                let ticket=UUID().uuidString
                loginGrant=grant
                loginGrant?["ref"]=ticket
                loginGrant?["owner"]=owner
                loginGrant?["persist"]=grant["isDemo"] as? Bool != true && grant["requiresPasswordChange"] as? Bool != true
                grant["token"]=ticket
                grant.removeValue(forKey:"refreshToken")
                grant.removeValue(forKey:"sessionId")
                data=try JSONSerialization.data(withJSONObject:grant)
            }
        } else if login || refresh {
            data=Data(#"{"ok":false,"error":"Sign in unsuccessful"}"#.utf8)
        }
        event["base64"]=data.base64EncodedString()
        httpReply(id,event)
    }
    private func rotated(_ id:String,_ ref:String,_ grant:[String:Any]) throws {
        guard let expiry=grant["expiresAt"] as? String else {throw GatewayError.invalid}
        let out:[String:Any]=["token":ref,"expiresAt":expiry,"rotated":true,"ok":true,
                              "requiresPasswordChange":grant["requiresPasswordChange"] as? Bool ?? false]
        httpReply(id,["status":200,"text":String(decoding:try JSONSerialization.data(withJSONObject:out),as:UTF8.self)])
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        if message.name=="ggRecords" {
            guard allowsBridge(message),temporary==nil,let text=message.body as? String,text.utf8.count<=4000000,
                  let input=try? JSONSerialization.jsonObject(with:Data(text.utf8)) as? [String:Any],
                  let saved=try? currentSession() else {replyHandler(nil,"Storage unavailable");return}
            storage.async { [records] in
                let value=try? records.run(input,saved:saved)
                DispatchQueue.main.async {
                    guard self.allowsBridge(message),let current=try? self.currentSession(),
                          current["session"] as? String==saved["session"] as? String,
                          current["owner"] as? String==saved["owner"] as? String,
                          let value else {replyHandler(nil,"Storage unavailable");return}
                    replyHandler(value,nil)
                }
            }
            return
        }
        if message.name=="ggHttp" {
            guard allowsBridge(message), let text=message.body as? String, text.utf8.count<=13_000_000,
                  let input=try? JSONSerialization.jsonObject(with:Data(text.utf8)) as? [String:Any],
                  let id=input["id"] as? String, UUID(uuidString:id) != nil else {
                replyHandler(nil,"Invalid request"); return
            }
            if input["cancel"] as? Bool == true {
                calls[id]?.cancel()
            } else {
                guard calls.count<32, calls[id]==nil else { replyHandler(nil,"Busy");return }
                calls[id]=Task {
                    defer { self.calls[id]=nil }
                    do { try await self.sendHttp(input,id) }
                    catch { self.httpReply(id,["error":true]) }
                }
            }
            replyHandler("ok",nil)
            return
        }
        guard allowsBridge(message), let url = message.frameInfo.request.url,
              let text = message.body as? String, text.utf8.count < 16384,
              var input = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String:Any] else {
            replyHandler(nil,"Session locked")
            return
        }
        do {
            var result = [String:Any]()
            switch input["op"] as? String {
            case "compatibility":
                result = ["platform":"ios","maker":"apple",
                          "appId":Bundle.main.bundleIdentifier ?? "",
                          "os":ProcessInfo.processInfo.operatingSystemVersion.majorVersion,
                          "build":Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0]
            case "tripLocation":
                guard url.lastPathComponent == "transport.html",
                      let status = bus.command(input,session:try store.read("session")) else {
                    replyHandler(nil,"Trip sharing unavailable")
                    return
                }
                result = status
            case "deviceHealth", "deviceSettings":
                guard url.lastPathComponent == "sync_center.html" ||
                      (url.lastPathComponent == "dashboard.html" && input["op"] as? String == "deviceHealth") else {
                    replyHandler(nil,"Open Sync Center first")
                    return
                }
                if input["op"] as? String == "deviceSettings" {
                    guard let target = input["target"] as? String, ["alerts","background"].contains(target),
                          let settings = URL(string: UIApplication.openSettingsURLString) else {
                        replyHandler(nil,"Unknown setting")
                        return
                    }
                    UIApplication.shared.open(settings, options: [:]) { opened in
                        replyHandler(opened ? #"{"ok":true}"# : nil, opened ? nil : "Settings unavailable")
                    }
                    return
                }
                Task { @MainActor in
                    let settings = await UNUserNotificationCenter.current().notificationSettings()
                    guard !self.locked else { replyHandler(nil,"Session locked"); return }
                    let alerts: String
                    switch settings.authorizationStatus {
                    case .authorized, .ephemeral: alerts = settings.alertSetting == .enabled ? "on" : "quiet"
                    case .provisional: alerts = "quiet"
                    case .notDetermined: alerts = "unrequested"
                    case .denied: alerts = "off"
                    @unknown default: alerts = "unknown"
                    }
                    let refresh = UIApplication.shared.backgroundRefreshStatus
                    let context = LAContext()
                    var biometricError: NSError?
                    _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,error:&biometricError)
                    let state: [String:Any] = [
                        "platform":"ios", "alerts":alerts,
                        "maker":"apple", "os":ProcessInfo.processInfo.operatingSystemVersion.majorVersion,
                        "build":Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0,
                        "camera":UIImagePickerController.isSourceTypeAvailable(.camera),
                        "biometrics":biometricError?.code != LAError.biometryNotAvailable.rawValue,
                        "background":refresh == .available ? "available" : refresh == .restricted ? "restricted" : "off",
                        "lowPower":ProcessInfo.processInfo.isLowPowerModeEnabled
                    ]
                    do {
                        let data = try JSONSerialization.data(withJSONObject: state)
                        replyHandler(String(decoding:data, as:UTF8.self),nil)
                    } catch { replyHandler(nil,"Settings unavailable") }
                }
                return
            case "recovery":
                result["pending"] = try store.read("reauth") != nil
            case "save":
                guard let grant=loginGrant, let ref=grant["ref"] as? String, input["token"] as? String==ref,
                      let session=input["session"] as? String, UUID(uuidString:session) != nil,
                      input["previous"]==nil else { replyHandler(nil,"No login");return }
                loginGrant=nil
                for key in ["token","refreshToken","persist","owner","expiresAt"] { input[key]=grant[key] }
                input.removeValue(forKey:"draftSession")
                store.foregroundUntil = .distantPast
                input["root"] = Self.webRoot.absoluteString
                let paused = try store.read("reauth")
                let resume = paused != nil && paused?["owner"] as? String == input["owner"] as? String &&
                    input["persist"] as? Bool == true && LAContext().canEvaluatePolicy(.deviceOwnerAuthentication,error:nil)
                if paused != nil && !resume { _ = try store.command(["op":"clear"],Self.webRoot) }
                if !resume { storage.async { [records] in try? records.erase() } }
                input["draftSession"] = resume ? paused?["draftSession"] : (input["draftSession"] ?? input["session"])
                result["draftSession"] = input["draftSession"]
                if let old = input.removeValue(forKey: "previous") as? String {
                    for kind in ["attendance","homework","message","workflows"] {
                        guard var job = try? store.read(kind), var body = job["body"] as? [String:Any],
                              body["token"] as? String == old else { continue }
                        body["token"] = input["token"]
                        job["body"] = body
                        _ = try? store.command(job,Self.webRoot)
                    }
                }
                let persist = input["persist"] as? Bool == true &&
                    LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
                if persist {
                    guard let profile=grant["activeProfile"] as? [String:Any] else {throw GatewayError.invalid}
                    try OfflineAccess.issue(&input,profile)
                }
                try store.save("session",persist ? input : nil)
                _ = checkAccess()
                try store.save("reauth",nil)
                temporary = persist ? nil : input
                if resume {
                    for kind in ["attendance","homework","message","workflows"] {
                        guard var job = try store.read(kind), job["status"] as? String == "auth",
                              let profile = grant["activeProfile"] as? [String:Any],
                              (job["expires"] as? Double ?? 0)>Date().timeIntervalSince1970*1000,
                              var body = job["body"] as? [String:Any],
                              body["institutionId"] as? String == profile["tenantId"] as? String,
                              body["profileId"] as? String == profile["profileId"] as? String else { continue }
                        body["token"] = input["token"]
                        job["body"] = body
                        job["op"] = "queue"
                        job.removeValue(forKey:"status")
                        _ = try? store.command(job,Self.webRoot)
                    }
                }
            case "read":
                if let record = try temporary ?? store.read("session"),
                   temporary != nil || record["owner"] as? String == input["owner"] as? String,
                   record["root"] as? String == Self.webRoot.absoluteString,
                   let session = input["session"] as? String, session == record["session"] as? String {
                    result["draftSession"] = record["draftSession"]
                    result["expiresAt"] = record["expiresAt"]
                    result["token"] = session
                }
            case "expire":
                bus.stop()
                temporary = nil
                try store.expire()
            case "end": try clearSession()
            case "offline": offline()
            case "calendar": if temporary == nil { try store.save("calendar",input) }
            default: break
            }
            replyHandler(String(decoding: try JSONSerialization.data(withJSONObject: result), as: UTF8.self),nil)
        } catch { replyHandler(nil,"Secure session unavailable") }
    }

    func retry() {
        loadFailed = false
        browser?.load(URLRequest(url: Self.webRoot))
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if !locked, Self.trustedPage(webView.url), navigationAction.navigationType == .linkActivated, navigationAction.sourceFrame.isMainFrame,
           let url = navigationAction.request.url, url.scheme == "https", url.port == nil, url.user == nil,
           (["rzp.io", "rzp.ly", "razorpay.com"].contains(url.host ?? "") ||
            url.absoluteString.range(of: #"^https://apps\.apple\.com/app/id[1-9][0-9]{4,17}$"#, options: .regularExpression) != nil) {
            decisionHandler(.cancel)
            UIApplication.shared.open(url)
            return
        }
        guard navigationAction.targetFrame?.isMainFrame == true, let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(Self.trustedPage(url) || url.absoluteString == "about:blank" ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let response = navigationResponse.response
        if navigationResponse.isForMainFrame, let http = response as? HTTPURLResponse,
           (500...599).contains(http.statusCode), let url = http.url, Self.trustedPage(url) {
            decisionHandler(.cancel)
            loadPrepared(url)
            return
        }
        let valid = navigationResponse.isForMainFrame && (response.url?.absoluteString == "about:blank" ||
            (Self.trustedPage(response.url) && response.mimeType == "text/html"))
        decisionHandler(valid ? .allow : .cancel)
    }

    private func showSavedData(_ error: Error) {
        let e = error as NSError
        guard !locked, e.domain == NSURLErrorDomain,
              [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut,
               NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost].contains(e.code),
              (try? store.read("session")) != nil else { offline(); return }
        loadPrepared(e.userInfo[NSURLErrorFailingURLErrorKey] as? URL)
    }

    private func loadPrepared(_ failed: URL?) {
        guard !locked, (try? store.read("session")) != nil else { offline(); return }
        do {
            let routes = ["/attendance_take.html":"attendance_take","/homework_parent.html":"homework_parent",
                          "/attendance_parent.html":"attendance_parent",
                          "/manage_homework.html":"manage_homework","/notice_board.html":"notice_board","/timetable.html":"timetable"]
            guard failed == nil || Self.trustedPage(failed) else { offline(); return }
            let prepared = ["marks_entry.html","academic_planning.html","manage_library.html","transport.html","hostel.html","school_store.html","facilities.html","support.html","fixed_assets.html","governance.html","accreditation.html"]
            let page = failed?.lastPathComponent ?? ""
            let route = prepared.contains(page) ? page : ""
            let screen = routes[failed?.path ?? ""] ?? "offline-reader"
            let styles = try ["styles","timetable"].map { name -> String in
                guard let path = Bundle.main.url(forResource: name, withExtension: "css") else { throw CocoaError(.fileNoSuchFile) }
                return "<style>" + (try String(contentsOf: path, encoding: .utf8)) + "</style>"
            }.joined()
            let names = ["config","shell","session-sync","offline-work","offline-register","offline-workflows","offline-data","attendance_common"] + (["homework_parent","notice_board"].contains(screen) ? ["offline-pdf"] : []) + [screen]
            let scripts = try names.map { name -> String in
                guard let path = Bundle.main.url(forResource: name, withExtension: "js") else { throw CocoaError(.fileNoSuchFile) }
                return try String(contentsOf: path, encoding: .utf8)
            }
            let nonce = UUID().uuidString.replacingOccurrences(of: "-", with: "")
            let html = """
            <!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; script-src 'nonce-\(nonce)'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
            \(styles)<body data-schedule="\(screen)" data-title="My Timetable"><script nonce="\(nonce)">window.GGBundledScreen=true;window.GGPreparedRoute='\(route)';</script>
            """
            let fallback = prepared.contains(page) ? Self.webRoot.appendingPathComponent(page) : Self.webRoot
            let base = screen == "offline-reader" ? fallback : Self.webRoot.appendingPathComponent(screen + ".html")
            browser?.loadHTMLString(html + scripts.map { "<script nonce='\(nonce)'>" + $0 + "</script>" }.joined(), baseURL: base)
        } catch { offline() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showSavedData(error) }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { offline() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadFailed = true }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { sync() }

    private func sync() {
        guard !locked, let browser, Self.trustedPage(browser.url) else { return }
        sendHints()
        let arguments = ["token": fcmToken ?? "", "thread": pendingThread ?? "",
                         "origin": Self.webRoot.absoluteString]
        browser.callAsyncJavaScript("""
            if (location.origin !== new URL(origin).origin ||
                new URL(window.GG_CONFIG.API_ROOT).origin !== location.origin) return false;
            if (token) {
              window.GGNative = {getPushToken: () => token, platform:'IOS', supportsSyncRecovery: () => true};
              window.dispatchEvent(new Event('gg:nativeContext'));
            }
            if (thread && window.GGShell) {
              const tap = JSON.stringify({threadId:thread,openedAt:Date.now()});
              const bridge = window.GGNative || (window.GGNative = {platform:'IOS'});
              bridge.getPendingNotificationOpen = () => tap;
              bridge.clearPendingNotificationOpen = () => { delete bridge.getPendingNotificationOpen; };
              window.dispatchEvent(new Event('gg:nativeNotificationOpen'));
            }
            return true;
            """, arguments: arguments, in: nil, in: .page) { [weak self] result in
                if case .success(let value) = result, value as? Bool == true,
                   self?.pendingThread == arguments["thread"] { self?.pendingThread = nil }
            }
    }

    private func openPendingPage() {
        guard !locked, let browser, let page = pendingPage,
              let url = URL(string: page, relativeTo: Self.webRoot), Self.trustedPage(url) else { return }
        pendingPage = nil
        browser.load(URLRequest(url: url))
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        recordHint(info)
        let link = info["deep_link"] as? String ?? ""
        let thread = info["threadId"] as? String
        DispatchQueue.main.async {
            let valid = ["transport.html","notice_board.html","circulars_feed.html","homework_parent.html","fees_collections.html"].contains(link)
                || link.range(of: #"^homework_detail\.html\?id=[0-9a-fA-F-]{36}$"#, options: .regularExpression) != nil
            self.pendingPage = response.notification.request.identifier.hasPrefix("draft.") ?
                "sync_center.html" : (valid ? link : "notifications_communication.html")
            self.pendingThread = thread
            self.openPendingPage()
            done()
        }
    }
}
