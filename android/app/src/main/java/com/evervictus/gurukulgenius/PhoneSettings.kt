package com.evervictus.gurukulgenius

import android.Manifest
import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import org.json.JSONObject
import android.provider.Settings
import android.view.View
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder

internal class PhoneSettings(private val host: AppCompatActivity, private val ask: () -> Unit) {
  private val banner = host.findViewById<View>(R.id.deviceReminder)
  private val prefs = host.getSharedPreferences("phone-guidance",0)
  private val brands = setOf(Build.BRAND.lowercase(),Build.MANUFACTURER.lowercase())
  private val maker = DeviceCheck.maker(brands)
  private val xiaomi = maker == "xiaomi"
  private val appUri = Uri.parse("package:" + host.packageName)
  private var dialog: AlertDialog? = null
  private var dismissed = false
  private var muted = emptyList<String>()
  private val recheck = Runnable { refresh() }

  init {
    host.findViewById<View>(R.id.reminderLater).setOnClickListener { later() }
  }

  fun stop() {
    banner.removeCallbacks(recheck)
    banner.visibility = View.GONE
    dialog?.dismiss()
    dismissed = false
  }

  private fun later() {
    dismissed = true
    banner.visibility = View.GONE
    banner.removeCallbacks(recheck)
  }

  fun compatibility(): JSONObject = JSONObject().put("platform","android")
    .put("appId",BuildConfig.APPLICATION_ID)
    .put("os",Build.VERSION.SDK_INT).put("build",BuildConfig.VERSION_CODE)
    .put("maker",maker)

