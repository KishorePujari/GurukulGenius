package com.evervictus.gurukulgenius

import android.app.Application
import androidx.work.Configuration

class GurukulApplication : Application(), Configuration.Provider {
  // Keep WorkManager away from legacy offline jobs 7080-7092.
  override val workManagerConfiguration: Configuration
    get() = Configuration.Builder().setJobSchedulerJobIdRange(10000,99999).build()

  override fun onCreate() {
    super.onCreate()
    androidx.work.WorkManager.getInstance(this)
  }
}
