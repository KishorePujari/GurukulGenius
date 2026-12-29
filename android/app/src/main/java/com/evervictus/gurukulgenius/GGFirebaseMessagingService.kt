package com.evervictus.gurukulgenius

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class GGFirebaseMessagingService : FirebaseMessagingService() {
  override fun onNewToken(token: String) {
    super.onNewToken(token)
    DeviceStore.savePushToken(this, token)
  }

  override fun onMessageReceived(message: RemoteMessage) {
    super.onMessageReceived(message)
    val data = message.data
    if ("gg_sync" in data && data["gg_sync"] != "changes-v1") {
      if (data["gg_sync"] == "recover-v1") OfflineJob.signal(applicationContext)
      return
    }
    data["gg_refresh"]?.takeIf {
      it.matches(Regex("(homework|timetable|roster|notices|marks_entry|planning|transport|hostel|library|school_store):[a-f0-9]{32}:[a-f0-9]{32}"))
    }?.let { hint ->
      val prefs = getSharedPreferences("sync_hints", MODE_PRIVATE)
      val key = hint.substringBeforeLast(':')
      val recent = prefs.getString("recent", null)?.split(',') ?: prefs.all.values.filterIsInstance<String>()
      val updated = (recent.filterNot { it.substringBeforeLast(':') == key } + hint).takeLast(40)
      prefs.edit().clear().putString("recent", updated.joinToString(",")).apply()
    }
    if ("gg_sync" in data) return
    OfflineJob.signal(applicationContext)
    val title = message.notification?.title
      ?: data["title"]
      ?: "Gurukul Genius"
    val body = message.notification?.body
      ?: data["body"]
      ?: "You have a new update"
    val deepLink = data["deep_link"]
      ?: data["url"]
    val threadId = data["threadId"]
      ?: data["thread_id"]
    val messageId = data["messageId"]
      ?: data["message_id"]
    val notificationCode = data["notificationCode"]
      ?: data["notification_code"]
      ?: data["event_code"]
    val notificationType = data["threadType"]
      ?: data["thread_type"]
      ?: notificationCode

    fun notifyDevice() {
      PushNotificationHelper.createChannel(applicationContext)
      PushNotificationHelper.show(
      context = applicationContext,
      title = title,
      body = body,
      deepLink = deepLink,
      threadId = threadId,
      messageId = messageId,
      notificationCode = notificationCode,
      notificationType = notificationType
      )
    }
    if (notificationCode == "DIRECT_MESSAGE" && deepLink == "notifications_communication.html?view=messages") {
      MainActivity.foregroundMessage(::notifyDevice)
    } else notifyDevice()
  }

  override fun onDeletedMessages() {
    OfflineJob.signal(applicationContext)
  }
}
