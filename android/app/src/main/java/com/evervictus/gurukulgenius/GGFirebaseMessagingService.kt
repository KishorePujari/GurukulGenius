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
    val title = message.notification?.title
      ?: message.data["title"]
      ?: "Gurukul Genius"
    val body = message.notification?.body
      ?: message.data["body"]
      ?: "You have a new update"
    val deepLink = message.data["deep_link"]
      ?: message.data["url"]

    PushNotificationHelper.createChannel(this)
    PushNotificationHelper.show(this, title, body, deepLink)
  }
}
