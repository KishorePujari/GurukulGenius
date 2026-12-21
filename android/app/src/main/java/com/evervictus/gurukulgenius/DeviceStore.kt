package com.evervictus.gurukulgenius

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

object DeviceStore {
  private const val PREF_NAME = "gg_secure_prefs"
  private const val KEY_PUSH_TOKEN = "push_token"
  private const val KEY_SESSION_TOKEN = "session_token"
  private const val KEY_BIOMETRIC_ENABLED = "biometric_enabled"
  private const val KEY_LAST_UNLOCKED_AT = "last_unlocked_at"
  private const val KEY_PENDING_NOTIFICATION_OPEN = "pending_notification_open"

  internal fun prefs(context: Context): android.content.SharedPreferences {
    val app = context.applicationContext
    val mainKey = MasterKey.Builder(app)
      .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
      .build()
    return EncryptedSharedPreferences.create(
      app,
      PREF_NAME,
      mainKey,
      EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
      EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )
  }

  fun savePushToken(context: Context, token: String) {
    prefs(context).edit().putString(KEY_PUSH_TOKEN, token).apply()
  }

  fun getPushToken(context: Context): String {
    return prefs(context).getString(KEY_PUSH_TOKEN, "") ?: ""
  }

  fun saveSessionToken(context: Context, token: String) {
    prefs(context).edit().putString(KEY_SESSION_TOKEN, token).apply()
  }

  fun getSessionToken(context: Context): String {
    return prefs(context).getString(KEY_SESSION_TOKEN, "") ?: ""
  }

  fun setBiometricEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_BIOMETRIC_ENABLED, enabled).apply()
  }

  fun isBiometricEnabled(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_BIOMETRIC_ENABLED, true)
  }

  fun setLastUnlockedAt(context: Context, epochMillis: Long) {
    prefs(context).edit().putLong(KEY_LAST_UNLOCKED_AT, epochMillis).apply()
  }

  fun getLastUnlockedAt(context: Context): Long {
    return prefs(context).getLong(KEY_LAST_UNLOCKED_AT, 0L)
  }

  fun savePendingNotificationOpen(context: Context, payloadJson: String) {
    prefs(context).edit().putString(KEY_PENDING_NOTIFICATION_OPEN, payloadJson).apply()
  }

  fun getPendingNotificationOpen(context: Context): String {
    return prefs(context).getString(KEY_PENDING_NOTIFICATION_OPEN, "") ?: ""
  }

  fun clearPendingNotificationOpen(context: Context) {
    prefs(context).edit().remove(KEY_PENDING_NOTIFICATION_OPEN).apply()
  }
}
