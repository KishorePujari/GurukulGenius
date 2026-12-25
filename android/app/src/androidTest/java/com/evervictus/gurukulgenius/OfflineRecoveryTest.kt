package com.evervictus.gurukulgenius

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket
import java.util.UUID
import android.os.Build
import androidx.work.WorkManager
import android.app.ActivityManager

class OfflineRecoveryTest {
  @Test fun expirePausesAllQueuesWithoutTokensOrDeadlineChanges() {
    assertTrue(Build.FINGERPRINT.contains("generic") || Build.MODEL.contains("sdk"))
    assertEquals("http://localhost:18371",BuildConfig.API_ROOT)
    val app=InstrumentationRegistry.getInstrumentation().targetContext
    val prefs=DeviceStore.prefs(app)
    val slots=listOf("attendance","homework","message","workflows")
    assertFalse(prefs.contains(OfflineJob.SESSION) || prefs.contains(OfflineJob.REAUTH) ||
      slots.any { prefs.contains("offline:$it") })
    val until=System.currentTimeMillis()+60000
    try {
      val edit=prefs.edit().putString(OfflineJob.SESSION,JSONObject().put("owner","test").put("draftSession","scope").toString())
      for(kind in slots)edit.putString("offline:$kind",JSONObject().put("kind",kind).put("expires",until)
        .put("body",JSONObject().put("token","fixture")).toString())
      assertTrue(edit.commit())
      repeat(2){OfflineJob.command(app,JSONObject().put("op","expire"))}
      for(kind in slots){
        val record=JSONObject(prefs.getString("offline:$kind",null)!!)
        assertEquals("auth",record.getString("status"))
        assertFalse(record.getJSONObject("body").has("token"))
        assertEquals(until,record.getLong("expires"))
      }
    } finally { OfflineJob.command(app,JSONObject().put("op","clear")) }
  }

  @Test fun draftSurvivesSessionExpiryAndWarnsWithoutNetwork() {
    assertTrue(Build.FINGERPRINT.contains("generic") || Build.MODEL.contains("sdk"))
    assertEquals("http://localhost:18371",BuildConfig.API_ROOT)
    val app = InstrumentationRegistry.getInstrumentation().targetContext
    val prefs = DeviceStore.prefs(app)
    val manager = app.getSystemService(android.app.NotificationManager::class.java)
    val slot = "offline:homework"
    assertFalse(prefs.contains(slot) || prefs.contains(OfflineJob.SESSION))
    val id = UUID.randomUUID().toString()
    val deadline = System.currentTimeMillis()+604800000L
    val body = JSONObject().put("action","save").put("kind","homework").put("revision",id)
      .put("token","expired-test-token").put("profileId","fixture")
    val job = JSONObject().put("kind","homework").put("body",body).put("id",id)
      .put("op","queue").put("root",BuildConfig.API_ROOT).put("expires",deadline)
    try {
      prefs.edit().putString(OfflineJob.SESSION,JSONObject().put("owner","fixture")
        .put("draftSession","local-id").toString()).commit()
      assertEquals("pending",OfflineJob.command(app,job))
      OfflineJob.command(app,JSONObject().put("op","expire"))
      val paused=JSONObject(prefs.getString(slot,null)!!)
      assertEquals("auth",paused.getString("status"))
      assertFalse(paused.getJSONObject("body").has("token"))
      assertFalse(prefs.contains(OfflineJob.SESSION))
      assertEquals(deadline,paused.getLong("expires"))
      assertEquals("local-id",JSONObject(prefs.getString(OfflineJob.REAUTH,null)!!).getString("draftSession"))
      paused.put("expires",System.currentTimeMillis()+60000)
      prefs.edit().putString(slot,paused.toString()).commit()
      DraftReminder.schedule(app,"homework",paused)
      for (i in 1..50) {
        if (manager.activeNotifications.any { it.id == 8620 }) break
        Thread.sleep(200)
      }
      assertTrue(manager.activeNotifications.any { it.id == 8620 })
      OfflineJob.command(app,job.put("op","cancel"))
      Thread.sleep(500)
      assertFalse(manager.activeNotifications.any { it.id == 8620 })
    } finally { OfflineJob.command(app,JSONObject().put("op","clear")) }
  }
  @Test fun recoversAfterOutageWithoutAnotherNetworkEvent() = outage(false)
  @Test fun restoresMissingJobAfterUpdate() = outage(true)

  @Test fun longOutage() = outage(false,120000L)
  @Test fun automaticRetryAfterServiceStops() = outage(false,12500L,true)

