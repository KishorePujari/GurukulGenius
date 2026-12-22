package com.evervictus.gurukulgenius

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket
import java.util.UUID
import android.os.Build
import android.app.job.JobScheduler

class OfflineRecoveryTest {
  @Test fun recoversAfterOutageWithoutAnotherNetworkEvent() {
    // Do not touch real app slots or send a test token outside the emulator.
    assertTrue(Build.FINGERPRINT.contains("generic") || Build.MODEL.contains("sdk"))
    assertEquals("http://localhost:18371",BuildConfig.API_ROOT)
    val app = InstrumentationRegistry.getInstrumentation().targetContext
    val id = UUID.randomUUID().toString()
    val body = JSONObject().put("revision",id).put("kind","homework").put("action","save")
      .put("token","test-only").put("profileId","fixture").put("fields",JSONObject().put("title","Test"))
    val job = JSONObject().put("op","queue").put("kind","homework").put("id",id)
      .put("expires",System.currentTimeMillis()+120000).put("root",BuildConfig.API_ROOT).put("body",body)
    fun command(op:String) = OfflineJob.command(app,job.put("op",op))
    assertFalse(DeviceStore.prefs(app).contains("offline:homework"))
    try {
      assertEquals("pending",command("queue"))
      Thread.sleep(12500)
      assertEquals("pending",command("status"))
      val scheduler=app.getSystemService(JobScheduler::class.java)
      assertTrue(listOf(7081,7091).any { scheduler.getPendingJob(it)?.isPersisted == true })
      scheduler.cancel(7081)
      scheduler.cancel(7091)
      OfflineJob.recover(app)
      assertTrue(listOf(7081,7091).any { scheduler.getPendingJob(it)?.isPersisted == true })
      ServerSocket(18371,4,InetAddress.getByName("127.0.0.1")).use { server ->
        server.soTimeout=50000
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
