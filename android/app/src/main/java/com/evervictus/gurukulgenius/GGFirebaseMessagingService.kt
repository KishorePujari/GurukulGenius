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
    if ("gg_sync" in data) {
      if (data["gg_sync"] == "recover-v1") OfflineJob.signal(applicationContext)
      return
    }
    // A visible school update is also evidence that connectivity may have returned.
    data["gg_refresh"]?.takeIf {
      it.matches(Regex("(homework|timetable|roster|notices):[a-f0-9]{32}:[a-f0-9]{32}"))
    }?.let { hint ->
      getSharedPreferences("sync_hints", MODE_PRIVATE).edit()
        .putString(hint.substringBefore(':'), hint).apply()
    }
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

    PushNotificationHelper.createChannel(this)
    PushNotificationHelper.show(
      context = this,
      title = title,
      body = body,
      deepLink = deepLink,
      threadId = threadId,
      messageId = messageId,
      notificationCode = notificationCode,
      notificationType = notificationType
    )
  }

  override fun onDeletedMessages() {
    OfflineJob.signal(applicationContext)
  }
}
