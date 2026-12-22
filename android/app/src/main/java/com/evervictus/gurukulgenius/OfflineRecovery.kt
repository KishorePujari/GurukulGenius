package com.evervictus.gurukulgenius

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class OfflineRecovery : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED && intent.action != Intent.ACTION_BOOT_COMPLETED) return
    val pending = goAsync()
    Thread {
      try {
        OfflineJob.recover(context.applicationContext)
      } finally {
        pending.finish()
      }
    }.start()
  }
}
