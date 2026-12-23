package com.evervictus.gurukulgenius

import android.app.*
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

// Only started from a visible save. Keep the existing retry timer alive briefly;
// WorkManager owns recovery after this service stops.
class SaveSyncService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val timeout = Runnable {
    OfflineJob.trace("foreground window ended")
    stopSelf()
  }
  private var disconnectedSince = 0L
  private val check = object : Runnable {
    override fun run() {
      if (!runCatching { OfflineJob.pending(applicationContext) }.getOrDefault(false)) {
        stopSelf()
        return
      }
      val now = android.os.SystemClock.elapsedRealtime()
      val connected = getSystemService(ConnectivityManager::class.java).activeNetwork != null
      if (connected) disconnectedSince = 0L
      else if (disconnectedSince == 0L) disconnectedSince = now
      if (!connected && now - disconnectedSince >= 15000L) stopSelf()
      else handler.postDelayed(this,3000L)
    }
  }

  override fun onBind(intent: Intent?) = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == DEFER) {
      stopSelf(startId)
      return START_NOT_STICKY
    }
    runCatching {
      startForeground(8599,notification(this,true))
      OfflineJob.trace("foreground sync started")
      handler.removeCallbacksAndMessages(null)
      handler.postDelayed(check,3000L)
      disconnectedSince = 0L
      handler.postDelayed(timeout,java.util.concurrent.TimeUnit.MINUTES.toMillis(5))
    }.onFailure {
      OfflineJob.trace("foreground unavailable: " + it.javaClass.simpleName)
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    stopForeground(STOP_FOREGROUND_REMOVE)
    OfflineJob.trace("foreground sync stopped")
    super.onDestroy()
  }

  companion object {
    private const val CHANNEL = "gg_saved_work"
    private const val DEFER = "defer"
    fun start(context: Context) {
      runCatching {
        ContextCompat.startForegroundService(context,Intent(context,SaveSyncService::class.java))
      }.onFailure { OfflineJob.trace("foreground deferred: " + it.javaClass.simpleName) }
    }
    fun notification(context: Context, canDefer: Boolean = false): Notification {
      if (Build.VERSION.SDK_INT >= 26) context.getSystemService(NotificationManager::class.java)
        .createNotificationChannel(NotificationChannel(CHANNEL,context.getString(R.string.sync_channel),
          NotificationManager.IMPORTANCE_LOW))
      return NotificationCompat.Builder(context,CHANNEL)
        .apply {
          if (canDefer) {
            val intent = Intent(context,SaveSyncService::class.java).setAction(DEFER)
            val later = PendingIntent.getService(context,8599,intent,PendingIntent.FLAG_IMMUTABLE)
            addAction(android.R.drawable.ic_menu_close_clear_cancel,context.getString(R.string.sync_later),later)
          }
        }
        .setSmallIcon(android.R.drawable.stat_notify_sync)
        .setContentTitle(context.getString(R.string.sync_active))
        .setContentText(context.getString(R.string.sync_detail))
        .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).build()
    }
  }
}
