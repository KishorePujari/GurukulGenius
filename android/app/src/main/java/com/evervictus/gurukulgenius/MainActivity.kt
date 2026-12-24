package com.evervictus.gurukulgenius

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.ConsoleMessage
import android.webkit.GeolocationPermissions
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
import org.json.JSONObject
import java.util.concurrent.Executor

class MainActivity : AppCompatActivity() {
  private lateinit var webView: WebView
  private lateinit var swipeRefresh: SwipeRefreshLayout
  private lateinit var topProgress: LinearProgressIndicator
  private lateinit var mainExecutor: Executor

  private var biometricUnlocked = false
  private var prompting = false
  private var started = false
  private var clearBackStack = false
  private var temporary: JSONObject? = null
  private var offlineDialog: androidx.appcompat.app.AlertDialog? = null
  private lateinit var phoneSettings: PhoneSettings
  private var locationDialog: androidx.appcompat.app.AlertDialog? = null
  private val secure get() = getSystemService(android.app.KeyguardManager::class.java).isDeviceSecure
  private val vault by lazy { DeviceStore.prefs(this) }
  private val sessionKey = OfflineJob.SESSION
  private val authenticators get() = (if (Build.VERSION.SDK_INT >= 30)
    BiometricManager.Authenticators.BIOMETRIC_STRONG else BiometricManager.Authenticators.BIOMETRIC_WEAK) or
    BiometricManager.Authenticators.DEVICE_CREDENTIAL
  private var pendingDeepLink: String? = null
  private var locationRequest: Pair<String, GeolocationPermissions.Callback>? = null
  private fun transportOrigin(origin: String): Boolean {
    val page = webView.url ?: return false
    if (!biometricUnlocked || !trusted(page) || android.net.Uri.parse(page).lastPathSegment != "transport.html") return false
    return trusted(origin)
  }
  private val locationLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
    val request = locationRequest
    locationRequest = null
    request?.let { (origin, callback) ->
      callback.invoke(origin, transportOrigin(origin) && grants.values.any { it }, false)
    }
  }

  private val notificationPermissionLauncher = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { if (biometricUnlocked) phoneSettings.refresh() }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_main)
    phoneSettings = PhoneSettings(this) {
      if (Build.VERSION.SDK_INT >= 33) notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    webView = findViewById(R.id.webView)
    swipeRefresh = findViewById(R.id.swipeRefresh)
    topProgress = findViewById(R.id.topProgress)
    mainExecutor = ContextCompat.getMainExecutor(this)

    PushNotificationHelper.createChannel(this)
    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
    swipeRefresh.visibility = android.view.View.INVISIBLE
    vault.edit().remove("session_token").apply()
    OfflineJob.watchConnectivity(applicationContext)
    setupFirebaseToken()

    configureWebView(webView.settings)


    webView.webChromeClient = object : WebChromeClient() {
      override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
        if (!transportOrigin(origin) || locationRequest != null) {
          callback.invoke(origin, false, false)
        } else if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
          callback.invoke(origin, true, false)
        } else {
          locationRequest = origin to callback
          explainLocation()
        }
      }

      override fun onGeolocationPermissionsHidePrompt() {
        locationDialog?.dismiss()
        locationRequest = null
      }

      override fun onJsPrompt(view: WebView, url: String, message: String, defaultValue: String?,
                              result: android.webkit.JsPromptResult): Boolean {
        if (message in setOf("gg:session","gg:device","gg:offline") &&
            (!biometricUnlocked || !trusted(url) || !trusted(view.url) ||
             (defaultValue?.length ?: 0) > 1000000)) {
          result.confirm(if (message=="gg:device") "" else "unavailable")
          return true
        }
        if (message == "gg:device") {
          result.confirm(when (defaultValue) {
            "gateway" -> BuildConfig.API_ROOT.trimEnd('/')
            "push" -> DeviceStore.getPushToken(this@MainActivity)
            "pending" -> DeviceStore.getPendingNotificationOpen(this@MainActivity)
            "clearPending" -> { DeviceStore.clearPendingNotificationOpen(this@MainActivity); "" }
            else -> ""
          })
          return true
        }
        if (message == "gg:session") {
          val reply = if (trusted(url) && trusted(view.url) && biometricUnlocked) runCatching {
            sessionCommand(JSONObject(defaultValue ?: "")).toString()
          }.getOrNull() else null
          result.confirm(reply ?: "unavailable")
          return true
        }
        if (message != "gg:offline") return false
        val reply = if (trusted(url) && trusted(view.url)) runCatching {
          val command = JSONObject(defaultValue ?: "")
          val visibleSave = command.remove("userSave") == true && command.optString("op") == "queue" &&
            biometricUnlocked && lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)
          OfflineJob.command(applicationContext,command).also {
            if (visibleSave && it == "pending") SaveSyncService.start(this@MainActivity)
          }
        }.onFailure { OfflineJob.trace("bridge rejected: " + it.javaClass.simpleName) }.getOrNull()
        else null.also { OfflineJob.trace("bridge origin rejected") }
        result.confirm(reply ?: "unavailable")
        return true
      }

      override fun onProgressChanged(view: WebView?, newProgress: Int) {
        super.onProgressChanged(view, newProgress)
        topProgress.visibility = if (newProgress in 1..99) LinearProgressIndicator.VISIBLE else LinearProgressIndicator.GONE
        topProgress.progress = newProgress
      }

      override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
        val event = consoleMessage.message()
        if (event in setOf("GGSync:private-save","GGSync:scope-mismatch",
            "GGSync:handoff-unconfirmed","GGSync:draft-operation-failed")) {
          OfflineJob.trace(event)
          return true
        }
        return !BuildConfig.DEBUG || super.onConsoleMessage(consoleMessage)
      }
    }

    webView.webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): android.webkit.WebResourceResponse? {
        val uri=request.url
        if (request.isForMainFrame && !trusted(uri.toString()))
          return android.webkit.WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),null)
        if (BuildConfig.DEBUG && BuildConfig.WEB_BASE_URL=="http://localhost:8080/index.html" &&
            uri.scheme=="http" && uri.authority=="localhost:8080") return localAsset(uri)
        return null
      }
      override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
        if (request != null && request.isForMainFrame && request.hasGesture() && trusted(view?.url) &&
            request.url.toString() == "https://play.google.com/store/apps/details?id=" + packageName) {
          runCatching { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, request.url)) }
          return true
        }
        if (request != null && request.isForMainFrame && request.hasGesture() && trusted(view?.url) &&
            request.url.scheme == "https" && request.url.authority in setOf("rzp.io", "rzp.ly", "razorpay.com")) {
          runCatching { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, request.url)) }
          return true
        }
        return request == null || !request.isForMainFrame || !trusted(request.url.toString())
      }

      override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
        if (!request.isForMainFrame || !biometricUnlocked) return
        if (!BuildConfig.WEB_BASE_URL.startsWith("https://") || !trusted(request.url.toString()) ||
            error.errorCode !in setOf(ERROR_CONNECT, ERROR_HOST_LOOKUP, ERROR_TIMEOUT, ERROR_IO)) {
          showOffline()
          return
        }
        runCatching {
          val nonce = java.util.UUID.randomUUID().toString().replace("-", "")
          val scripts = listOf("config","session-sync","offline-work","offline-register","offline-workflows","offline-data","offline-reader")
            .joinToString("") { name ->
              val text = assets.open("web/$name.js").bufferedReader().use { it.readText() }
              "<script nonce='$nonce'>$text</script>"
            }
          val html = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-$nonce'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
            <style>:root{color-scheme:light dark}body{font:17px sans-serif;overflow-wrap:anywhere;padding:12px}button,select,input,summary{font:inherit;min-height:44px;margin:6px}label:not([hidden]){display:flex;align-items:center;justify-content:space-between}details{padding:12px;border-bottom:1px solid GrayText}</style>
            <body><script nonce="$nonce">window.GGShell={};</script>"""
          webView.loadDataWithBaseURL(BuildConfig.WEB_BASE_URL,html+scripts,"text/html","UTF-8",null)
        }.onFailure { showOffline() }
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        if (clearBackStack && trusted(url)) {
          webView.clearHistory()
          clearBackStack = false
        }
        swipeRefresh.isRefreshing = false
        syncNativeContextToWeb()
        consumePendingDeepLink()
      }
    }

    swipeRefresh.setOnRefreshListener { webView.reload() }



    captureNotificationOpen(intent)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (biometricUnlocked && webView.canGoBack()) webView.goBack() else finish()
      }
    })
  }

  override fun onResume() {
    super.onResume()
    if (prompting) return
    if (!secure && vault.contains(sessionKey)) {
      clearSession()
      started = false
    }
    if (!biometricUnlocked && secure && (vault.contains(sessionKey) || temporary != null)) promptBiometricUnlock()
    else unlock()
  }

  override fun onStop() {
    super.onStop()
    biometricUnlocked = false
    phoneSettings.stop()
    locationDialog?.cancel()
    swipeRefresh.visibility = android.view.View.INVISIBLE
    offlineDialog?.dismiss()
    if (!secure && temporary != null) {
      clearSession()
      started = false
    }
  }

  private fun unlock() {
    if (!biometricUnlocked) OfflineJob.resumePending(applicationContext)
    biometricUnlocked = true
    if (!started) {
      started = true
      webView.loadUrl(BuildConfig.WEB_BASE_URL)
    } else {
      consumePendingDeepLink()
      webView.evaluateJavascript("window.dispatchEvent(new Event('gg:unlocked'))",null)
    }
    swipeRefresh.visibility = android.view.View.VISIBLE
    phoneSettings.refresh()
  }

  private var requestedTrip: String? = null
  private val tripPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
    val scope=requestedTrip
    requestedTrip=null
    if(scope!=null && biometricUnlocked && android.net.Uri.parse(webView.url).lastPathSegment=="transport.html" &&
      it[android.Manifest.permission.ACCESS_FINE_LOCATION]==true)
      runCatching { beginTrip(scope) }
  }
  private fun beginTrip(scope:String) {
    if(TripLocationService.trip==null) androidx.core.content.ContextCompat.startForegroundService(this,
      android.content.Intent(this,TripLocationService::class.java).putExtra("scope",scope))
  }
  private fun stopTrip(){
    requestedTrip=null
    stopService(android.content.Intent(this,TripLocationService::class.java))
  }
  private fun clearSession() = synchronized(OfflineJob) {
    stopTrip()
    clearBackStack = true
    temporary = null
    check(vault.edit().remove(sessionKey).remove("calendar-summary").commit())
    OfflineJob.command(this,JSONObject().put("op","clear"))
    Unit
  }

  private fun sessionCommand(input: JSONObject): JSONObject = synchronized(OfflineJob) {
    val result = JSONObject()
    when (input.getString("op")) {
      "compatibility" -> return@synchronized phoneSettings.compatibility()
      "tripLocation" -> {
        require(android.net.Uri.parse(webView.url).lastPathSegment=="transport.html")
        when(input.getString("action")){
          "stop" -> stopTrip()
          "start" -> {
            require(temporary==null && secure && TripLocationService.trip==null)
            val auth=JSONObject(vault.getString(sessionKey,null)!!)
            val scope=JSONObject().put("session",auth.getString("session"))
            scope.put("credential",input.getString("credential"))
            for(key in listOf("profileId","institutionId","campusId","route","trip"))
              scope.put(key,java.util.UUID.fromString(input.getString(key)).toString())
            val fine=android.Manifest.permission.ACCESS_FINE_LOCATION
            if(checkSelfPermission(fine)==android.content.pm.PackageManager.PERMISSION_GRANTED) beginTrip(scope.toString())
            else {
              requestedTrip=scope.toString()
              tripPermission.launch(arrayOf(android.Manifest.permission.ACCESS_COARSE_LOCATION,fine))
            }
          }
          "status" -> Unit
          else -> error("Invalid trip action")
        }
        result.put("supported",true).put("trip",TripLocationService.trip).put("state",TripLocationService.state)
          .put("asking",requestedTrip!=null)
      }
      "deviceHealth", "deviceSettings" -> {
        val page = android.net.Uri.parse(webView.url).lastPathSegment
        require(page == "sync_center.html" || (page == "dashboard.html" && input.getString("op") == "deviceHealth"))
        if (input.getString("op") == "deviceHealth") return@synchronized phoneSettings.health()
        phoneSettings.guide(input.getString("target"))
        result.put("ok",true)
      }
      "save" -> {
        OfflineJob.foregroundUntil = 0
        input.put("root",BuildConfig.API_ROOT)
        val old = input.remove("previous") as? String
        val paused = vault.getString(OfflineJob.REAUTH,null)?.let { JSONObject(it) }
        val resume = paused != null && secure && input.optBoolean("persist") &&
          paused.getString("owner") == input.optString("owner")
        if (paused != null && !resume) OfflineJob.command(this,JSONObject().put("op","clear"))
        val draftSession = if (resume) paused!!.getString("draftSession")
          else input.optString("draftSession").ifBlank { input.getString("session") }
        input.put("draftSession",draftSession)
        result.put("draftSession",draftSession)
        if (old != null) {
          for (kind in listOf("attendance","homework","message","workflows")) {
            val job = vault.getString("offline:$kind",null)?.let { JSONObject(it) } ?: continue
            val body = job.optJSONObject("body") ?: continue
            if (body.optString("token") != old) continue
            if (job.optString("status") == "auth") job.remove("status")
            body.put("token",input.getString("token"))
            runCatching { OfflineJob.command(this,job.put("op","queue")) }
          }
        }
        temporary = if (secure && input.getBoolean("persist")) null else input
        check(vault.edit().remove(OfflineJob.REAUTH).putString(sessionKey,if (temporary == null) input.toString() else null).commit())
        if (resume) for (kind in listOf("homework","message")) {
          val job = vault.getString("offline:$kind",null)?.let { JSONObject(it) } ?: continue
          if (job.optString("status") != "auth") continue
          job.getJSONObject("body").put("token",input.getString("token"))
          job.remove("status")
          runCatching { OfflineJob.command(this,job.put("op","queue")) }
        }
      }
      "read","renew" -> {
        val saved = temporary ?: vault.getString(sessionKey,null)?.let { JSONObject(it) }
        if (saved != null && saved.optString("root") == BuildConfig.API_ROOT &&
            saved.optString("session") == input.getString("session")) {
          val field = if (input.getString("op") == "read") "token" else "refreshToken"
          if (field == "token" && temporary == null && !saved.has("draftSession") && input.has("owner")) {
            saved.put("draftSession",saved.getString("session")).put("owner",input.getString("owner"))
            check(vault.edit().putString(sessionKey,saved.toString()).commit())
          }
          if (saved.has("draftSession")) result.put("draftSession",saved.getString("draftSession"))
          if (saved.has("expiresAt")) result.put("expiresAt",saved.getString("expiresAt"))
          if (field == "refreshToken") {
            if (OfflineJob.renewing) return result.put("busy",true)
            if (input.has("previous") && saved.optString("token") != input.getString("previous"))
              return result.put("token",saved.getString("token"))
            OfflineJob.foregroundUntil = android.os.SystemClock.elapsedRealtime()+30000L
          }
          if (saved.has(field)) result.put(field,saved.getString(field))
        }
      }
      "expire" -> {
        stopTrip()
        clearBackStack = true
        temporary = null
        OfflineJob.command(this,JSONObject().put("op","expire"))
      }
      "end" -> clearSession()
      "offline" -> webView.post { if (biometricUnlocked) showOffline() }
      "calendar" -> if (vault.contains(sessionKey)) vault.edit()
        .putString("calendar-summary",input.toString()).apply()
    }
    return result
  }

  private fun showOffline() {
    if (offlineDialog?.isShowing == true || isFinishing) return
    val now = System.currentTimeMillis()
    val lines = mutableListOf("Reconnect to verify access. No changes can be made here.")
    if (secure && vault.contains(sessionKey)) {
      val pending = listOf("attendance","homework","message","workflows").count { kind ->
        vault.getString("offline:$kind",null)?.let { JSONObject(it).optLong("expires") > now } == true
      }
      lines.add("Waiting for upload: $pending")
      vault.getString("calendar-summary",null)?.let {
        val summary = JSONObject(it)
        if (summary.optLong("expires") > now) lines.add("Cached calendar events: ${summary.optInt("count")}")
      }
    }
    offlineDialog = androidx.appcompat.app.AlertDialog.Builder(this)
      .setTitle("Gurukul Genius offline").setMessage(lines.joinToString("\n\n")).setCancelable(false)
      .setPositiveButton("Retry") { _,_ -> webView.loadUrl(BuildConfig.WEB_BASE_URL) }
      .setNegativeButton("Sign out") { _,_ ->
        clearSession()
        webView.clearHistory()
        webView.loadUrl(BuildConfig.WEB_BASE_URL)
      }.show()
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    captureNotificationOpen(intent)
    consumePendingDeepLink()
  }

  private fun promptBiometricUnlock() {
    prompting = true
    val info = BiometricPrompt.PromptInfo.Builder()
      .setTitle("Unlock Gurukul Genius")
      .setSubtitle("Use biometrics or your device screen lock")
      .setAllowedAuthenticators(authenticators).build()
    BiometricPrompt(this, mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        prompting = false
        if (lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED)) unlock()
      }
      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        prompting = false
        finish()
      }
    }).authenticate(info)
  }

  private fun explainLocation() {
    val permission = Manifest.permission.ACCESS_COARSE_LOCATION
    val prefs = getSharedPreferences("phone-guidance",0)
    val settings = prefs.getBoolean("locationAsked",false) && !shouldShowRequestPermissionRationale(permission)
    fun decline() {
      val request = locationRequest ?: return
      locationRequest = null
      request.second.invoke(request.first,false,false)
    }
    locationDialog = com.google.android.material.dialog.MaterialAlertDialogBuilder(this)
      .setTitle(R.string.location_title).setMessage(R.string.location_why)
      .setOnCancelListener { decline() }
      .setNegativeButton(R.string.not_now) { _,_ -> decline() }
      .setPositiveButton(if (settings) R.string.open_settings else R.string.continue_permission) { _,_ ->
        if (settings) {
          decline()
          phoneSettings.open()
        } else if (locationRequest?.first?.let { transportOrigin(it) } == true) {
          prefs.edit().putBoolean("locationAsked",true).apply()
          locationLauncher.launch(arrayOf(permission,Manifest.permission.ACCESS_FINE_LOCATION))
        } else decline()
      }.setOnDismissListener { locationDialog = null }.show()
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

  private fun captureNotificationOpen(intent: android.content.Intent?) {
    pendingDeepLink = intent?.getStringExtra("deep_link")
    val threadId = intent?.getStringExtra("thread_id")?.trim().orEmpty()
    val messageId = intent?.getStringExtra("message_id")?.trim().orEmpty()
    val notificationCode = intent?.getStringExtra("notification_code")?.trim().orEmpty()
    val notificationType = intent?.getStringExtra("notification_type")?.trim().orEmpty()
    val deepLink = pendingDeepLink?.trim().orEmpty()
    if (deepLink.isBlank() && threadId.isBlank() && messageId.isBlank() && notificationCode.isBlank() && notificationType.isBlank()) {
      return
    }
    val payload = JSONObject().apply {
      put("deepLink", deepLink)
      put("threadId", threadId)
      put("messageId", messageId)
      put("notificationCode", notificationCode)
      put("notificationType", notificationType)
      put("openedAt", System.currentTimeMillis())
      put("source", "android_push_tap")
    }
    DeviceStore.savePendingNotificationOpen(this, payload.toString())
  }

  private fun consumePendingDeepLink() {
    if (!biometricUnlocked) return
    val link = pendingDeepLink?.trim().orEmpty()
    if (link.isBlank()) return
    pendingDeepLink = null
    if (link.startsWith("http://") || link.startsWith("https://")) {
      if (trusted(link)) webView.loadUrl(link)
      return
    }
    val target = resolveAppUrl(link)
    if (trusted(target)) webView.loadUrl(target)
  }

  private fun trusted(raw: String?): Boolean = runCatching {
    val url = java.net.URI(raw ?: "")
    val base = java.net.URI(BuildConfig.WEB_BASE_URL)
    url.scheme == base.scheme && url.host != null && url.host == base.host &&
      url.port == base.port && url.rawUserInfo == null &&
      (url.scheme == "https" || (BuildConfig.DEBUG && url.scheme == "http" &&
        url.host in setOf("localhost","10.0.2.2"))) &&
      (url.rawPath.isNullOrEmpty() || url.rawPath == "/" || url.rawPath.matches(Regex("/[A-Za-z0-9_-]+[.]html")))
  }.getOrDefault(false)

  private fun resolveAppUrl(link: String): String =
    runCatching { java.net.URI(BuildConfig.WEB_BASE_URL).resolve(link).toString() }.getOrDefault("")

  // Debug-only virtual loopback. Never fall through to a process listening on the device.
  private fun localAsset(uri: android.net.Uri): android.webkit.WebResourceResponse {
    val path = uri.encodedPath.orEmpty().removePrefix("/").ifEmpty { "index.html" }
    val mime = when (path.substringAfterLast('.')) {
      "html" -> "text/html"
      "js" -> "application/javascript"
      "css" -> "text/css"
      "svg" -> "image/svg+xml"
      "png" -> "image/png"
      "webmanifest" -> "application/manifest+json"
      else -> null
    }
    val stream = if (mime != null && path.matches(Regex("[A-Za-z0-9_/-]+[.][a-z]+")))
      runCatching { assets.open("web/$path") }.getOrNull() else null
    if (stream == null) return android.webkit.WebResourceResponse("text/plain","UTF-8",404,"Not Found",emptyMap(),null)
    return android.webkit.WebResourceResponse(mime,"UTF-8",200,"OK",mapOf(
      "Content-Security-Policy" to "script-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'",
      "X-Content-Type-Options" to "nosniff", "Cache-Control" to "no-store"),stream)
  }

  private fun syncNativeContextToWeb() {
    if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
      webView.post { syncNativeContextToWeb() }
      return
    }
    if (!biometricUnlocked || !trusted(webView.url)) return
    webView.evaluateJavascript("""
      (function(){
        localStorage.removeItem('gg_native_push_token');
        localStorage.removeItem('gg_native_session_token');
        localStorage.removeItem('gg_native_notification_open');
        window.dispatchEvent(new Event('gg:nativeContext'));
        if (window.GGNative?.getPendingNotificationOpen?.()) {
          window.dispatchEvent(new Event('gg:nativeNotificationOpen'));
        }
      })();
    """.trimIndent(),null)
  }

  private fun configureWebView(settings: WebSettings) {
    settings.javaScriptEnabled = true
    settings.domStorageEnabled = true
    settings.databaseEnabled = true
    settings.userAgentString += " GGAndroidShell/90"
    settings.allowFileAccess = false
    settings.allowContentAccess = false
    settings.allowFileAccessFromFileURLs = false
    settings.allowUniversalAccessFromFileURLs = false
    settings.javaScriptCanOpenWindowsAutomatically = false
    settings.loadsImagesAutomatically = true
    settings.setSupportZoom(false)
    settings.displayZoomControls = false
    settings.builtInZoomControls = false
    settings.useWideViewPort = true
    settings.loadWithOverviewMode = true
    settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
    settings.cacheMode = WebSettings.LOAD_DEFAULT

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      settings.safeBrowsingEnabled = true
    }

    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
  }

  override fun onDestroy() {
    locationRequest = null
    webView.destroy()
    super.onDestroy()
  }

}
