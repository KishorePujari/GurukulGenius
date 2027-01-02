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
  companion object {
    private var resumed = java.lang.ref.WeakReference<MainActivity>(null)

    fun foregroundMessage(fallback: () -> Unit) {
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        val activity = resumed.get()
        if (activity == null || !activity.biometricUnlocked || !activity.hasWindowFocus() ||
            !activity.trusted(activity.webView.url)) {
          fallback()
        } else {
          activity.webView.evaluateJavascript(
            "Boolean(!document.hidden && window.GGShell?.getActiveProfile?.() && window.dispatchEvent(new Event('gg:foreground-message')))"
          ) { if (it != "true") fallback() }
        }
      }
    }
  }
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
  private var attachmentCallback: android.webkit.ValueCallback<Array<android.net.Uri>>? = null
  private var attachmentPage: String? = null
  private var pickedAttachment: android.net.Uri? = null
  private val chatTypes = arrayOf("image/jpeg","image/png","application/pdf","video/mp4","video/webm","audio/mp4","audio/webm","audio/ogg")
  private fun finishAttachment(uri: android.net.Uri?) {
    val callback = attachmentCallback ?: return
    val allowed = uri != null && biometricUnlocked && trusted(webView.url) && webView.url == attachmentPage && accessAllowed()
    attachmentCallback = null
    pickedAttachment = null
    attachmentPage = null
    callback.onReceiveValue(if (allowed && uri != null) arrayOf(uri) else null)
  }
  private val chatPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
    if (uri == null || uri.scheme != "content" || runCatching { contentResolver.getType(uri) !in chatTypes }.getOrDefault(true)) {
      finishAttachment(null)
    } else if (biometricUnlocked) finishAttachment(uri)
    else pickedAttachment = uri
  }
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
    setTheme(R.style.Theme_GurukulGenius)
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
      override fun onShowFileChooser(view: WebView, callback: android.webkit.ValueCallback<Array<android.net.Uri>>,
                                     params: WebChromeClient.FileChooserParams): Boolean {
        val url = view.url ?: return false
        val page = android.net.Uri.parse(url)
        if (!biometricUnlocked || !trusted(url) || !accessAllowed() || attachmentCallback != null ||
            page.lastPathSegment != "notifications_communication.html" || page.getQueryParameter("view") != "messages" ||
            params.mode != WebChromeClient.FileChooserParams.MODE_OPEN) return false
        attachmentCallback = callback
        attachmentPage = url
        val types = chatTypes.filter { it in params.acceptTypes }.toTypedArray()
        runCatching { chatPicker.launch(types.ifEmpty { chatTypes }) }.onFailure { finishAttachment(null) }
        return true
      }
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
        if (message in setOf("gg:session","gg:device","gg:offline","gg:http","gg:records") &&
            (!biometricUnlocked || !trusted(url) || !trusted(view.url) || !accessAllowed() ||
             (defaultValue?.length ?: 0) > (if(message=="gg:http" || message=="gg:offline") 13000000 else 4000000))) {
          result.confirm(if (message=="gg:device") "" else "unavailable")
          return true
        }
        if (message == "gg:records") {
          result.confirm(if(runCatching { localRequest(JSONObject(defaultValue!!)) }.isSuccess) "ok" else "unavailable")
          return true
        }
        if (message == "gg:http") {
          result.confirm(if(runCatching { sendHttp(JSONObject(defaultValue!!)) }.isSuccess) "ok" else "unavailable")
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
          if (command.optString("op") in setOf("queue","restore")) {
            val body=command.getJSONObject("body")
            val saved=currentSession() ?: error("No session")
            require(saved.optBoolean("persist") && body.getString("token")==saved.getString("session"))
            val owner=org.json.JSONArray(saved.getString("owner"))
            require(owner.getString(0)==BuildConfig.API_ROOT && owner.getString(1)==body.getString("institutionId") &&
              owner.getString(2)==body.getString("profileId"))
            body.put("token",saved.getString("token"))
          }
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
      override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
        stopHttp()
      }
      override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): android.webkit.WebResourceResponse? {
        val uri=request.url
        if (request.isForMainFrame && !trusted(uri.toString()))
          return android.webkit.WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),null)
        val base=android.net.Uri.parse(BuildConfig.WEB_BASE_URL)
        if (uri.scheme==base.scheme && uri.encodedAuthority==base.encodedAuthority &&
            (request.isForMainFrame || !uri.encodedPath.orEmpty().startsWith("/v1/"))) return localAsset(uri)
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
        if (request.isForMainFrame && biometricUnlocked) showOffline()
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        if (clearBackStack && trusted(url)) {
          webView.visibility=android.view.View.VISIBLE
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
    resumed = java.lang.ref.WeakReference(this)
    if (prompting) return
    if (!secure && vault.contains(sessionKey)) {
      clearSession()
      started = false
    }
    if (!biometricUnlocked && secure && (vault.contains(sessionKey) || temporary != null)) promptBiometricUnlock()
    else unlock()
  }

  override fun onPause() {
    if (resumed.get() === this) resumed.clear()
    super.onPause()
  }

  private val hints by lazy { getSharedPreferences("sync_hints", MODE_PRIVATE) }
  private val hintListener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> sendHints() }

  private fun sendHints() {
    if (!biometricUnlocked || !trusted(webView.url) || isDestroyed) return
    val json = org.json.JSONArray(hints.getString("recent", null)?.split(',') ?: hints.all.values.toList())
    webView.evaluateJavascript("window.GGShell?.receiveHints?.($json, 1)", null)
  }

  override fun onStart() {
    super.onStart()
    hints.registerOnSharedPreferenceChangeListener(hintListener)
  }

  override fun onStop() {
    webView.removeCallbacks(accessTimer)
    hints.unregisterOnSharedPreferenceChangeListener(hintListener)
    super.onStop()
    storage.execute { records.close() }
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

  private val accessTimer = Runnable { if (biometricUnlocked) checkAccess() }

  private fun accessAllowed(): Boolean {
    val raw=vault.getString(sessionKey,null) ?: return true
    return secure && runCatching {
      val saved=JSONObject(raw)
      saved.optString("root")==BuildConfig.API_ROOT && OfflineAccess.remaining(saved)>0
    }.getOrDefault(false)
  }

  private fun checkAccess(): Boolean {
    webView.removeCallbacks(accessTimer)
    if (!accessAllowed()) {
      stopHttp()
      webView.visibility=android.view.View.INVISIBLE
      sessionCommand(JSONObject().put("op","expire"))
      storage.execute { records.close() }
      started=true
      webView.loadUrl(BuildConfig.WEB_BASE_URL+"?reason=offline-expired")
      return false
    }
    vault.getString(sessionKey,null)?.let {
      webView.postDelayed(accessTimer,OfflineAccess.remaining(JSONObject(it)).coerceIn(1L,60000L))
    }
    return true
  }

  private fun unlock() {
    if (!checkAccess()) {
      biometricUnlocked=true
      swipeRefresh.visibility=android.view.View.VISIBLE
      return
    }
    if (!biometricUnlocked) OfflineJob.resumePending(applicationContext)
    biometricUnlocked = true
    pickedAttachment?.let { finishAttachment(it) }
    if (!started) {
      started = true
      webView.loadUrl(BuildConfig.WEB_BASE_URL)
    } else {
      consumePendingDeepLink()
      sendHints()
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
    storage.execute { records.erase() }
    stopTrip()
    clearBackStack = true
    temporary = null
    check(vault.edit().remove(sessionKey).remove("calendar-summary").commit())
    OfflineJob.command(this,JSONObject().put("op","clear"))
    Unit
  }

  private fun sessionCommand(input: JSONObject, internalRenewal:Boolean=false): JSONObject = synchronized(OfflineJob) {
    val result = JSONObject()
    when (input.getString("op")) {
      "compatibility" -> return@synchronized phoneSettings.compatibility()
      "recovery" -> result.put("pending",vault.contains(OfflineJob.REAUTH))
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
      "dismissMessages" -> {
        val page = android.net.Uri.parse(webView.url)
        require(page.lastPathSegment == "notifications_communication.html" && page.getQueryParameter("view") == "messages")
        val ids = input.getJSONArray("ids")
        require(ids.length() in 1..30)
        val manager = getSystemService(android.app.NotificationManager::class.java)
        val keys = (0 until ids.length()).map { java.util.UUID.fromString(ids.getString(it)).toString() }
        for (entry in manager.activeNotifications) {
          if (keys.any { entry.tag == "gg.chat.$it" || (entry.tag == null && entry.id == it.hashCode()) })
            manager.cancel(entry.tag, entry.id)
        }
        result.put("ok",true)
      }
      "deviceHealth", "deviceSettings" -> {
        val page = android.net.Uri.parse(webView.url).lastPathSegment
        if (page == "personal_settings.html") {
          if (input.getString("op") == "deviceHealth")
            return@synchronized result.put("alerts", phoneSettings.health().getString("alerts"))
          require(input.getString("target") == "alerts")
          phoneSettings.guide("alerts")
          return@synchronized result.put("ok",true)
        }
        require(page == "sync_center.html" || (page == "dashboard.html" && input.getString("op") == "deviceHealth"))
        if (input.getString("op") == "deviceHealth") return@synchronized phoneSettings.health()
        phoneSettings.guide(input.getString("target"))
        result.put("ok",true)
      }
      "save" -> {
        if (!internalRenewal) {
          val grant=loginGrant ?: error("No login")
          require(input.getString("token")==grant.getString("ref") && !input.has("previous") &&
            java.util.UUID.fromString(input.getString("session")).toString()==input.getString("session"))
          loginGrant=null
          input.put("token",grant.getString("token")).put("refreshToken",grant.getString("refreshToken"))
          input.put("persist",grant.getBoolean("persist")).put("owner",grant.getString("owner"))
          input.remove("draftSession")
          input.put("expiresAt",grant.opt("expiresAt"))
          if (grant.getBoolean("persist")) OfflineAccess.issue(input,grant.getJSONObject("activeProfile"))
        }
        OfflineJob.foregroundUntil = 0
        input.put("root",BuildConfig.API_ROOT)
        val old = input.remove("previous") as? String
        val paused = vault.getString(OfflineJob.REAUTH,null)?.let { JSONObject(it) }
        val resume = paused != null && secure && input.optBoolean("persist") &&
          paused.getString("owner") == input.optString("owner")
        if(!internalRenewal && !resume)storage.execute { records.erase() }
        if (paused != null && !resume) OfflineJob.command(this,JSONObject().put("op","clear"))
        val draftSession = if (resume) paused!!.getString("draftSession")
          else input.optString("draftSession").ifBlank { input.getString("session") }
        input.put("draftSession",draftSession)
        result.put("draftSession",draftSession)
        if (old != null) {
          for (kind in OfflineJob.kinds) {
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
        webView.post { if (biometricUnlocked) checkAccess() }
        if (resume) for (kind in OfflineJob.kinds) {
          val job = vault.getString("offline:$kind",null)?.let { JSONObject(it) } ?: continue
          if (job.optString("status") != "auth") continue
          val owner=org.json.JSONArray(input.getString("owner"))
          val body=job.optJSONObject("body") ?: continue
          if(body.optString("institutionId")!=owner.getString(1) || body.optString("profileId")!=owner.getString(2) ||
             job.optLong("expires")<=System.currentTimeMillis()) continue
          body.put("token",input.getString("token"))
          job.remove("status")
          runCatching { OfflineJob.command(this,job.put("op","queue")) }
        }
      }
      "read" -> {
        val saved = temporary ?: vault.getString(sessionKey,null)?.let { JSONObject(it) }
        if (saved != null && (temporary != null || saved.optString("owner")==input.optString("owner")) &&
            saved.optString("root") == BuildConfig.API_ROOT &&
            saved.optString("session") == input.getString("session")) {
          if (saved.has("draftSession")) result.put("draftSession",saved.getString("draftSession"))
          if (saved.has("expiresAt")) result.put("expiresAt",saved.getString("expiresAt"))
          result.put("token",saved.getString("session"))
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

  private val storage=java.util.concurrent.Executors.newSingleThreadExecutor()
  private val records by lazy { OfflineRecords(applicationContext) }
  private fun localRequest(req:JSONObject) {
    val id=java.util.UUID.fromString(req.getString("id")).toString()
    val saved=checkNotNull(currentSession())
    val page=webView.url
    require(secure && temporary==null)
    storage.execute {
      val result=runCatching { records.command(saved,req) }.getOrNull()
      runOnUiThread {
        if(isDestroyed || !biometricUnlocked || page!=webView.url || !trusted(page))return@runOnUiThread
        val active=currentSession()
        val valid=accessAllowed() && active?.optString("session")==saved.optString("session") &&
          active?.optString("owner")==saved.optString("owner")
        val reply=if(valid)result else null
        webView.evaluateJavascript("window.GGRecordReply?.('$id',$reply)",null)
      }
    }
  }
  private var loginGrant: JSONObject? = null
  private val network = java.util.concurrent.Executors.newFixedThreadPool(6)
  private val calls = mutableMapOf<String,java.net.HttpURLConnection>()
  private fun currentSession() = (temporary ?: vault.getString(sessionKey,null)?.let { JSONObject(it) })
    ?.takeIf { it.optString("root")==BuildConfig.API_ROOT }

  private fun stopHttp() {
    loginGrant=null
    calls.values.forEach { connection -> network.execute { connection.disconnect() } }
    calls.clear()
  }

  private fun sendHttp(request: JSONObject) {
    val id=java.util.UUID.fromString(request.getString("id")).toString()
    if(request.optBoolean("cancel")) {
      calls.remove(id)?.let { network.execute { it.disconnect() } }
      return
    }
    require(calls.size<32 && !calls.containsKey(id))
    val path=request.getString("path")
    val route=path.substringBefore('?')
    require(!route.startsWith("/v1/auth/",ignoreCase=true) || route==route.lowercase())
    val method=request.getString("method")
    require(route.matches(Regex("/v1/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*")) &&
      !path.contains('#') && path.length<=16384 && method in setOf("POST","GET","PATCH","PUT","DELETE"))
    val root=BuildConfig.API_ROOT
    val url=java.net.URI(root+path)
    require(url.rawPath==route && url.rawUserInfo==null && (url.scheme=="https" ||
      (BuildConfig.DEBUG && url.scheme=="http" && url.host in setOf("localhost","10.0.2.2"))))
    require(android.net.Uri.parse(url.toString()).queryParameterNames.none { it.equals("token",true) })
    val login=route in setOf("/v1/auth/login","/v1/auth/otp/verify","/v1/auth/demo/start")
    val refresh=route=="/v1/auth/refresh"
    val switchProfile=route=="/v1/auth/profile/select"
    val session=request.getString("session")
    val saved=currentSession()
    if(login)require(session.isEmpty() && method=="POST")
    else require(saved!=null && session==saved.getString("session"))
    val body=request.optJSONObject("body")
    if(login && route!="/v1/auth/demo/start"){
      val installation=vault.getString("installation",null) ?: java.util.UUID.randomUUID().toString().also {
        check(vault.edit().putString("installation",it).commit())
      }
      val device=JSONObject().put("id",installation).put("platform","Android")
      vault.getString(OfflineJob.REAUTH,null)?.let {
        val scope=org.json.JSONArray(JSONObject(it).getString("owner"))
        if(scope.getString(0)==root)device.put("resumeProfile",scope.getString(2))
      }
      requireNotNull(body).put("installation",device)
    }
    if(body?.has("token")==true) {
      require(!login && body.getString("token")==session)
      body.put("token",saved!!.getString("token"))
    }
    val conn=url.toURL().openConnection() as java.net.HttpURLConnection
    conn.instanceFollowRedirects=false
    conn.useCaches=false
    conn.requestMethod=method
    conn.connectTimeout=10000
    conn.readTimeout=40000
    if(!login && !refresh)conn.setRequestProperty("Authorization","Bearer "+saved!!.getString("token"))
    for ((field,header) in mapOf("app" to "X-GG-App","rows" to "X-GG-Rows")){
      val value=request.optString(field)
      require(value.length<=5000 && value.all { it.code in 32..126 })
      if(value.isNotEmpty())conn.setRequestProperty(header,value)
    }
    fun reply(event:JSONObject) {
      if(biometricUnlocked && trusted(webView.url) && !isDestroyed)
        webView.evaluateJavascript("window.GGHttpReply?.('$id',$event)",null)
    }
    if(refresh) synchronized(OfflineJob) {
      require(method=="POST" && !OfflineJob.renewing && android.os.SystemClock.elapsedRealtime()>=OfflineJob.foregroundUntil && saved!!.has("refreshToken"))
      if(request.optString("expiry")!=saved!!.optString("expiresAt")){
        reply(rotated(saved))
        return
      }
      OfflineJob.foregroundUntil=android.os.SystemClock.elapsedRealtime()+60000L
    }
    val payload:JSONObject?=if(refresh)JSONObject().put("refreshToken",saved!!.getString("refreshToken")) else body
    calls[id]=conn
    val before=saved?.optString("session")
    val initialOwner=saved?.optString("owner")
    fun emit(event:JSONObject,final:Boolean=true) {
      runOnUiThread {
        if(calls[id]!==conn)return@runOnUiThread
        if(final)calls.remove(id)
        val output=runCatching {
          val active=currentSession()
          require(active?.optString("session")==before && active?.optString("owner")==initialOwner)
          if((login || refresh || switchProfile) && event.optInt("status") in 200..299){
            val grant=JSONObject(event.getString("text"))
            require(grant.getBoolean("ok") && (switchProfile || grant.getString("refreshToken").isNotEmpty()))
            val profile=grant.getJSONObject("activeProfile")
            val owner=org.json.JSONArray().put(root).put(profile.opt("tenantId")).put(profile.opt("profileId"))
              .put(profile.opt("campusId")).put(profile.opt("roleCode")).toString().replace("\\/","/")
            if(switchProfile){
              val current=currentSession()!!
              current.put("owner",owner)
              if(temporary==null) OfflineAccess.issue(current,profile)
              if(temporary==null)check(vault.edit().putString(sessionKey,current.toString()).commit())
              webView.post { if (biometricUnlocked) checkAccess() }
              event
            }else if(refresh){
              require(currentSession()?.optString("token")==saved!!.getString("token"))
              if(saved.optString("owner")!=owner)
                return@runCatching JSONObject().put("status",401)
              val next=JSONObject(saved.toString()).put("op","save").put("previous",saved.getString("token"))
              if(grant.optBoolean("requiresPasswordChange")) return@runCatching JSONObject().put("status",401)
              OfflineAccess.issue(next,profile)
              for(field in listOf("token","refreshToken","expiresAt"))next.put(field,grant.getString(field))
              sessionCommand(next,true)
              rotated(next,grant.optBoolean("requiresPasswordChange"))
            }else{
              val ref=java.util.UUID.randomUUID().toString()
              loginGrant=JSONObject(grant.toString()).put("ref",ref).put("owner",owner)
                .put("persist",!grant.optBoolean("isDemo") && !grant.optBoolean("requiresPasswordChange"))
              grant.remove("refreshToken")
              grant.remove("sessionId")
              event.put("text",grant.put("token",ref).toString())
            }
          }else if((login || refresh) && !event.has("error")) {
            event.put("text",JSONObject().put("ok",false).put("error","Sign in unsuccessful").toString())
          }else event
        }.getOrElse { JSONObject().put("error",true) }
        if(refresh)OfflineJob.foregroundUntil=0
        reply(output)
      }
    }
    network.execute {
      try{
        if(payload!=null){
          val bytes=payload.toString().toByteArray()
          require(method!="GET" && bytes.size<=12*1024*1024)
          conn.doOutput=true
          conn.setRequestProperty("Content-Type","application/json")
          conn.outputStream.use { it.write(bytes) }
        }
        val status=conn.responseCode
        require(status in 200..599 && status !in 300..399)
        val type=conn.contentType.orEmpty().substringBefore(';')
        val result=JSONObject().put("status",status).put("type",type)
        val source=if(status>=400)conn.errorStream else conn.inputStream
        if(source==null)emit(result)
        else source.use { stream ->
          val live=type=="text/event-stream" && !login && !refresh
          if(live)emit(result.put("stream",true),false)
          val buffer=ByteArray(32768)
          val bytes=java.io.ByteArrayOutputStream()
          while(true){
            val n=stream.read(buffer)
            if(n<0)break
            if(live)emit(JSONObject().put("chunk",android.util.Base64.encodeToString(buffer,0,n,2)),false)
            else {
              require(bytes.size()+n<=16*1024*1024)
              bytes.write(buffer,0,n)
            }
          }
          when {
            live -> emit(JSONObject().put("done",true))
            login || refresh || type.contains("json") -> emit(result.put("text",bytes.toString("UTF-8")))
            else -> emit(result.put("base64",android.util.Base64.encodeToString(bytes.toByteArray(),2)))
          }
        }
      }catch(_:Exception){emit(JSONObject().put("error",true))}
      finally{conn.disconnect()}
    }
  }

  private fun rotated(saved:JSONObject,change:Boolean=false)=JSONObject().put("status",200).put("text",
    JSONObject().put("ok",true).put("rotated",true).put("token",saved.getString("session"))
      .put("requiresPasswordChange",change)
      .put("expiresAt",saved.getString("expiresAt")).toString())

  private fun showOffline() {
    if (offlineDialog?.isShowing == true || isFinishing) return
    val now = System.currentTimeMillis()
    val lines = mutableListOf("Reconnect to verify access. No changes can be made here.")
    if (secure && vault.contains(sessionKey)) {
      val pending = OfflineJob.kinds.count { kind ->
        vault.getString("offline:$kind",null)?.let { raw ->
          val job = JSONObject(raw)
          !job.has("status") && job.optLong("expires") > now
        } == true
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
    val threadId = (intent?.getStringExtra("thread_id") ?: intent?.getStringExtra("threadId"))?.trim().orEmpty()
    if (pendingDeepLink == "notifications_communication.html?view=messages") {
      val thread = runCatching { java.util.UUID.fromString(threadId) }.getOrNull()
      if (thread != null) pendingDeepLink += "&alertThread=$thread"
      intent?.removeExtra("deep_link")
      // Only the authorized chat read, not a tap, acknowledges this alert.
      return
    }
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

  private val assetHashes by lazy {
    JSONObject(assets.open("web/integrity.json").bufferedReader().use { it.readText() })
  }

  // Never fetch missing executable assets or look for overrides in writable storage.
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
      runCatching {
        val expected=assetHashes.getString(path)
        val data=assets.open("web/$path").use { it.readBytes() }
        val digest=java.security.MessageDigest.getInstance("SHA-256").digest(data)
        check(digest.joinToString("") { "%02x".format(it) }==expected)
        data.inputStream()
      }.getOrNull() else null
    if (stream == null) return android.webkit.WebResourceResponse("text/plain","UTF-8",404,"Not Found",emptyMap(),null)
    return android.webkit.WebResourceResponse(mime,"UTF-8",200,"OK",mapOf(
      "Content-Security-Policy" to "script-src 'self'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
      "X-Content-Type-Options" to "nosniff", "Cache-Control" to "no-store"),stream)
  }

  private fun syncNativeContextToWeb() {
    if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
      webView.post { syncNativeContextToWeb() }
      return
    }
    if (!biometricUnlocked || !trusted(webView.url)) return
    sendHints()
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
    settings.userAgentString += " GGAndroidShell/92"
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
    settings.cacheMode = WebSettings.LOAD_NO_CACHE

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      settings.safeBrowsingEnabled = true
    }

    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
  }

  override fun onDestroy() {
    finishAttachment(null)
    storage.execute { records.close() }
    storage.shutdown()
    stopHttp()
    network.shutdownNow()
    locationRequest = null
    webView.destroy()
    super.onDestroy()
  }

}
