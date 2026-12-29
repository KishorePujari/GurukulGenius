package com.evervictus.gurukulgenius

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object PushNotificationHelper {
  const val CHANNEL_ID = "gg_general"
  const val CHANNEL_HOMEWORK = "gg_homework"
  const val CHANNEL_CIRCULAR = "gg_circular"
  const val CHANNEL_NOTICE = "gg_notice"
  const val CHANNEL_MESSAGES = "gg_messages"
  private const val CHANNEL_NAME = "Gurukul Notifications"
  private const val CHANNEL_DESC = "General updates and approvals"
  private const val CHANNEL_HOMEWORK_NAME = "Homework Updates"
  private const val CHANNEL_HOMEWORK_DESC = "New homework and academic reminders"
  private const val CHANNEL_CIRCULAR_NAME = "Circulars"
  private const val CHANNEL_CIRCULAR_DESC = "Circulars, acknowledgements, and responses"
  private const val CHANNEL_NOTICE_NAME = "Notice Board"
  private const val CHANNEL_NOTICE_DESC = "Public notices and announcements"

  fun createChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val channels = listOf(
      NotificationChannel(CHANNEL_MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH),
      NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = CHANNEL_DESC
      },
      NotificationChannel(CHANNEL_HOMEWORK, CHANNEL_HOMEWORK_NAME, NotificationManager.IMPORTANCE_HIGH).apply {
        description = CHANNEL_HOMEWORK_DESC
      },
      NotificationChannel(CHANNEL_CIRCULAR, CHANNEL_CIRCULAR_NAME, NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = CHANNEL_CIRCULAR_DESC
      },
      NotificationChannel(CHANNEL_NOTICE, CHANNEL_NOTICE_NAME, NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = CHANNEL_NOTICE_DESC
      }
    )
    mgr.createNotificationChannels(channels)
  }

  private fun resolveChannelId(notificationType: String?): String {
    val type = (notificationType ?: "").trim().uppercase()
    return when {
      type.contains("HOMEWORK") -> CHANNEL_HOMEWORK
      type.contains("CIRCULAR") -> CHANNEL_CIRCULAR
      type.contains("NOTICE") || type.contains("ANNOUNCEMENT") -> CHANNEL_NOTICE
      else -> CHANNEL_ID
    }
  }

  fun show(
    context: Context,
    title: String,
    body: String,
    deepLink: String?,
    threadId: String? = null,
    messageId: String? = null,
    notificationCode: String? = null,
    notificationType: String? = null
  ) {
    if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
    val notificationId = messageId?.hashCode() ?: (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
    val intent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      if (!deepLink.isNullOrBlank()) putExtra("deep_link", deepLink)
      if (!threadId.isNullOrBlank()) putExtra("thread_id", threadId)
      if (!messageId.isNullOrBlank()) putExtra("message_id", messageId)
      if (!notificationCode.isNullOrBlank()) putExtra("notification_code", notificationCode)
      if (!notificationType.isNullOrBlank()) putExtra("notification_type", notificationType)
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      notificationId,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val chat = deepLink == "notifications_communication.html?view=messages" && messageId != null
    val channelId = if (chat) CHANNEL_MESSAGES else resolveChannelId(notificationType ?: notificationCode)
    val contentText = when {
      !threadId.isNullOrBlank() -> body
      !notificationCode.isNullOrBlank() -> "$body (${notificationCode.trim()})"
      else -> body
    }

    val notification = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle(title)
      .setContentText(contentText)
      .setStyle(NotificationCompat.BigTextStyle().bigText(contentText))
      .setAutoCancel(true)
      .setPriority(if (channelId == CHANNEL_HOMEWORK) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
      .setContentIntent(pendingIntent)
      .build()

    if (chat) NotificationManagerCompat.from(context).notify("gg.chat.$messageId", 0, notification)
    else NotificationManagerCompat.from(context).notify(notificationId, notification)
  }
}
