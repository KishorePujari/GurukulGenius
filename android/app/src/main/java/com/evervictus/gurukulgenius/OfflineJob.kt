package com.evervictus.gurukulgenius

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import android.os.Handler
import android.os.PersistableBundle
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OfflineJob : JobService() {
  companion object {
    private const val PREFIX = "offline:"
    internal const val SESSION = "mobile-session-v1"
    internal const val REAUTH = "draft-reauth"
    private val renewalLock = Any()
    @Volatile internal var renewing = false
    internal var foregroundUntil = 0L
    private fun retention(item: JSONObject) = UploadPolicy.retention(item.optString("kind"),item.optJSONObject("body")?.optString("action"))
    internal fun hasDelayedWork(context: Context): Boolean {
      val prefs = DeviceStore.prefs(context)
      val now = System.currentTimeMillis()
      return kinds.any { kind ->
        val item = prefs.getString(PREFIX+kind,null)?.let { JSONObject(it) } ?: return@any false
        !item.has("status") && item.optString("root") == root &&
          item.optLong("expires") - now in 1..(retention(item) - 120000L)
      }
    }
    internal val kinds = listOf("attendance","homework","message","workflows") + (0 until UploadPolicy.WORKSPACES).map { "workspace$it" }
    private val root = BuildConfig.API_ROOT.trimEnd('/')
    private fun jobs(kind: String) = UploadPolicy.schedulerIds(kinds.indexOf(kind))
    private fun number(kind: String) = jobs(kind).first()
    private fun cancelJobs(scheduler: JobScheduler, kind: String) = jobs(kind).forEach { scheduler.cancel(it) }

    private fun pending(context: Context, kind: String): Boolean {
      val raw = DeviceStore.prefs(context).getString(PREFIX+kind,null) ?: return false
      return !JSONObject(raw).has("status")
    }
    internal fun pending(context: Context) = kinds.any { pending(context,it) }

    internal fun runWorker(app: Context, slot: Int): Boolean {
      val kind = kinds.getOrNull(slot) ?: return false
      return tryUpload(app,kind,Run())
    }

    @Synchronized internal fun workerStored(app: Context, slot: Int) {
      val kind = kinds[slot]
      cancelJobs(app.getSystemService(JobScheduler::class.java),kind)
      trace("$kind WorkManager persisted")
    }

    private fun enqueue(app: Context, kind: String, replace: Boolean): Boolean {
      val accepted = SyncWorker.enqueue(app,kinds.indexOf(kind),replace) {
        synchronized(this) {
          if (pending(app,kind)) schedule(app,kind)
        }
      }
      return accepted || schedule(app,kind)
    }

    @Synchronized internal fun recover(app: Context) {
      for (kind in kinds) runCatching {
        val raw = DeviceStore.prefs(app).getString(PREFIX + kind,null) ?: return@runCatching
        val item = JSONObject(raw)
        if (item.has("status") || item.optString("root") != root) return@runCatching
        trace("$kind recovery: pending")
        // Replace legacy exponential backoff left behind by an older app version.
        enqueue(app,kind,true)
        retryLater(app,kind)
      }.onFailure { trace("$kind recovery failed: " + it.javaClass.simpleName) }
    }
    private val locks = kinds.associateWith { Any() }
    private val reconnects = ScheduledThreadPoolExecutor(1).apply { removeOnCancelPolicy = true }
    private val timers = mutableMapOf<String,ScheduledFuture<*>>()
    private var watching = false
    private var lastSignal = -1L

    @Synchronized internal fun signal(app: Context) {
      val now = android.os.SystemClock.elapsedRealtime()
      if (!UploadPolicy.acceptSignal(lastSignal,now)) return
      for ((slot,kind) in kinds.withIndex()) runCatching {
        if (!pending(app,kind)) return@runCatching
        // Keep the delayed fallback intact. The worker rechecks the encrypted
        // slot under the same lock as reconnect, timer and foreground uploads.
        if (SyncWorker.enqueue(app,slot,false,{ synchronized(this) {
            if (pending(app,kind)) schedule(app,kind)
          } },signal=true)) {
          lastSignal = now
          trace("$kind recovery signal queued")
        }
      }.onFailure { trace("$kind recovery deferred: " + it.javaClass.simpleName) }
    }

    internal fun trace(event: String) {
      if (BuildConfig.DEBUG) android.util.Log.i("GGSync",event)
    }

    internal fun resumePending(context: Context) {
      val app = context.applicationContext
      reconnects.execute {
        for (kind in kinds) runCatching {
          if (pending(app,kind)) attempt(app,kind,0)
        }.onFailure { trace("$kind deferred: " + it.javaClass.simpleName) }
      }
    }

    @Synchronized fun watchConnectivity(context: Context) {
      if (watching) return
      val app = context.applicationContext
      val manager = app.getSystemService(ConnectivityManager::class.java)
      val gate = ReconnectGate<Network> { resumePending(app) }
      val listener = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
          gate.update(network, caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
        }
        override fun onLost(network: Network) = gate.lost(network)
        override fun onBlockedStatusChanged(network: Network, blocked: Boolean) = gate.blocked(network,blocked)
      }
      // Process-scoped callback: it must survive Activity.onStop, not hold the Activity.
      runCatching { manager.registerDefaultNetworkCallback(listener) }
        .onSuccess { watching = true }
        .onFailure { android.util.Log.w("OfflineJob", "Using scheduled sync only") }
    }

    private fun tryUpload(app: Context, kind: String, run: Run): Boolean =
      runCatching { upload(app,kind,run) }
        .onFailure { trace("$kind retry: " + it.javaClass.simpleName) }.getOrDefault(true)

    private fun attempt(app: Context, kind: String, failures: Int) {
      val retry = tryUpload(app,kind,Run())
      if (retry) retryLater(app,kind,failures)
      else cancelCompletedJob(app,kind)
    }

    @Synchronized private fun retryLater(app: Context, kind: String, failures: Int = 0) {
      if (timers.containsKey(kind)) return
      val raw = DeviceStore.prefs(app).getString(PREFIX + kind,null) ?: return
      if (JSONObject(raw).has("status")) return
      val delay = UploadPolicy.quickDelay(failures) ?: return
      trace("$kind retry armed: $delay seconds")
      timers[kind] = reconnects.schedule({
        synchronized(this) { timers.remove(kind) }
        // The connected worker and network callback cover prolonged disconnection.
        if (app.getSystemService(ConnectivityManager::class.java).activeNetwork != null)
          attempt(app,kind,failures + 1)
      },delay,TimeUnit.SECONDS)
    }

    @Synchronized private fun cancelCompletedJob(context: Context, kind: String) {
      val current = DeviceStore.prefs(context).getString(PREFIX + kind,null) ?: return
      if (JSONObject(current).has("status")) {
        cancelJobs(context.getSystemService(JobScheduler::class.java),kind)
        SyncWorker.cancel(context,kinds.indexOf(kind))
      }
    }

    private fun schedule(context: Context, kind: String, id: Int = number(kind), failures: Int = 0): Boolean {
      val job = JobInfo.Builder(id,ComponentName(context,OfflineJob::class.java))
        .setExtras(PersistableBundle().apply { putInt("failures",failures) })
        .apply { if (failures > 0) setMinimumLatency(SyncWorker.retryDelay(context,failures-1)*1000L) }
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
        .setBackoffCriteria(30000L,JobInfo.BACKOFF_POLICY_LINEAR).build()
      return runCatching {
        context.getSystemService(JobScheduler::class.java).schedule(job) == JobScheduler.RESULT_SUCCESS
      }.getOrDefault(false).also { trace("$kind persisted job scheduled=$it") }
    }

    // Alternate IDs so finishing the current job cannot remove its successor.
    @Synchronized private fun handoff(app: Context, kind: String, params: JobParameters): Boolean {
      return runCatching {
        val raw = DeviceStore.prefs(app).getString(PREFIX + kind,null) ?: return true
        if (JSONObject(raw).has("status")) return true
        val next = jobs(kind).single { it != params.jobId }
        val failures = (params.extras.getInt("failures",0)+1).coerceAtMost(6)
        val scheduler = app.getSystemService(JobScheduler::class.java)
        scheduler.getPendingJob(next) != null || schedule(app,kind,next,failures)
      }.onFailure { trace("$kind retry handoff failed: " + it.javaClass.simpleName) }.getOrDefault(false)
    }

    @Synchronized fun command(context: Context, input: JSONObject): String {
      val prefs = DeviceStore.prefs(context)
      val scheduler = context.getSystemService(JobScheduler::class.java)
      val op = input.getString("op")
      if (op == "switchCheck") {
        val busy = kinds.any { kind ->
          prefs.getString(PREFIX + kind, null)?.let {
            val job = JSONObject(it)
            job.optString("status") != "ok" && (!kind.startsWith("workspace") ||
              (job.optString("status") != "expired" && job.optLong("expires") > System.currentTimeMillis()))
          } == true
        }
        return if (busy) "pending" else "ready"
      }
      if (op == "clear" || op == "expire") {
        trace("session queue $op")
        val edit = prefs.edit().remove("calendar-summary").remove(REAUTH)
        val saved = prefs.getString(SESSION,null)?.let { JSONObject(it) }
        if(op=="expire" && saved==null && prefs.contains(REAUTH))return "ok"
        val pause = op == "expire" && saved != null && saved.has("owner") && saved.has("draftSession")
        if (pause) edit.putString(REAUTH,JSONObject().put("owner",saved!!.getString("owner"))
          .put("draftSession",saved.getString("draftSession")).toString())
        if (op == "expire") edit.remove(SESSION)
        for (kind in kinds) {
          if (!prefs.contains(PREFIX+kind)) continue
          timers.remove(kind)?.cancel(false)
          cancelJobs(scheduler,kind)
          SyncWorker.cancel(context,kinds.indexOf(kind))
          val item = prefs.getString(PREFIX+kind,null)?.let { JSONObject(it) }
          if (pause && item != null && item.optLong("expires") > System.currentTimeMillis()) {
            item.optJSONObject("body")?.remove("token")
            if (!item.has("status")) item.put("status","auth")
            edit.putString(PREFIX+kind,item.toString())
            continue
          }
          DraftReminder.cancel(context,kind)
          edit.remove(PREFIX + kind)
        }
        check(edit.commit())
        return "ok"
      }
      val kind = input.getString("kind")
      require(kind in kinds)
      val slot = PREFIX + kind
      val id = input.getString("id")
      val previous = prefs.getString(slot,null)?.let { JSONObject(it) }
      if (op == "status") return if (previous != null && previous.optString("id") == id)
        previous.optString("status","pending") else "missing"
      if (op == "review" && kind != "attendance") {
        if (previous != null && previous.optString("id") == id && !previous.has("status"))
          finish(context,kind,previous,"blocked")
        return "ok"
      }
      if (op == "cancel") {
        if (previous?.optString("id") == id) {
          trace("$kind cancellation requested")
          DraftReminder.cancel(context,kind)
          timers.remove(kind)?.cancel(false)
          cancelJobs(scheduler,kind)
          SyncWorker.cancel(context,kinds.indexOf(kind))
          check(prefs.edit().remove(slot).commit())
        }
        return "ok"
      }
      // Restore may reuse a completed receipt, never a pending or disputed edit.
      if (kind.startsWith("workspace") && previous != null && previous.optString("id") != id &&
          previous.optString("status") !in listOf("ok","expired") && previous.optLong("expires") > System.currentTimeMillis()) return "occupied"
      if (op == "restore" && previous != null &&
          (previous.optString("id") == id || previous.optString("status") != "ok")) return "occupied"
      require(op in listOf("queue","restore") && input.getString("root") == root)
      val url = URL(root)
      require(url.protocol == "https" || (BuildConfig.DEBUG && url.host in listOf("10.0.2.2","localhost")))
      val body = input.getJSONObject("body")
      require(body.getString("token").isNotBlank() && body.getString("profileId").isNotBlank())
      if (kind == "attendance") require(body.getString("requestId") == id && body.has("expectedVersion"))
      else if (kind == "workflows" || kind.startsWith("workspace")) require(body.getString("requestId") == id && body.getJSONArray("items").length() in 1..100)
      else {
        require(body.getString("kind") == kind && body.getString("action") in listOf("save","clear"))
        require(body.getString(if (body.getString("action") == "save") "revision" else "expected") == id)
      }
      if (previous != null && previous.optString("id") == id && previous.has("expires"))
        input.put("expires",minOf(input.getLong("expires"),previous.getLong("expires")))
      require(input.getLong("expires") - System.currentTimeMillis() in 1..retention(input))
      val attachment = kind.startsWith("workspace") &&
        body.optJSONArray("items")?.optJSONObject(0)?.optString("op") in setOf("chat","homework","publishWork")
      require(input.toString().length < if (attachment) 23000000 else 1000000)
      if (previous != null && previous.optString("id") == id && previous.has("status") &&
          !(previous.optString("status") == "auth" && previous.optJSONObject("body")?.optString("token") != body.getString("token")))
        return previous.getString("status")
      val app = context.applicationContext
      if (previous != null && previous.optString("id") == id &&
          previous.optJSONObject("body")?.optString("token") == body.getString("token")) {
        retryLater(app,kind)
        if (!enqueue(app,kind,false)) return "unavailable"
        return "pending"
      }
      check(prefs.edit().putString(slot,input.toString()).commit())
      DraftReminder.cancel(app,kind)
      DraftReminder.schedule(app,kind,input)
      trace("$kind encrypted slot committed")
      timers.remove(kind)?.cancel(false)
      // Arm independently: scheduling success does not mean Android has run the job.
      retryLater(app,kind)
      if (op == "restore") reconnects.execute { attempt(app,kind,0) }
      if (!enqueue(app,kind,true)) return "unavailable"
      return "pending"
    }

    @Synchronized private fun finish(context: Context, kind: String, item: JSONObject, status: String) {
      val prefs = DeviceStore.prefs(context)
      val slot = PREFIX + kind
      val current = prefs.getString(slot,null) ?: return
      if (current != item.toString()) return
      timers.remove(kind)?.cancel(false)
      val receipt = if (status == "auth") item else JSONObject().put("id",item.getString("id"))
      if (status in listOf("blocked","conflict")) receipt.put("expires",item.getLong("expires"))
      receipt.put("status",status)
      check(prefs.edit().putString(slot,receipt.toString()).commit())
      if (status == "ok" || status == "expired") DraftReminder.cancel(context,kind)
      trace("$kind receipt=$status")
    }
    // Serialize native attempts per slot; re-read after acquiring the lock so an
    // overlapping scheduler wakeup sees a receipt rather than sending twice.
    private val workspaceUploads = java.util.concurrent.Semaphore(2, true)
    private fun upload(context: Context, kind: String, run: Run): Boolean =
      synchronized(locks.getValue(kind)) {
        if (!kind.startsWith("workspace")) return@synchronized uploadCurrent(context, kind, run)
        workspaceUploads.acquire()
        try { run.stopped || uploadCurrent(context, kind, run) }
        finally { workspaceUploads.release() }
      }

    private fun uploadCurrent(context: Context, kind: String, run: Run, renewed: Boolean = false): Boolean {
      val raw = DeviceStore.prefs(context).getString(PREFIX + kind,null) ?: return false
      val item = JSONObject(raw)
      if (item.has("status")) return false
      if (item.getLong("expires") <= System.currentTimeMillis() || item.getString("root") != root) {
        finish(context,kind,item,"expired")
        return false
      }
      val path = when (kind) {
        "attendance" -> "/attendance/sessions/upsert"
        "homework", "message" -> "/sync-telemetry/draft"
        else -> "/sync-telemetry/workflows"
      }
      trace("$kind upload started")
      val conn = URL(root + "/v1" + path).openConnection() as HttpURLConnection
      run.connection = conn
      try {
        conn.instanceFollowRedirects = false
        conn.requestMethod = "POST"
        conn.connectTimeout = 12000
        conn.readTimeout = 20000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type","application/json")
        if (run.stopped || DeviceStore.prefs(context).getString(PREFIX + kind,null) != raw) return false
        val json = item.getJSONObject("body").toString()
        conn.outputStream.use { it.write((if (kind.startsWith("workspace")) json.replace("\\/", "/") else json).toByteArray()) }
        val code = conn.responseCode
        trace("$kind HTTP $code")
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val response = stream?.bufferedReader()?.use { JSONObject(it.readText()) }
        val ok = response?.opt("ok") as? Boolean
        if (UploadPolicy.sessionFailure(code,response?.optString("error"))) {
          run.connection = null
          conn.disconnect()
          if (run.stopped) return true
          val result = if (renewed) Renewal.SIGN_IN else renew(context,kind,raw,item)
          trace("$kind renewal=$result")
          return when (result) {
            Renewal.READY -> uploadCurrent(context,kind,run,true)
            Renewal.RETRY -> true
            Renewal.SIGN_IN -> { finish(context,kind,item,"auth"); false }
          }
        }
        val status = UploadPolicy.receipt(code,ok) ?: return true
        if (!run.stopped) finish(context,kind,item,status)
        return false
      } finally { conn.disconnect() }
    }

    private enum class Renewal { READY, RETRY, SIGN_IN }

    // Serialize one-use refresh credentials across slots. Never hold the bridge
    // monitor over network I/O or resurrect a session after logout.
    private fun renew(app: Context, kind: String, raw: String, item: JSONObject): Renewal = synchronized(renewalLock) {
      val prefs = DeviceStore.prefs(app)
      val body = item.getJSONObject("body")
      val original: String
      val saved: JSONObject
      synchronized(this) {
        if (prefs.getString(PREFIX+kind,null) != raw) return Renewal.READY
        if (android.os.SystemClock.elapsedRealtime() < foregroundUntil) return Renewal.RETRY
        original = prefs.getString(SESSION,null) ?: return Renewal.SIGN_IN
        saved = JSONObject(original)
        if (!app.getSystemService(android.app.KeyguardManager::class.java).isDeviceSecure ||
            saved.optString("root") != root || !saved.optBoolean("persist") ||
            saved.optString("token") != body.getString("token") || saved.optString("refreshToken").isBlank() ||
            !saved.has("refreshToken") || saved.isNull("refreshToken")) return Renewal.SIGN_IN
        renewing = true
      }
      fun reject(): Renewal = synchronized(this) {
        if (prefs.getString(SESSION,null) == original) {
          saved.remove("until")
          check(prefs.edit().putString(SESSION,saved.toString()).commit())
        }
        Renewal.SIGN_IN
      }
      try {
        val conn = URL(root + "/v1/auth/refresh").openConnection() as HttpURLConnection
        val out = try {
          conn.instanceFollowRedirects = false
          conn.requestMethod = "POST"
          conn.connectTimeout = 10000
          conn.readTimeout = 15000
          conn.doOutput = true
          conn.setRequestProperty("Content-Type","application/json")
          conn.outputStream.use { it.write(JSONObject().put("refreshToken",saved.getString("refreshToken")).toString().toByteArray()) }
          if (conn.responseCode in listOf(401,403)) return reject()
          if (conn.responseCode != 200) return Renewal.RETRY
          conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
        } finally { conn.disconnect() }
        val profile = out.optJSONObject("activeProfile") ?: return reject()
        if (!out.optBoolean("ok") || out.optBoolean("requiresPasswordChange",true) ||
            profile.optString("profileId") != body.getString("profileId") ||
            profile.optString("tenantId") != body.getString("institutionId") ||
            listOf("token","refreshToken","expiresAt").any { (out.opt(it) as? String).isNullOrBlank() })
          return reject()
        synchronized(this) {
          if (prefs.getString(SESSION,null) != original) return Renewal.RETRY
          val owner=org.json.JSONArray(saved.getString("owner"))
          if (owner.getString(1)!=profile.getString("tenantId") || owner.getString(2)!=profile.getString("profileId") ||
              owner.opt(3)!=profile.opt("campusId") || owner.getString(4)!=profile.getString("roleCode"))
            return reject()
          OfflineAccess.issue(saved,profile)
          val edit = prefs.edit()
          for (slot in kinds) {
            val job = prefs.getString(PREFIX+slot,null)?.let { JSONObject(it) } ?: continue
            val payload = job.optJSONObject("body") ?: continue
            if (job.optString("root") != root || job.has("status") ||
                payload.optString("token") != saved.getString("token") ||
                payload.optString("profileId") != profile.getString("profileId") ||
                payload.optString("institutionId") != profile.getString("tenantId")) continue
            payload.put("token",out.getString("token"))
            edit.putString(PREFIX+slot,job.toString())
          }
          for (field in listOf("token","refreshToken","expiresAt")) saved.put(field,out.getString(field))
          check(edit.putString(SESSION,saved.toString()).commit())
        }
        Renewal.READY
      } finally { renewing = false }
    }
  }

  private class Run {
    @Volatile var stopped = false
    @Volatile var connection: HttpURLConnection? = null
  }
  private val running = mutableMapOf<Int,Run>()

  override fun onStartJob(params: JobParameters): Boolean {
    val kind = kinds.firstOrNull { params.jobId in jobs(it) } ?: return false
    val run = Run()
    running[params.jobId] = run
    Thread {
      val retry = tryUpload(applicationContext,kind,run)
      Handler(Looper.getMainLooper()).post {
        if (running[params.jobId] === run) {
          running.remove(params.jobId)
          val fallback = retry && !handoff(applicationContext,kind,params)
          trace("$kind job finished retry=$retry systemBackoff=$fallback")
          jobFinished(params,fallback)
        }
      }
    }.start()
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    trace("scheduler stopped job=" + params.jobId)
    running.remove(params.jobId)?.let { it.stopped = true; it.connection?.disconnect() }
    return true
  }
}
