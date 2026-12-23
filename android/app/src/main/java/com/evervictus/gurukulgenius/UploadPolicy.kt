package com.evervictus.gurukulgenius

internal object UploadPolicy {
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

  fun delaySeconds(attempt: Int) = (10L shl attempt.coerceIn(0,5)).coerceAtMost(300L)
}
