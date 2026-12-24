import SwiftUI
import WebKit

struct WebViewContainer: UIViewRepresentable {
    let delegate: PushDelegate
    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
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
