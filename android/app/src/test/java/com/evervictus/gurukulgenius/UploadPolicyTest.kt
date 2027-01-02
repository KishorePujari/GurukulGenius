package com.evervictus.gurukulgenius

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UploadPolicyTest {
  @Test fun persistedSchedulerLanesAreUniqueAcrossUpgrades() {
    val ids = (0 until 4 + UploadPolicy.WORKSPACES).flatMap(UploadPolicy::schedulerIds)
    assertEquals(208, ids.toSet().size)
    for (slot in 0..9) assertEquals(listOf(7080+slot,7090+slot),UploadPolicy.schedulerIds(slot))
  }
  @Test fun coalescesRecoveryHints() {
    assertEquals(true,UploadPolicy.acceptSignal(-1,0))
    assertEquals(false,UploadPolicy.acceptSignal(100,300099))
    assertEquals(true,UploadPolicy.acceptSignal(100,300100))
  }
  @Test fun sevenDaysOnlyForPrivateSaves() {
    for (kind in listOf("homework","message")) {
      assertEquals(604800000L,UploadPolicy.retention(kind,"save"))
      assertEquals(28800000L,UploadPolicy.retention(kind,"clear"))
    }
    assertEquals(28800000L,UploadPolicy.retention("attendance","save"))
    assertEquals(86400000L,UploadPolicy.WARNING)
  }
  @Test fun authenticationIsNotPermissionDenial() {
    assertEquals(true,UploadPolicy.sessionFailure(401,null))
    assertEquals(true,UploadPolicy.sessionFailure(403,"Profile unavailable"))
    assertEquals(false,UploadPolicy.sessionFailure(403,"Draft access denied"))
    assertEquals(false,UploadPolicy.sessionFailure(403,"Server draft encryption not configured"))
  }
  @Test fun onlyExplicitRepliesStopRetries() {
    for (code in listOf(-1,0,302,401,404,408,425,429,500,502,503)) {
      assertNull(UploadPolicy.receipt(code,false))
    }
    for (code in listOf(200,204,400,403,409,502)) assertNull(UploadPolicy.receipt(code,null))
    assertNull(UploadPolicy.receipt(200,false))
    assertEquals("ok",UploadPolicy.receipt(200,true))
    assertEquals("conflict",UploadPolicy.receipt(409,false))
    assertEquals("blocked",UploadPolicy.receipt(403,false))
  }

  @Test fun processTimerStopsAfterShortBurst() {
    assertEquals(listOf(10L,20L,40L,80L,null,null),(0..5).map(UploadPolicy::quickDelay))
  }
  @Test fun overnightRetriesStayBoundedAndStaggered() {
    assertEquals(listOf(60L,180L,300L,900L,900L),(0..4).map { UploadPolicy.backgroundDelay(it,false,0) })
    for (attempt in listOf(3,11,1000,Int.MAX_VALUE)) {
      assertEquals(960L,UploadPolicy.backgroundDelay(attempt,false,100))
      assertEquals(1800L,UploadPolicy.backgroundDelay(attempt,true,-1))
      assertEquals(1860L,UploadPolicy.backgroundDelay(attempt,true,60))
    }
    assertEquals(120L,UploadPolicy.backgroundDelay(0,true,60))
  }
}
