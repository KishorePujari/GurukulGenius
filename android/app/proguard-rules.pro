# Previously scheduled jobs store the worker class name across app upgrades.
-keepnames class * extends androidx.work.ListenableWorker
-keep class net.zetetic.database.** { *; }
