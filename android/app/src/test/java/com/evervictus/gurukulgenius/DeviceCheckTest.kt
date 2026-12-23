package com.evervictus.gurukulgenius

import org.junit.Assert.*
import org.junit.Test

class DeviceCheckTest {
  @Test fun manufacturerFamiliesShareSettingsGuidance() {
    assertEquals("xiaomi",DeviceCheck.maker(setOf("poco")))
    assertEquals("oppo",DeviceCheck.maker(setOf("oneplus")))
    assertEquals("huawei",DeviceCheck.maker(setOf("honor")))
    assertEquals("vivo",DeviceCheck.maker(setOf("iqoo")))
    assertEquals("other",DeviceCheck.maker(setOf("unknown")))
  }
  @Test fun notificationRequestOnlyWhenAvailable() {
    for (sdk in listOf(24,26,28,32)) assertFalse(DeviceCheck.requestInApp(sdk,false,false,false))
    for (sdk in listOf(33,34,35,36)) {
      assertTrue(DeviceCheck.requestInApp(sdk,false,false,false))
      assertTrue(DeviceCheck.requestInApp(sdk,false,true,true))
      assertFalse(DeviceCheck.requestInApp(sdk,false,true,false))
      assertFalse(DeviceCheck.requestInApp(sdk,true,false,false))
    }
  }

  @Test fun noManufacturerWarningJustForOwningAPhone() {
    assertTrue(DeviceCheck.issues(true,false,false,false,false,true).isEmpty())
    assertEquals(listOf(PhoneIssue.DELAY,PhoneIssue.AUTOSTART),
      DeviceCheck.issues(true,false,false,false,true,true))
    assertEquals(listOf(PhoneIssue.DELAY),DeviceCheck.issues(true,false,false,false,true,false))
  }

  @Test fun settingsAreReevaluatedWithoutDuplicateNotificationWarnings() {
    assertEquals(listOf(PhoneIssue.BATTERY,PhoneIssue.DATA,PhoneIssue.ALERTS),
      DeviceCheck.issues(false,true,true,true,true,false))
    assertEquals(listOf(PhoneIssue.CHANNELS),DeviceCheck.issues(true,true,false,false,false,false))
    assertTrue(DeviceCheck.issues(true,false,false,false,false,false).isEmpty())
  }
}
