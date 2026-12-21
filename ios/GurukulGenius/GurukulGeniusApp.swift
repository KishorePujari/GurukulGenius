import SwiftUI

@main
struct GurukulGeniusApp: App {
    @UIApplicationDelegateAdaptor(PushDelegate.self) private var delegate
    var body: some Scene {
        WindowGroup {
            SessionRoot(delegate: delegate)
        }
    }
}

private struct SessionRoot: View {
    @ObservedObject var delegate: PushDelegate
    @Environment(\.scenePhase) private var phase

    var body: some View {
            WebViewContainer(delegate: delegate)
                .allowsHitTesting(!delegate.locked && !delegate.loadFailed)
                .accessibilityHidden(delegate.locked || delegate.loadFailed)
                .onChange(of: phase) { value in
                    if value == .background { delegate.lock() }
                    if value == .active { delegate.unlock() }
                }
                .overlay {
                    if delegate.locked || phase != .active {
                        ZStack {
                            Color(uiColor: .systemBackground).ignoresSafeArea()
                            VStack(spacing: 16) {
                                Image(systemName: "lock.shield").font(.largeTitle)
                                Text("Gurukul Genius").font(.headline)
                                Button("Unlock", action: delegate.unlock).buttonStyle(.borderedProminent)
                            }
                        }
                    } else if delegate.loadFailed {
                        ZStack {
                            Color(uiColor: .systemBackground)
                            VStack(spacing: 16) {
                                Image(systemName: "wifi.exclamationmark").font(.largeTitle)
                                Text("Gurukul Genius offline").font(.headline)
                                Text(delegate.offlineSummary)
                                Text("Check your connection and try again.").foregroundStyle(.secondary)
                                Button("Try again", action: delegate.retry).buttonStyle(.borderedProminent)
                                Button("Sign out", action: delegate.signOut)
                            }
                            .multilineTextAlignment(.center)
                            .padding()
                        }
                    }
                }
    }
}
