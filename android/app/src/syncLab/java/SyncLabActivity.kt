package com.evervictus.gurukulgenius

import android.app.Activity
import android.os.Bundle
import android.widget.TextView
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

// Separate debug application. No login, user-entered content or production endpoint.
class SyncLabActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    check(BuildConfig.DEBUG && packageName.endsWith(".synclab") && BuildConfig.API_ROOT == "http://localhost:39171")
    val label = TextView(this).apply { text = "Background sync test\nSynthetic data only"; textSize = 20f }
    setContentView(label)
    if (state != null) return
    fun uuid() = UUID.randomUUID().toString()
    val school = uuid()
    val owner = uuid()
    val campus = uuid()
    listOf("PARENT","TEACHER").forEachIndexed { index, role ->
      val id = uuid()
      val now = System.currentTimeMillis()
      val workspace = JSONObject().put("institutionId",school).put("campusId",campus)
        .put("role",role).put("profileId",if(index == 0) owner else uuid())
      val item = JSONObject().put("requestId",id).put("campusId",campus).put("recorded",now)
        .put("op","ticket").put("title","Sync lab").put("message","Synthetic only")
        .put("priority","Normal").put("department","General")
      if(index == 0) {
        val child = uuid()
        workspace.put("studentId",child)
        item.put("studentId",child)
      }
      val body = JSONObject().put("token","synthetic-only").put("requestId",id)
        .put("institutionId",school).put("profileId",owner).put("workspace",workspace)
        .put("items",JSONArray().put(item))
      val job = JSONObject().put("id",id).put("kind","workspace${index+2}").put("op","queue")
        .put("body",body).put("expires",now+600000L).put("root",BuildConfig.API_ROOT)
      label.append("\n"+role+": "+OfflineJob.command(this,job))
    }
    if (OfflineJob.pending(this)) SaveSyncService.start(this)
    label.postDelayed({ moveTaskToBack(true) },3000)
  }
}
