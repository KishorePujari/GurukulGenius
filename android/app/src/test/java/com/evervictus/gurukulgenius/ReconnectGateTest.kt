package com.evervictus.gurukulgenius

import org.junit.Assert.assertEquals
import org.junit.Test

class ReconnectGateTest {
  @Test fun sameNetworkResumesOnceWhenBackgroundRestrictionEnds() {
    var calls = 0
    val gate = ReconnectGate<Int> { calls++ }
    gate.update(1,true)
    gate.blocked(1,true)
    gate.update(1,true)
    assertEquals(1,calls)
    gate.blocked(1,false)
    gate.blocked(1,false)
    assertEquals(2,calls)
    gate.blocked(1,true)
    gate.lost(1)
    gate.blocked(1,false)
    assertEquals(2,calls)
  }

  @Test fun validationDuringRestrictionWaitsForPermission() {
    var calls = 0
    val gate = ReconnectGate<Int> { calls++ }
    gate.blocked(1,true)
    gate.update(1,true)
    assertEquals(0,calls)
    gate.blocked(1,false)
    assertEquals(1,calls)
  }
  @Test fun waitsForValidationAndRetriesAfterLoss() {
    var calls = 0
    val gate = ReconnectGate<Int> { calls++ }
    gate.update(1, false)
    assertEquals(0, calls)
    gate.update(1, true)
    gate.update(1, true)
    assertEquals(1, calls)
    gate.update(1, false)
    gate.update(1, true)
    assertEquals(2, calls)
  }

  @Test fun lateLossOfOldNetworkDoesNotDuplicateNewNetworkAttempt() {
    var calls = 0
    val gate = ReconnectGate<String> { calls++ }
    gate.update("wifi", true)
    gate.update("cell", true)
    gate.update("wifi", false)
    gate.update("cell", true)
    assertEquals(2, calls)
  }
}
