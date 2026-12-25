package com.evervictus.gurukulgenius

import android.os.SystemClock
import org.json.JSONObject

internal object OfflineAccess {
  private const val DAY = 86400000L

  // Profile must come from native gateway response, never WebView metadata.
  fun issue(record: JSONObject, profile: JSONObject) {
    val days = profile.optInt("offlineAccessDays")
    val verified = profile.optLong("verifiedAtMs")
    val now = System.currentTimeMillis()
    require(days in 1..7 && verified in (now-300000)..(now+300000))
    record.put("verified",verified).put("until",verified+days*DAY)
      .put("wall",now).put("elapsed",SystemClock.elapsedRealtime())
      .put("boundOwner",record.getString("owner"))
  }

  fun remaining(record: JSONObject, now: Long = System.currentTimeMillis(),
                uptime: Long = SystemClock.elapsedRealtime()): Long {
    val verified = record.optLong("verified")
    val until = record.optLong("until")
    val wall = record.optLong("wall")
    val elapsed = record.optLong("elapsed")
    if (record.optString("owner").isBlank() || record.optString("boundOwner") != record.optString("owner")) return 0
    return duration(verified,until,wall,elapsed,now,uptime)
  }

  fun duration(verified:Long, until:Long, wall:Long, elapsed:Long, now:Long, uptime:Long): Long {
    if (verified <= 0 || until-verified !in 1..7*DAY || wall <= 0 || elapsed <= 0 ||
        now < wall-120000) return 0
    val age = maxOf(0L,now-wall,uptime-elapsed)
    return (until-maxOf(now,verified+age)).coerceAtLeast(0)
  }
}
