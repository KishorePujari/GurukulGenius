import SwiftUI
import WebKit
import CryptoKit

final class BundledWeb: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.bundleURL.appendingPathComponent("web", isDirectory: true)
    private lazy var hashes = (try? JSONDecoder().decode([String:String].self,
        from: Data(contentsOf: root.appendingPathComponent("integrity.json")))) ?? [:]

    private func read(_ path: String) throws -> Data {
        guard let expected = hashes[path], !path.contains(".."), !path.hasPrefix("/") else {
            throw URLError(.fileDoesNotExist)
        }
        let data = try Data(contentsOf: root.appendingPathComponent(path))
        guard SHA256.hash(data: data).map({ String(format:"%02x",$0) }).joined() == expected else {
            throw URLError(.cannotDecodeContentData)
        }
        return data
    }

    func page(_ url: URL) throws -> String {
        let path = url.lastPathComponent
        let file = path.isEmpty || path == "/" ? "index.html" : path
        guard file.hasSuffix(".html") else { throw URLError(.badURL) }
        let html = String(decoding: try read(file), as: UTF8.self)
        guard html.contains("<head>") else { throw URLError(.cannotParseResponse) }
        let policy = "script-src ggasset:; style-src ggasset: 'unsafe-inline'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
        return html.replacingOccurrences(of: "<head>", with: "<head><meta http-equiv=\"Content-Security-Policy\" content=\"\(policy)\">")
            .replacingOccurrences(of: #"(src|href)="(?:\./)?([\w/-]+\.(?:js|css|png|svg))""#,
                                  with: "$1=\"ggasset://bundle/$2\"", options: .regularExpression)
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        do {
            guard let url = task.request.url, url.host == "bundle", url.user == nil, url.port == nil,
                  let mime = ["css":"text/css","js":"application/javascript","png":"image/png","svg":"image/svg+xml"][url.pathExtension]
            else { throw URLError(.badURL) }
            let data = try read(String(url.path.dropFirst()))
            task.didReceive(URLResponse(url:url,mimeType:mime,expectedContentLength:data.count,textEncodingName:nil))
            task.didReceive(data)
            task.didFinish()
        } catch { task.didFailWithError(error) }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

struct WebViewContainer: UIViewRepresentable {
    let delegate: PushDelegate
    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(delegate.bundleWeb, forURLScheme:"ggasset")
        configuration.websiteDataStore = .default()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        configuration.userContentController.addScriptMessageHandler(delegate, contentWorld: .page, name: "ggSession")
        configuration.userContentController.addScriptMessageHandler(delegate, contentWorld: .page, name: "ggHttp")
        configuration.userContentController.addScriptMessageHandler(delegate, contentWorld: .page, name: "ggRecords")
        configuration.userContentController.addScriptMessageHandler(OfflineJobs.shared, contentWorld: .page, name: "ggOffline")
        configuration.applicationNameForUserAgent = "GurukulGeniusMobile"
        let webView = WKWebView(frame: .zero, configuration: configuration)
        if #available(iOS 16.4, *) { webView.isInspectable = false }
        webView.allowsBackForwardNavigationGestures = true
        delegate.attach(webView)
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
    }
}
