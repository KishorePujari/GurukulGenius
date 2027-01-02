package com.evervictus.gurukulgenius

import android.content.Context
import android.os.BatteryManager
import androidx.work.*
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class SyncWorker(app: Context, params: WorkerParameters) : CoroutineWorker(app,params) {
  override suspend fun getForegroundInfo() =
    ForegroundInfo(8600 + inputData.getInt("slot",0),SaveSyncService.notification(applicationContext))

  override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
    val slot = inputData.getInt("slot",-1)
    val attempt = inputData.getInt("attempt",0).coerceIn(0,3)
    val lane = inputData.getInt("lane",-1)
    OfflineJob.trace("worker stage=$attempt systemAttempt=$runAttemptCount")
    if (!OfflineJob.runWorker(applicationContext,slot)) return@withContext Result.success()
    // Never replace the running worker. Persist a network-constrained successor
    // on the other lane before acknowledging this one, including after process death.
    val delay = retryDelay(applicationContext,attempt)
    val next = if (lane == 0) 1 else 0
    val successor = OneTimeWorkRequestBuilder<SyncWorker>()
      .setInputData(workDataOf("slot" to slot,"attempt" to minOf(3,attempt+1),"lane" to next))
      .setInitialDelay(delay,TimeUnit.SECONDS)
      .setConstraints(connected)
      .setBackoffCriteria(BackoffPolicy.LINEAR,30,TimeUnit.SECONDS)
      .build()
    try {
      WorkManager.getInstance(applicationContext)
        .enqueueUniqueWork(retryName(slot,next),ExistingWorkPolicy.KEEP,successor)
        .result.get(15,TimeUnit.SECONDS)
      OfflineJob.trace("worker retry stored: $delay seconds")
      Result.success()
    } catch (e: Exception) {
      OfflineJob.trace("worker handoff failed: " + e.javaClass.simpleName)
      Result.retry()
    }
  }

  companion object {
    private val connected = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
    private fun retryName(slot: Int, lane: Int) = "offline-$slot-retry-$lane"
    internal fun retryDelay(app: Context, attempt: Int): Long {
      val low = runCatching {
        val battery = app.getSystemService(BatteryManager::class.java)
        !battery.isCharging && battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) in 0..20
      }.getOrDefault(false)
      return UploadPolicy.backgroundDelay(attempt,low,kotlin.random.Random.nextInt(61))
    }

    fun enqueue(app: Context, slot: Int, replace: Boolean, failure: () -> Unit): Boolean =
      enqueue(app,slot,replace,failure,false)

    fun enqueue(app: Context, slot: Int, replace: Boolean, failure: () -> Unit, signal: Boolean): Boolean = runCatching {
      val manager = WorkManager.getInstance(app)
      if (replace) cancelRetries(manager,slot)
      val request = OneTimeWorkRequestBuilder<SyncWorker>()
        .setInputData(workDataOf("slot" to slot))
        .setConstraints(connected)
        .apply { if (!signal && slot < 10) setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST) }
        .setBackoffCriteria(BackoffPolicy.LINEAR,30,TimeUnit.SECONDS)
        .build()
      val policy = if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP
      val result = manager.enqueueUniqueWork("offline-$slot",policy,request).result
      result.addListener({
        runCatching { result.get() }.onSuccess { OfflineJob.workerStored(app,slot) }
          .onFailure { failure() }
      },androidx.core.content.ContextCompat.getMainExecutor(app))
      true
    }.getOrDefault(false)

    private fun cancelRetries(manager: WorkManager, slot: Int) {
      for (lane in 0..1) manager.cancelUniqueWork(retryName(slot,lane))
    }

    fun cancel(app: Context, slot: Int) {
      runCatching {
        val manager = WorkManager.getInstance(app)
        manager.cancelUniqueWork("offline-$slot")
        cancelRetries(manager,slot)
      }
    }
  }
}
