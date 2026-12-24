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
    private var context: LAContext?
    private let store = OfflineJobs.shared
    private let bus = BusLocation()
    weak var browser: WKWebView?
    private var fcmToken: String?
    private var pendingPage: String?
    private var pendingThread: String?

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler done: @escaping (UIBackgroundFetchResult) -> Void) {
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

    func lock() {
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
        if (try? store.read("session")) == nil {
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
                if self.pendingPage != nil { self.openPendingPage() }
                else if self.browser?.url == nil || self.loadFailed { self.retry() }
                else { self.browser?.evaluateJavaScript("window.dispatchEvent(new Event('gg:unlocked'))") }
            }
        }
    }

    private func clearSession() throws {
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
        guard !locked, let browser, message.webView === browser, message.frameInfo.isMainFrame,
              Self.trustedPage(browser.url), Self.trustedPage(message.frameInfo.request.url) else { return false }
        let origin = message.frameInfo.securityOrigin
        return origin.protocol == Self.webRoot.scheme && origin.host == Self.webRoot.host &&
            (origin.port == (Self.webRoot.port ?? 443) || (origin.port == 0 && Self.webRoot.port == nil))
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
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
            case "save":
                store.foregroundUntil = .distantPast
                input["root"] = Self.webRoot.absoluteString
                let paused = try store.read("reauth")
                let resume = paused != nil && paused?["owner"] as? String == input["owner"] as? String &&
                    input["persist"] as? Bool == true && LAContext().canEvaluatePolicy(.deviceOwnerAuthentication,error:nil)
                if paused != nil && !resume { _ = try store.command(["op":"clear"],Self.webRoot) }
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
                try store.save("session",persist ? input : nil)
                try store.save("reauth",nil)
                temporary = persist ? nil : input
                if resume {
                    for kind in ["homework","message"] {
                        guard var job = try store.read(kind), job["status"] as? String == "auth",
                              var body = job["body"] as? [String:Any] else { continue }
                        body["token"] = input["token"]
                        job["body"] = body
                        job["op"] = "queue"
                        job.removeValue(forKey:"status")
                        _ = try? store.command(job,Self.webRoot)
                    }
                }
            case "read", "renew":
                if var record = try temporary ?? store.read("session"),
                   record["root"] as? String == Self.webRoot.absoluteString,
                   let session = input["session"] as? String, session == record["session"] as? String {
                    let field = input["op"] as? String == "read" ? "token" : "refreshToken"
                    if field == "token", temporary == nil, record["draftSession"] == nil, let owner = input["owner"] {
                        record["owner"] = owner
                        record["draftSession"] = session
                        try store.save("session",record)
                    }
                    result["draftSession"] = record["draftSession"]
                    result["expiresAt"] = record["expiresAt"]
                    if field == "refreshToken", store.renewing {
                        result["busy"] = true
                    } else if field == "refreshToken", let previous = input["previous"] as? String,
                              previous != record["token"] as? String {
                        result["token"] = record["token"]
                    } else {
                        if field == "refreshToken" { store.foregroundUntil = Date(timeIntervalSinceNow:30) }
                        result[field] = record[field]
                    }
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
        do {
            let names = ["config","session-sync","offline-work","offline-register","offline-workflows","offline-data","offline-reader"]
            let scripts = try names.map { name -> String in
                guard let path = Bundle.main.url(forResource: name, withExtension: "js") else { throw error }
                return try String(contentsOf: path, encoding: .utf8)
            }
            let nonce = UUID().uuidString.replacingOccurrences(of: "-", with: "")
            let html = """
            <!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-\(nonce)'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
            <style>:root{color-scheme:light dark}body{font:17px -apple-system;overflow-wrap:anywhere;padding:12px}button,select,input,summary{font:inherit;min-height:44px;margin:6px}label:not([hidden]){display:flex;align-items:center;justify-content:space-between}details{padding:12px;border-bottom:1px solid GrayText}</style>
            <body><script nonce="\(nonce)">window.GGShell={};</script>
            """
            browser?.loadHTMLString(html + scripts.map { "<script nonce='\(nonce)'>" + $0 + "</script>" }.joined(), baseURL: Self.webRoot)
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
