package com.evervictus.gurukulgenius

import android.content.Context
import androidx.work.*
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class SyncWorker(app: Context, params: WorkerParameters) : CoroutineWorker(app,params) {
  override suspend fun getForegroundInfo() =
    ForegroundInfo(8600 + inputData.getInt("slot",0),SaveSyncService.notification(applicationContext))

  override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
    val slot = inputData.getInt("slot",-1)
    OfflineJob.trace("worker attempt=$runAttemptCount")
    if (OfflineJob.runWorker(applicationContext,slot)) Result.retry() else Result.success()
  }

  companion object {
    fun enqueue(app: Context, slot: Int, replace: Boolean, failure: () -> Unit): Boolean = runCatching {
      val request = OneTimeWorkRequestBuilder<SyncWorker>()
        .setInputData(workDataOf("slot" to slot))
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL,15,TimeUnit.SECONDS)
        .build()
      val policy = if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP
      val result = WorkManager.getInstance(app).enqueueUniqueWork("offline-$slot",policy,request).result
      result.addListener({
        runCatching { result.get() }.onSuccess { OfflineJob.workerStored(app,slot) }
          .onFailure { failure() }
      },androidx.core.content.ContextCompat.getMainExecutor(app))
      true
    }.getOrDefault(false)

    fun cancel(app: Context, slot: Int) {
      runCatching { WorkManager.getInstance(app).cancelUniqueWork("offline-$slot") }
    }
  }
}
