package com.evervictus.gurukulgenius

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.*
import java.util.concurrent.TimeUnit
import org.json.JSONObject

class DraftReminder(app: Context, params: WorkerParameters) : Worker(app,params) {
  companion object {
    private const val CHANNEL = "gg_draft_expiry"
    private fun number(kind: String) = if (kind == "homework") 8620 else 8621

    fun cancel(context: Context, kind: String) {
      if (kind !in listOf("homework","message")) return
      runCatching {
        context.getSystemService(NotificationManager::class.java).cancel(number(kind))
        WorkManager.getInstance(context).cancelUniqueWork("expiry-$kind")
      }.onFailure { OfflineJob.trace("draft reminder cancellation deferred") }
    }

    fun schedule(context: Context, kind: String, item: JSONObject) {
      if (kind == "attendance" || item.optJSONObject("body")?.optString("action") != "save") return
      runCatching {
        val expires = item.getLong("expires")
        val remaining = expires - System.currentTimeMillis()
        val manager = WorkManager.getInstance(context)
        fun request(delay: Long, cleanup: Boolean) = OneTimeWorkRequestBuilder<DraftReminder>()
          .setInputData(workDataOf("kind" to kind,"expires" to expires,"cleanup" to cleanup))
          .setInitialDelay(delay.coerceAtLeast(0),TimeUnit.MILLISECONDS).build()
        context.getSystemService(NotificationManager::class.java).cancel(number(kind))
        manager.enqueueUniqueWork("expiry-$kind",ExistingWorkPolicy.REPLACE,listOf(
          request(remaining-UploadPolicy.WARNING,false),request(remaining,true)))
      }.onFailure { OfflineJob.trace("draft reminder unavailable") }
    }
  }

  override fun doWork(): Result = synchronized(OfflineJob) {
    val kind = inputData.getString("kind") ?: return Result.failure()
    if (kind !in listOf("homework","message")) return Result.failure()
    val prefs = DeviceStore.prefs(applicationContext)
    val slot = "offline:$kind"
    val item = prefs.getString(slot,null)?.let { JSONObject(it) } ?: return Result.success()
    val expires = inputData.getLong("expires",0L)
    if (item.optLong("expires") != expires || item.optString("status") == "ok") return Result.success()
    val manager = applicationContext.getSystemService(NotificationManager::class.java)
    val remaining = expires-System.currentTimeMillis()
    if (remaining <= 0) {
      manager.cancel(number(kind))
      if (!prefs.edit().remove(slot).commit()) return Result.retry()
      return Result.success()
    }
    if (inputData.getBoolean("cleanup",false) || remaining > UploadPolicy.WARNING) return Result.retry()
    if (!manager.areNotificationsEnabled() || (Build.VERSION.SDK_INT >= 33 &&
        applicationContext.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED))
      return Result.success()
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(
      CHANNEL,applicationContext.getString(R.string.expiry_channel),NotificationManager.IMPORTANCE_DEFAULT))
    val open = PendingIntent.getActivity(applicationContext,number(kind),
      Intent(applicationContext,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(applicationContext,CHANNEL)
      .setSmallIcon(android.R.drawable.stat_notify_sync).setContentIntent(open)
      .setContentTitle(applicationContext.getString(R.string.expiry_title))
      .setContentText(applicationContext.getString(R.string.expiry_message))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setTimeoutAfter(remaining).setAutoCancel(true).build()
    manager.notify(number(kind),notification)
    Result.success()
  }
}
