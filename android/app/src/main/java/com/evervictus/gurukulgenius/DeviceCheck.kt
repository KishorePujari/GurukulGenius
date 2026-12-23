package com.evervictus.gurukulgenius

internal enum class PhoneIssue { BATTERY, DATA, DELAY, AUTOSTART, ALERTS, CHANNELS }

internal object DeviceCheck {
  fun maker(brands: Set<String>) = when {
    brands.any { it in setOf("xiaomi","redmi","poco") } -> "xiaomi"
    brands.any { it in setOf("oppo","oneplus","realme") } -> "oppo"
    brands.any { it in setOf("huawei","honor") } -> "huawei"
    brands.any { it in setOf("vivo","iqoo") } -> "vivo"
    else -> listOf("google","samsung").firstOrNull { it in brands } ?: "other"
  }
  fun requestInApp(sdk: Int, granted: Boolean, asked: Boolean, rationale: Boolean) =
    sdk >= 33 && !granted && (!asked || rationale)

  fun issues(alerts: Boolean, muted: Boolean, restricted: Boolean, dataSaver: Boolean,
             delayed: Boolean, xiaomi: Boolean) = buildList {
    if (restricted) add(PhoneIssue.BATTERY)
    if (dataSaver) add(PhoneIssue.DATA)
    if (delayed && !restricted && !dataSaver) add(PhoneIssue.DELAY)
    if (delayed && xiaomi) add(PhoneIssue.AUTOSTART)
    if (!alerts) add(PhoneIssue.ALERTS) else if (muted) add(PhoneIssue.CHANNELS)
  }
}