  @Test fun workerPersistsConnectedSuccessorWithoutTimer() {
    assertTrue(Build.FINGERPRINT.contains("generic") || Build.MODEL.contains("sdk"))
    assertEquals("http://localhost:18371",BuildConfig.API_ROOT)
    val app=InstrumentationRegistry.getInstrumentation().targetContext
    val prefs=DeviceStore.prefs(app)
    val manager=WorkManager.getInstance(app)
    val key="offline:homework"
    val id=UUID.randomUUID().toString()
    val body=JSONObject().put("kind","homework").put("action","save").put("revision",id).put("token","fixture")
    val raw=JSONObject().put("kind","homework").put("id",id).put("root",BuildConfig.API_ROOT)
      .put("expires",System.currentTimeMillis()+600000L).put("body",body).toString()
    assertFalse(prefs.contains(key))
    try {
      // Seed directly so no quick retry timer can rescue a failed worker handoff.
      assertTrue(prefs.edit().putString(key,raw).commit())
      assertTrue(SyncWorker.enqueue(app,1,true) {})
      for (i in 1..100) {
        val children=manager.getWorkInfosForUniqueWork("offline-1-retry-0").get().filterNot { it.state.isFinished }
        if (children.isNotEmpty()) {
          val child=children.single()
          assertEquals(androidx.work.NetworkType.CONNECTED,child.constraints.requiredNetworkType)
          assertTrue(child.nextScheduleTimeMillis > System.currentTimeMillis())
          assertEquals(raw,prefs.getString(key,null))
          return
        }
        Thread.sleep(250)
      }
      fail("Missing persisted worker retry")
    } finally {
      OfflineJob.command(app,JSONObject().put("op","cancel").put("kind","homework").put("id",id))
    }
  }

  private fun outage(recover: Boolean, duration: Long = 12500L, stop: Boolean = false) {
    // Do not touch real app slots or send a test token outside the emulator.
    assertTrue(Build.FINGERPRINT.contains("generic") || Build.MODEL.contains("sdk"))
    assertEquals("http://localhost:18371",BuildConfig.API_ROOT)
    val app = InstrumentationRegistry.getInstrumentation().targetContext
    val id = UUID.randomUUID().toString()
    val body = JSONObject().put("revision",id).put("kind","homework").put("action","save")
      .put("token","test-only").put("profileId","fixture").put("fields",JSONObject().put("title","Test"))
    val job = JSONObject().put("op","queue").put("kind","homework").put("id",id)
      .put("expires",System.currentTimeMillis()+duration+180000).put("root",BuildConfig.API_ROOT).put("body",body)
    fun command(op:String) = OfflineJob.command(app,job.put("op",op))
    assertFalse(DeviceStore.prefs(app).contains("offline:homework"))
    val work = WorkManager.getInstance(app)
    fun serviceRunning() = app.getSystemService(ActivityManager::class.java)
      .getRunningServices(50).any { it.service.className == SaveSyncService::class.java.name && it.foreground }
    try {
      assertEquals("pending",command("queue"))
      SaveSyncService.start(app)
      Thread.sleep(duration)
      assertEquals("pending",command("status"))
      assertTrue(serviceRunning())
      if (stop) {
        app.stopService(android.content.Intent(app,SaveSyncService::class.java))
        Thread.sleep(500)
        assertFalse(serviceRunning())
      }
      val names=listOf("offline-1","offline-1-retry-0","offline-1-retry-1")
      assertTrue(names.any { name -> work.getWorkInfosForUniqueWork(name).get().any { !it.state.isFinished } })
      if (recover) {
        names.forEach { work.cancelUniqueWork(it).result.get() }
        OfflineJob.recover(app)
      }
      ServerSocket().use { server ->
        server.reuseAddress=true
        server.bind(java.net.InetSocketAddress(InetAddress.getByName("127.0.0.1"),18371),4)
        server.soTimeout=100000
        server.accept().use { socket ->
          socket.soTimeout=5000
          val reader=socket.getInputStream().bufferedReader()
          assertTrue(reader.readLine().startsWith("POST /v1/sync-telemetry/draft "))
          var length=0
          while(true) {
            val header=reader.readLine()
            if(header.isEmpty()) break
            if(header.startsWith("Content-Length:",true)) length=header.substringAfter(':').trim().toInt()
          }
          assertTrue(length in 1..4096)
          val data=CharArray(length)
          reader.readFullyForTest(data)
          assertEquals(id,JSONObject(String(data)).getString("revision"))
          socket.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}".toByteArray())
        }
        Thread.sleep(1500)
        assertEquals("ok",command("status"))
        server.soTimeout=2000
        try { server.accept().close();fail("Duplicate upload") } catch (_:java.net.SocketTimeoutException) {}
        assertFalse(serviceRunning())
      }
    } finally { command("cancel") }
  }

  private fun java.io.Reader.readFullyForTest(data:CharArray) {
    var offset=0
    while(offset<data.size) {
      val n=read(data,offset,data.size-offset)
      check(n>0)
      offset+=n
    }
  }
}
