package com.evervictus.gurukulgenius

import android.app.*
import android.content.Intent
import android.location.*
import android.os.*
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class TripLocationService : Service(), LocationListener {
  companion object {
    @Volatile var trip: String? = null
    @Volatile var state = "Stopped"
  }
  private val handler = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val gps by lazy { getSystemService(LocationManager::class.java) }
  private lateinit var scope: JSONObject
  private var last: Location? = null
  private var busy = false
  @Volatile private var stopped = false
  override fun onBind(intent: Intent?) = null

  @android.annotation.SuppressLint("MissingPermission")
  override fun onStartCommand(intent: Intent?,flags: Int,startId: Int): Int {
    if (intent?.action == "stop" || intent == null) { stopSelf(); return START_NOT_STICKY }
    if (::scope.isInitialized) return START_NOT_STICKY
    try {
      scope = JSONObject(intent.getStringExtra("scope")!!)
      if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java)
        .createNotificationChannel(NotificationChannel("trip","Bus location",NotificationManager.IMPORTANCE_LOW))
      val stop = PendingIntent.getService(this,0,Intent(this,javaClass).setAction("stop"),PendingIntent.FLAG_IMMUTABLE)
      startForeground(8611,NotificationCompat.Builder(this,"trip").setSmallIcon(android.R.drawable.ic_menu_mylocation)
        .setContentTitle("Bus location sharing active").setContentText("Sharing during this trip only")
        .setOngoing(true).addAction(android.R.drawable.ic_delete,"Stop sharing",stop).build())
      trip = scope.getString("trip")
      state = "Waiting for GPS"
      check(gps.isProviderEnabled(LocationManager.GPS_PROVIDER))
      gps.requestLocationUpdates(LocationManager.GPS_PROVIDER,12000L,0f,this)
      handler.postDelayed({ stopSelf() },7200000)
    } catch (_: Exception) { stopSelf() }
    return START_NOT_STICKY
  }
  override fun onProviderDisabled(provider: String) { stopSelf() }
  override fun onProviderEnabled(provider: String) {}
  override fun onStatusChanged(provider: String?,status: Int,extras: Bundle?) {}
  override fun onLocationChanged(fix: Location) {
    if (busy || stopped || !fix.hasAccuracy() || fix.accuracy>200 ||
      SystemClock.elapsedRealtimeNanos()-fix.elapsedRealtimeNanos>30000000000L) return
    last?.let {
      val moving = it.distanceTo(fix)>maxOf(20f,fix.accuracy)
      if ((fix.elapsedRealtimeNanos-it.elapsedRealtimeNanos)/1000000 < (if (moving) 12000 else 60000)) return
    }
    busy = true
    worker.execute {
      val status = runCatching {
        val auth = JSONObject(DeviceStore.prefs(this).getString(OfflineJob.SESSION,null) ?: return@runCatching 401)
        if (auth.getString("session")!=scope.getString("session") || auth.optString("root")!=BuildConfig.API_ROOT)
          return@runCatching 401
        send(fix)
      }.getOrDefault(503)
      handler.post {
        if (!stopped) {
          busy=false
          when {
            status==200 -> { last=fix; state="Sharing bus location" }
            status>=500 || status==429 -> state="Waiting for school service"
            else -> stopSelf()
          }
        }
      }
    }
  }
  private fun send(fix: Location?): Int {
    val conn = URL(BuildConfig.API_ROOT.trimEnd('/')+"/v1/transport/position").openConnection() as HttpURLConnection
    try {
      if (stopped && fix != null) return 401
      conn.instanceFollowRedirects=false
      conn.connectTimeout=7000
      conn.readTimeout=7000
      conn.requestMethod="POST"
      conn.doOutput=true
      conn.setRequestProperty("Authorization","Bearer "+scope.getString("credential"))
      conn.setRequestProperty("Content-Type","application/json")
      val body=JSONObject(scope.toString()).apply {
        remove("session")
        remove("credential")
        if (fix==null) put("stop",true)
        else {
          put("lat",fix.latitude)
          put("lng",fix.longitude)
          put("accuracy",fix.accuracy.toDouble())
        }
      }
      conn.outputStream.use { it.write(body.toString().toByteArray()) }
      return conn.responseCode
    } finally { conn.disconnect() }
  }
  override fun onDestroy() {
    stopped=true
    handler.removeCallbacksAndMessages(null)
    runCatching { gps.removeUpdates(this) }
    if (::scope.isInitialized) worker.execute {
      runCatching { send(null) }
    }
    worker.shutdown()
    trip=null
    state="Stopped"
    super.onDestroy()
  }
}
