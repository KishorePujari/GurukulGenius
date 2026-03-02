package com.evervictus.gurukulgenius

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.concurrent.Executor

class MainActivity : AppCompatActivity() {
  private lateinit var webView: WebView
  private lateinit var swipeRefresh: SwipeRefreshLayout
  private lateinit var topProgress: LinearProgressIndicator
  private lateinit var mainExecutor: Executor

  private var biometricUnlocked = false
  private var pendingDeepLink: String? = null

  private val notificationPermissionLauncher = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { /* no-op */ }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_main)

    webView = findViewById(R.id.webView)
    swipeRefresh = findViewById(R.id.swipeRefresh)
    topProgress = findViewById(R.id.topProgress)
    mainExecutor = ContextCompat.getMainExecutor(this)

    PushNotificationHelper.createChannel(this)
    requestNotificationPermissionIfNeeded()
    setupFirebaseToken()

    configureWebView(webView.settings)

    webView.addJavascriptInterface(NativeBridge(), "GGNative")

    webView.webChromeClient = object : WebChromeClient() {
      override fun onProgressChanged(view: WebView?, newProgress: Int) {
        super.onProgressChanged(view, newProgress)
        topProgress.visibility = if (newProgress in 1..99) LinearProgressIndicator.VISIBLE else LinearProgressIndicator.GONE
        topProgress.progress = newProgress
      }

      override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
        return super.onConsoleMessage(consoleMessage)
      }
    }

    webView.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
        return false
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        swipeRefresh.isRefreshing = false
        syncNativeContextToWeb()
        consumePendingDeepLink()
      }
    }

    swipeRefresh.setOnRefreshListener { webView.reload() }

    if (savedInstanceState != null) {
      webView.restoreState(savedInstanceState)
    } else {
      webView.loadUrl(BuildConfig.WEB_BASE_URL)
    }

    pendingDeepLink = intent?.getStringExtra("deep_link")

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (webView.canGoBack()) webView.goBack() else finish()
      }
    })
  }

  override fun onResume() {
    super.onResume()
    if (shouldRequireBiometric()) {
      promptBiometricUnlock()
    } else {
      biometricUnlocked = true
      webView.alpha = 1f
    }
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    pendingDeepLink = intent.getStringExtra("deep_link")
    consumePendingDeepLink()
  }

  private fun shouldRequireBiometric(): Boolean {
    if (!DeviceStore.isBiometricEnabled(this)) return false
    val manager = BiometricManager.from(this)
    val canAuth = manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
    if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) return false

    val last = DeviceStore.getLastUnlockedAt(this)
    val timeoutMillis = 2 * 60 * 1000L
    return (System.currentTimeMillis() - last) > timeoutMillis
  }

  private fun promptBiometricUnlock() {
    webView.alpha = 0.18f
    val promptInfo = BiometricPrompt.PromptInfo.Builder()
      .setTitle("Unlock Gurukul Genius")
      .setSubtitle("Use biometric or device credential")
      .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
      .build()

    val biometricPrompt = BiometricPrompt(this, mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        super.onAuthenticationSucceeded(result)
        biometricUnlocked = true
        DeviceStore.setLastUnlockedAt(this@MainActivity, System.currentTimeMillis())
        webView.alpha = 1f
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        super.onAuthenticationError(errorCode, errString)
        if (errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON || errorCode == BiometricPrompt.ERROR_USER_CANCELED || errorCode == BiometricPrompt.ERROR_CANCELED) {
          finish()
        }
      }
    })

    biometricPrompt.authenticate(promptInfo)
  }

  private fun requestNotificationPermissionIfNeeded() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
  }

  private fun setupFirebaseToken() {
    try {
      var app = FirebaseApp.getApps(this).firstOrNull()
      if (app == null) app = FirebaseApp.initializeApp(this)
      if (app == null) return

      FirebaseMessaging.getInstance().token
        .addOnSuccessListener { token ->
          if (!token.isNullOrBlank()) {
            DeviceStore.savePushToken(this, token)
            syncNativeContextToWeb()
          }
        }
        .addOnFailureListener {
          // Keep silent when firebase config is missing/incomplete.
        }
    } catch (_: Throwable) {
      // Never block app launch for optional push setup.
    }
  }

  private fun consumePendingDeepLink() {
    val link = pendingDeepLink?.trim().orEmpty()
    if (link.isBlank()) return
    pendingDeepLink = null
    if (link.startsWith("http://") || link.startsWith("https://")) {
      webView.loadUrl(link)
      return
    }
    webView.loadUrl(resolveAppUrl(link))
  }

  private fun resolveAppUrl(link: String): String {
    val base = BuildConfig.WEB_BASE_URL.trim()
    if (base.startsWith("file:///android_asset/")) {
      val clean = link.removePrefix("/").trim()
      if (clean.isBlank()) return base
      return "file:///android_asset/web/$clean"
    }
    val safe = if (link.startsWith("/")) link else "/$link"
    return "${base.trimEnd('/')}$safe"
  }

  private fun syncNativeContextToWeb() {
    val token = escapeForJs(DeviceStore.getPushToken(this))
    val session = escapeForJs(DeviceStore.getSessionToken(this))
    val biometricEnabled = if (DeviceStore.isBiometricEnabled(this)) "true" else "false"
    val apiRoot = escapeForJs(BuildConfig.API_ROOT)

    val script = """
      (function(){
        try {
          localStorage.setItem('gg_api_root', '$apiRoot');
          localStorage.setItem('gg_native_push_token', '$token');
          localStorage.setItem('gg_native_session_token', '$session');
          localStorage.setItem('gg_native_biometric_enabled', '$biometricEnabled');
          window.dispatchEvent(new CustomEvent('gg:nativeContext', { detail: {
            apiRoot: '$apiRoot',
            pushToken: '$token',
            sessionToken: '$session',
            biometricEnabled: $biometricEnabled,
            platform: 'android'
          }}));
        } catch (e) {}
      })();
    """.trimIndent()

    webView.post {
      webView.evaluateJavascript(script, null)
    }
  }

  private fun configureWebView(settings: WebSettings) {
    settings.javaScriptEnabled = true
    settings.domStorageEnabled = true
    settings.databaseEnabled = true
    settings.allowFileAccess = true
    settings.allowContentAccess = true
    settings.allowFileAccessFromFileURLs = true
    settings.allowUniversalAccessFromFileURLs = true
    settings.loadsImagesAutomatically = true
    settings.setSupportZoom(false)
    settings.displayZoomControls = false
    settings.builtInZoomControls = false
    settings.useWideViewPort = true
    settings.loadWithOverviewMode = true
    settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
    settings.cacheMode = WebSettings.LOAD_DEFAULT

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      settings.safeBrowsingEnabled = true
    }

    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
  }

  override fun onSaveInstanceState(outState: Bundle) {
    webView.saveState(outState)
    super.onSaveInstanceState(outState)
  }

  override fun onDestroy() {
    webView.removeJavascriptInterface("GGNative")
    webView.destroy()
    super.onDestroy()
  }

  private fun escapeForJs(value: String): String {
    return value
      .replace("\\", "\\\\")
      .replace("'", "\\'")
      .replace("\n", "\\n")
      .replace("\r", "")
  }

  inner class NativeBridge {
    @JavascriptInterface
    fun ping(value: String): String = "android:$value"

    @JavascriptInterface
    fun getPushToken(): String = DeviceStore.getPushToken(this@MainActivity)

    @JavascriptInterface
    fun setSessionToken(token: String) {
      DeviceStore.saveSessionToken(this@MainActivity, token)
      syncNativeContextToWeb()
    }

    @JavascriptInterface
    fun getSessionToken(): String = DeviceStore.getSessionToken(this@MainActivity)

    @JavascriptInterface
    fun setBiometricEnabled(enabled: Boolean) {
      DeviceStore.setBiometricEnabled(this@MainActivity, enabled)
      syncNativeContextToWeb()
    }

    @JavascriptInterface
    fun isBiometricEnabled(): Boolean = DeviceStore.isBiometricEnabled(this@MainActivity)

    @JavascriptInterface
    fun promptBiometric(): Boolean {
      runOnUiThread { promptBiometricUnlock() }
      return true
    }
  }
}