  fun health(): JSONObject {
    val alerts = NotificationManagerCompat.from(host).areNotificationsEnabled()
    muted = if (Build.VERSION.SDK_INT >= 26 && alerts) {
      val manager = host.getSystemService(NotificationManager::class.java)
      with(PushNotificationHelper) {
        listOf(CHANNEL_ID,CHANNEL_HOMEWORK,CHANNEL_CIRCULAR,CHANNEL_NOTICE,CHANNEL_MESSAGES)
          .mapNotNull { manager.getNotificationChannel(it) }
          .filter { it.importance == NotificationManager.IMPORTANCE_NONE }.map { it.name.toString() }
      }
    } else emptyList()
    val standby = Build.VERSION.SDK_INT >= 28 && runCatching {
      host.getSystemService(android.app.usage.UsageStatsManager::class.java).appStandbyBucket >=
        android.app.usage.UsageStatsManager.STANDBY_BUCKET_RARE
    }.getOrDefault(false)
    val restricted = standby || Build.VERSION.SDK_INT >= 28 && host.getSystemService(ActivityManager::class.java).isBackgroundRestricted
    val saver = host.getSystemService(ConnectivityManager::class.java).restrictBackgroundStatus ==
      ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED
    return compatibility()
      .put("camera",host.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY))
      .put("biometrics",androidx.biometric.BiometricManager.from(host)
        .canAuthenticate(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK) !=
        androidx.biometric.BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE)
      .put("alerts",if (!alerts) "off" else if (muted.isNotEmpty()) "partial" else "on")
      .put("background",if (Build.VERSION.SDK_INT < 28) "unknown" else if (restricted) "restricted" else "available")
      .put("standbyLimited",standby).put("dataSaver",saver).put("autostartGuide",xiaomi)
      .put("lowPower",host.getSystemService(PowerManager::class.java).isPowerSaveMode)
  }

  fun guide(target: String) {
    val issue = when (target) {
      "alerts" -> if (health().getString("alerts") == "partial") PhoneIssue.CHANNELS else PhoneIssue.ALERTS
      "background" -> PhoneIssue.BATTERY
      "data" -> PhoneIssue.DATA
      "autostart" -> PhoneIssue.AUTOSTART
      else -> error("Unknown setting")
    }
    explain(issue)
  }

  fun refresh() {
    banner.removeCallbacks(recheck)
    if (host.isFinishing || host.isDestroyed || dismissed) return
    val state = health()
    val delayed = runCatching { OfflineJob.hasDelayedWork(host) }.getOrDefault(false)
    val issues = DeviceCheck.issues(state.getString("alerts") != "off",muted.isNotEmpty(),
      state.getString("background") == "restricted",state.getBoolean("dataSaver"),delayed,xiaomi)
    if (issues.isEmpty()) {
      banner.visibility = View.GONE
      return
    }
    val labels = issues.map { host.getString(title(it)) }.toTypedArray()
    host.findViewById<TextView>(R.id.reminderText).text = labels.first()
    host.findViewById<View>(R.id.reminderReview).setOnClickListener {
      if (issues.size == 1) explain(issues.first())
      else dialog = MaterialAlertDialogBuilder(host).setTitle(R.string.phone_settings)
        .setItems(labels) { _, i -> explain(issues[i]) }
        .setNegativeButton(R.string.not_now) { _,_ -> later() }.show()
    }
    banner.visibility = View.VISIBLE
    if (delayed) banner.postDelayed(recheck,15000)
  }

  private fun title(issue: PhoneIssue) = when (issue) {
    PhoneIssue.ALERTS -> R.string.alerts_off
    PhoneIssue.CHANNELS -> R.string.channels_off
    PhoneIssue.BATTERY -> R.string.battery_limit
    PhoneIssue.DATA -> R.string.data_limit
    PhoneIssue.DELAY -> R.string.waiting_work
    PhoneIssue.AUTOSTART -> R.string.auto_start
  }

  private fun explain(issue: PhoneIssue) {
    val request = issue == PhoneIssue.ALERTS && Build.VERSION.SDK_INT >= 33 &&
      DeviceCheck.requestInApp(Build.VERSION.SDK_INT,
        host.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED,
        prefs.getBoolean("asked",false),host.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
    val message = when (issue) {
      PhoneIssue.ALERTS -> host.getString(R.string.alerts_why)
      PhoneIssue.CHANNELS -> host.getString(R.string.channels_why,muted.joinToString())
      PhoneIssue.DATA -> host.getString(R.string.data_why)
      PhoneIssue.AUTOSTART -> host.getString(R.string.auto_start_why)
      else -> buildList {
        if (issue == PhoneIssue.DELAY) add(host.getString(R.string.waiting_why))
        add(host.getString(R.string.battery_why))
        if ("samsung" in brands) add(host.getString(R.string.samsung_hint))
        if (maker in setOf("huawei","oppo","vivo"))
          add(host.getString(R.string.launch_hint))
      }.joinToString("\n\n")
    }
    dialog = MaterialAlertDialogBuilder(host).setTitle(title(issue)).setMessage(message)
      .setNegativeButton(R.string.not_now) { _,_ -> later() }
      .setPositiveButton(if (request) R.string.allow_notifications else R.string.open_settings) { _,_ ->
        if (request) {
          prefs.edit().putBoolean("asked",true).apply()
          ask()
        } else open(issue)
      }.show()
  }

  fun open(issue: PhoneIssue? = null) {
    val targets = buildList {
      when (issue) {
        PhoneIssue.ALERTS, PhoneIssue.CHANNELS -> if (Build.VERSION.SDK_INT >= 26)
          add(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,host.packageName))
        PhoneIssue.DATA -> add(Intent(Settings.ACTION_IGNORE_BACKGROUND_DATA_RESTRICTIONS_SETTINGS,appUri))
        PhoneIssue.BATTERY, PhoneIssue.DELAY -> add(Intent("android.settings.VIEW_ADVANCED_POWER_USAGE_DETAIL",appUri)
          .setPackage("com.android.settings"))
        PhoneIssue.AUTOSTART -> add(Intent("miui.intent.action.OP_AUTO_START").setPackage("com.miui.securitycenter"))
        null -> Unit
      }
      add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,appUri))
    }
    for (intent in targets) {
      if (runCatching { host.startActivity(intent) }.isSuccess) return
    }
    Toast.makeText(host,R.string.settings_fallback,Toast.LENGTH_LONG).show()
  }
}
