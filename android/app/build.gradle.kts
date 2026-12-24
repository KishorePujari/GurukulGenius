buildscript {
  if (file("google-services.json").isFile || file("src/staging/google-services.json").isFile) {
    repositories { google(); mavenCentral() }
    dependencies { classpath("com.google.gms:google-services:4.4.2") }
  }
}

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("org.jetbrains.kotlin.kapt")
}

if (file("google-services.json").isFile || file("src/staging/google-services.json").isFile) {
  apply(plugin = "com.google.gms.google-services")
}

val webBaseUrlFromProp = providers.gradleProperty("WEB_BASE_URL")
  .orElse("http://localhost:8080/index.html")
val apiRootFromProp = providers.gradleProperty("API_ROOT")
  .orElse("http://10.0.2.2:3000")

android {
  namespace = "com.evervictus.gurukulgenius"
  compileSdk = 34

  defaultConfig {
    applicationId = "com.evervictus.gurukulgenius"
    manifestPlaceholders["launcherName"] = providers.gradleProperty("GG_APP_NAME").orElse("@string/app_name").get()
    minSdk = 24
    targetSdk = 34
    versionCode = providers.gradleProperty("PILOT_BUILD").orElse("1").get().toInt()
    versionName = "1.0.0"

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    vectorDrawables {
      useSupportLibrary = true
    }

    buildConfigField("String", "WEB_BASE_URL", "\"${webBaseUrlFromProp.get()}\"")
    buildConfigField("String", "API_ROOT", "\"${apiRootFromProp.get()}\"")
  }

  buildTypes {
    release {
      isMinifyEnabled = true
      proguardFiles(
        getDefaultProguardFile("proguard-android-optimize.txt"),
        "proguard-rules.pro"
      )
    }
    debug {
      buildConfigField("boolean", "DEBUG_WEBVIEW", "true")
    }
    create("staging") {
      initWith(getByName("release"))
      applicationIdSuffix = ".staging"
      versionNameSuffix = "-staging"
      manifestPlaceholders["launcherName"] = "Gurukul Genius Staging"
      matchingFallbacks += "release"
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = "17"
  }

  buildFeatures {
    buildConfig = true
  }

  // Never merge the legacy src/main/assets/web snapshot into any variant.
  sourceSets.getByName("main").assets.setSrcDirs(emptyList<String>())
  sourceSets.getByName("debug").assets.setSrcDirs(listOf(layout.buildDirectory.dir("generated/debugAssets")))
  sourceSets.getByName("release").assets.setSrcDirs(listOf(layout.buildDirectory.dir("generated/releaseAssets")))
  sourceSets.getByName("staging").apply {
    assets.setSrcDirs(listOf(layout.buildDirectory.dir("generated/releaseAssets")))
    res.srcDir("src/release/res")
  }
}

val pdfAssets = layout.buildDirectory.dir("generated/pdfAssets")
val offlinePdf by tasks.registering(Exec::class) {
  val repo = rootProject.layout.projectDirectory.dir("..")
  inputs.files(repo.file("shared/release-web.mjs"),repo.file("api/package-lock.json"))
  outputs.dir(pdfAssets)
  commandLine("node",repo.file("shared/release-web.mjs").asFile.absolutePath,pdfAssets.get().asFile.absolutePath,"pdf")
}
val syncWebAssets by tasks.registering(Sync::class) {
  dependsOn(offlinePdf)
  from(pdfAssets)
  val webSourceDir = rootProject.layout.projectDirectory.dir("../web")
  from(webSourceDir)
  from("../api/node_modules/leaflet/dist") {
    include("leaflet.js", "leaflet.css", "images/*.png")
  }
  into(layout.buildDirectory.dir("generated/debugAssets/web"))
  include("**/*")
  exclude("**/.DS_Store", "**/*.map")
}

val releaseAssets = layout.buildDirectory.dir("generated/releaseAssets")
val packageReleaseWeb by tasks.registering(Exec::class) {
  val repo = rootProject.layout.projectDirectory.dir("..")
  inputs.dir(repo.dir("web"))
  inputs.files(repo.file("shared/release-web.mjs"), repo.file("shared/release-web.txt"))
  outputs.dir(releaseAssets)
  outputs.upToDateWhen { false }
  doFirst {
    val origin = apiRootFromProp.get()
    check(Regex("https://[a-z0-9.-]+[.][a-z]{2,}").matches(origin) &&
      webBaseUrlFromProp.get() == "$origin/index.html") {
      "Release requires API_ROOT and WEB_BASE_URL on the same HTTPS gateway"
    }
    val dir = releaseAssets.get().asFile
    check(dir.deleteRecursively() && dir.mkdirs()) { "Cannot prepare release assets" }
  }
  commandLine("node", repo.file("shared/release-web.mjs").asFile, releaseAssets.get().dir("web").asFile)
}

tasks.matching { it.name == "preDebugBuild" }.configureEach {
  dependsOn(syncWebAssets)
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach {
  dependsOn(packageReleaseWeb)
}
val stagingProject = providers.gradleProperty("GG_STAGING_PROJECT")
val productionProject = providers.gradleProperty("GG_PRODUCTION_PROJECT")
val productionOrigin = providers.gradleProperty("GG_PRODUCTION_ORIGIN")
val stagingConfig = file("src/staging/google-services.json")
val validateStaging by tasks.registering {
  doLast {
    check(stagingConfig.isFile) { "Missing dedicated staging google-services.json" }
    val config = groovy.json.JsonSlurper().parse(stagingConfig) as Map<*, *>
    val project = (config["project_info"] as Map<*, *>)["project_id"]
    check(stagingProject.get().isNotBlank() && project == stagingProject.get() &&
      productionProject.get().isNotBlank() && project != productionProject.get() &&
      apiRootFromProp.get() != productionOrigin.get() && productionOrigin.get().startsWith("https://")) {
      "Separate staging Firebase project and gateway required"
    }
  }
}
tasks.matching { it.name == "preStagingBuild" }.configureEach {
  dependsOn(packageReleaseWeb, validateStaging)
}

dependencies {
  implementation("androidx.room:room-runtime:2.6.1")
  kapt("androidx.room:room-compiler:2.6.1")
  implementation("net.zetetic:sqlcipher-android:4.12.0")
  implementation("androidx.work:work-runtime-ktx:2.9.1")
  implementation("androidx.core:core-ktx:1.13.1")
  implementation("androidx.appcompat:appcompat:1.7.0")
  implementation("com.google.android.material:material:1.12.0")
  implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
  implementation("androidx.biometric:biometric:1.1.0")
  implementation("androidx.security:security-crypto:1.1.0-alpha06")
  implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
  implementation("com.google.firebase:firebase-messaging")

  testImplementation("junit:junit:4.13.2")
  androidTestImplementation("androidx.test.ext:junit:1.2.1")
  androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
}
