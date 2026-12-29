package com.evervictus.gurukulgenius

import android.content.Context
import android.util.Base64
import androidx.room.*
import net.zetetic.database.sqlcipher.SupportOpenHelperFactory
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID

@Entity(tableName="records")
data class LocalRecord(@PrimaryKey val id:String, val revision:String, val expires:Long,
                       val feed:Boolean, val payload:String)

@Dao
interface RecordDao {
  @Query("SELECT * FROM records WHERE id=:id") fun find(id:String):LocalRecord?
  @Insert(onConflict=OnConflictStrategy.REPLACE) fun put(row:LocalRecord)
  @Query("DELETE FROM records WHERE id=:id") fun remove(id:String)
  @Query("DELETE FROM records WHERE expires<=:now") fun expire(now:Long)
  @Query("SELECT id, length(CAST(payload AS BLOB)) AS bytes FROM records WHERE feed=1 ORDER BY expires DESC,id")
  fun budget():List<Size>
  data class Size(val id:String,val bytes:Int)
}

@Database(entities=[LocalRecord::class],version=1,exportSchema=false)
abstract class OfflineDatabase:RoomDatabase(){
  abstract fun records():RecordDao
}

// Access only from the single database executor. No caller-supplied path or key.
class OfflineRecords(private val context:Context) {
  private var open:OfflineDatabase?=null
  private var name=""
  private val prefs by lazy { DeviceStore.prefs(context) }
  private fun hash(text:String)=MessageDigest.getInstance("SHA-256").digest(text.toByteArray())
    .joinToString("") { "%02x".format(it) }
  fun close(){open?.close();open=null;name=""}
  fun erase(){
    close()
    for (key in prefs.all.keys.filter { it.startsWith("gg92-") }) {
      check(prefs.edit().remove(key).commit())
      context.deleteDatabase(key)
    }
  }
  private fun database(name:String):OfflineDatabase {
    if(this.name==name)return checkNotNull(open)
    close()
    System.loadLibrary("sqlcipher")
    val key=prefs.getString(name,null)?.let { Base64.decode(it,Base64.NO_WRAP) } ?: run {
      check(!context.getDatabasePath(name).exists())
      ByteArray(32).also {
        SecureRandom().nextBytes(it)
        check(prefs.edit().putString(name,Base64.encodeToString(it,Base64.NO_WRAP)).commit())
      }
    }
    val db=Room.databaseBuilder(context,OfflineDatabase::class.java,name)
      .openHelperFactory(SupportOpenHelperFactory(key))
      .setJournalMode(RoomDatabase.JournalMode.TRUNCATE).build()
    try {
      db.openHelper.writableDatabase.query("PRAGMA cipher_version").use { check(it.moveToFirst() && it.getString(0).isNotBlank()) }
    } catch(e:Exception){db.close();throw e}
    this.name=name
    open=db
    return db
  }

  fun command(saved:JSONObject,req:JSONObject):JSONObject {
    val owner=JSONArray(saved.getString("owner"))
    val auth=req.getJSONArray("scope")
    require(saved.getBoolean("persist") && saved.getString("session")==req.getString("session") &&
      owner.length()==5 && auth.length()==5 && owner.getString(0)==BuildConfig.API_ROOT &&
      owner.getString(1).isNotBlank() && owner.getString(2).isNotBlank() &&
      !owner.isNull(1) && !owner.isNull(2) && (0..4).all {owner.get(it)==auth.get(it)})
    val resource=req.getString("resource")
    val draft=resource.startsWith("draft:")
    val feed=resource.startsWith("feed:")
    require(resource.length in 1..1024 && (feed || draft || resource.startsWith("[\"calendar\",") ||
      resource.startsWith("family:") || resource in setOf("recent-students","workflow-pending","attendance-pending","teacher-roster","teacher-directory","last-calendar")))
    val db=database("gg92-"+hash(saved.getString("owner")+"|"+saved.getString("draftSession")))
    val key=hash(JSONArray().put(if(draft || resource=="workflow-pending" || resource=="attendance-pending")saved.getString("draftSession")
      else saved.getString("session")).put(req.getString("ward")).put(req.getString("epoch")).put(resource).toString())
    val result=JSONObject()
    db.runInTransaction(Runnable {
      val dao=db.records()
      val now=System.currentTimeMillis()
      dao.expire(now)
      val old=dao.find(key)
      when(req.getString("op")){
        "get" -> if(old!=null)result.put("payload",old.payload).put("revision",old.revision).put("expires",old.expires)
        "remove" -> dao.remove(key)
        "put" -> {
          if(req.optBoolean("missing") && old!=null)return@Runnable
          if(req.has("revision"))check(old?.revision==req.getString("revision"))
          val payload=req.getString("payload")
          val expires=req.getLong("expires")
          val limit=when {
            resource=="teacher-directory" || resource.startsWith("feed:dashboard:v1:") ||
              resource.startsWith("feed:part:") || resource.startsWith("feed:photo:") ||
              resource in setOf("feed:homework","feed:homework-editor","feed:attendance","feed:leaves",
                "feed:timetable","feed:notices","feed:circulars","feed:calendar") -> 366L*86400000
            draft || resource=="feed:navigation-v1" || resource.startsWith("feed:school:v1:") -> 604800000L
            else -> 28800000L
          }
          require(payload.toByteArray().size<=1800000 && expires>now &&
            expires<=now+limit)
          dao.put(LocalRecord(key,UUID.randomUUID().toString(),expires,feed,payload))
          if(feed){
            var left=24*1024*1024
            for(row in dao.budget())if(row.bytes<=left)left-=row.bytes else dao.remove(row.id)
            check(dao.find(key)!=null)
          }
        }
        else -> error("Unsupported record operation")
      }
    })
    return result
  }
}
