package com.evervictus.gurukulgenius

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OfflineJob : JobService() {
  companion object {
    private const val PREFIX = "offline:"
    private const val TTL = 8 * 3600000L
    private val kinds = listOf("attendance","homework","message")
    private val root = BuildConfig.API_ROOT.trimEnd('/')
    private fun number(kind: String) = 7080 + kinds.indexOf(kind)

    @Synchronized fun command(context: Context, input: JSONObject): String {
      val prefs = DeviceStore.prefs(context)
      val scheduler = context.getSystemService(JobScheduler::class.java)
      val op = input.getString("op")
      if (op == "clear") {
        val edit = prefs.edit().remove("calendar-summary")
        for (kind in kinds) {
          scheduler.cancel(number(kind))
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
      if (op == "cancel") {
        if (previous?.optString("id") == id) {
          scheduler.cancel(number(kind))
          check(prefs.edit().remove(slot).commit())
        }
        return "ok"
      }
      require(op == "queue" && input.getString("root") == root)
      val url = URL(root)
      require(url.protocol == "https" || (BuildConfig.DEBUG && url.host in listOf("10.0.2.2","localhost")))
      val body = input.getJSONObject("body")
      require(body.getString("token").isNotBlank() && body.getString("profileId").isNotBlank())
      if (kind == "attendance") require(body.getString("requestId") == id && body.has("expectedVersion"))
      else require(body.getString("kind") == kind && body.getString("action") in listOf("save","clear"))
      require(input.getLong("expires") - System.currentTimeMillis() in 1..TTL)
      require(input.toString().length < 1000000)
      if (previous != null && previous.optString("id") == id && previous.has("status")) return previous.getString("status")
      check(prefs.edit().putString(slot,input.toString()).commit())
      val job = JobInfo.Builder(number(kind),ComponentName(context,OfflineJob::class.java))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
        .setBackoffCriteria(30000L,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build()
      check(scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS)
      return "pending"
    }

    @Synchronized private fun finish(context: Context, kind: String, item: JSONObject, status: String) {
      val prefs = DeviceStore.prefs(context)
      val slot = PREFIX + kind
      val current = prefs.getString(slot,null) ?: return
      if (JSONObject(current).getString("id") != item.getString("id")) return
      val receipt = JSONObject().put("id",item.getString("id")).put("status",status)
      check(prefs.edit().putString(slot,receipt.toString()).commit())
    }
  }

  private class Run {
    @Volatile var stopped = false
    @Volatile var connection: HttpURLConnection? = null
  }
  private val running = mutableMapOf<Int,Run>()

  override fun onStartJob(params: JobParameters): Boolean {
    val run = Run()
    running[params.jobId] = run
    Thread {
      val retry = runCatching { upload(kinds[params.jobId - 7080],run) }.getOrDefault(true)
      Handler(Looper.getMainLooper()).post {
        if (running[params.jobId] === run) {
          running.remove(params.jobId)
          jobFinished(params,retry)
        }
      }
    }.start()
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    running.remove(params.jobId)?.let { it.stopped = true; it.connection?.disconnect() }
    return true
  }

  private fun upload(kind: String, run: Run): Boolean {
    val raw = DeviceStore.prefs(this).getString(PREFIX + kind,null) ?: return false
    val item = JSONObject(raw)
    if (item.has("status")) return false
    if (item.getLong("expires") <= System.currentTimeMillis() || item.getString("root") != root) {
      finish(this,kind,item,"expired")
      return false
    }
    val path = if (kind == "attendance") "/attendance/sessions/upsert" else "/sync-telemetry/draft"
    val conn = URL(root + "/v1" + path).openConnection() as HttpURLConnection
    run.connection = conn
    try {
      conn.instanceFollowRedirects = false
      conn.requestMethod = "POST"
      conn.connectTimeout = 12000
      conn.readTimeout = 20000
      conn.doOutput = true
      conn.setRequestProperty("Content-Type","application/json")
      if (run.stopped || DeviceStore.prefs(this).getString(PREFIX + kind,null) != raw) return false
      conn.outputStream.use { it.write(item.getJSONObject("body").toString().toByteArray()) }
      val code = conn.responseCode
      if (code >= 500 || code == 408 || code == 429 || code == 401) return true
      val status = when {
        code == 409 -> "conflict"
        code in 200..299 && JSONObject(conn.inputStream.bufferedReader().use { it.readText() }).optBoolean("ok") -> "ok"
        else -> "blocked"
      }
      if (!run.stopped) finish(this,kind,item,status)
      return false
    } finally { conn.disconnect() }
  }
}
