package com.evervictus.gurukulgenius

internal object UploadPolicy {
  const val WORKSPACES = 100
  // Preserve both persisted retry lanes of the original ten jobs.
  fun schedulerIds(slot: Int): List<Int> {
    require(slot in 0 until 4 + WORKSPACES)
    if (slot < 10) return listOf(7080 + slot, 7090 + slot)
    val first = 7100 + 2 * (slot - 10)
    return listOf(first, first + 1)
  }
  fun acceptSignal(last: Long, now: Long) = last < 0 || now < last || now - last >= 300000L
  const val HOUR = 3600000L
  const val DRAFT_TTL = 7 * 24 * HOUR
  const val WARNING = 24 * HOUR
  fun retention(kind: String, action: String?) =
    if (kind in listOf("homework","message") && action == "save") DRAFT_TTL else 8 * HOUR

  fun sessionFailure(code: Int, error: String?) =
    code == 401 || (code == 403 && error == "Profile unavailable")

  // No status line, redirects, proxy errors and malformed success responses
  // are not acknowledgements. Only an explicit application rejection is final.
  fun receipt(code: Int, ok: Boolean?): String? = when {
    code in 200..299 && ok == true -> "ok"
    code == 409 && ok == false -> "conflict"
    code in listOf(400,403,413,422) && ok == false -> "blocked"
    else -> null
  }

  // Fast retries are process-local only. Never poll indefinitely alongside WorkManager.
  fun quickDelay(attempt: Int): Long? = if (attempt in 0..3) 10L shl attempt else null

  fun backgroundDelay(attempt: Int, lowBattery: Boolean, jitter: Int): Long {
    val base = when (attempt) {
      0 -> 60L
      1 -> 180L
      2 -> 300L
      else -> 900L
    }
    // Spread recovery traffic across schools without delaying short outages.
    return (if (lowBattery) base * 2 else base) +
      if (attempt >= 2) jitter.coerceIn(0,60) else 0
  }
}
