package com.evervictus.gurukulgenius

import org.junit.Assert.assertEquals
import org.junit.Test

class OfflineAccessTest {
  @Test fun enforceBothClocks() {
    val now=1700000000000L
    val day=86400000L
    fun left(wall:Long, elapsed:Long, ttl:Long=day) =
      OfflineAccess.duration(now,now+ttl,now,1000,now+wall,1000+elapsed)
    assertEquals(day,left(0,0))
    assertEquals(1L,left(day-1,0))
    assertEquals(0L,left(day,0))
    assertEquals(0L,left(0,day))
    assertEquals(0L,left(-120001,0))
    assertEquals(0L,left(0,0,7*day+1))
    assertEquals(0L,left(0,0,0))
  }
}
