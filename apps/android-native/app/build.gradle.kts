plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val readerBaseUrl = providers.gradleProperty("kachimaReaderBaseUrl")
    .orElse(providers.environmentVariable("KACHIMA_READER_BASE_URL"))
    .orElse("")
    .get()

val apiBaseUrl = providers.gradleProperty("kachimaApiBaseUrl")
    .orElse(providers.environmentVariable("KACHIMA_API_BASE_URL"))
    .orElse("")
    .get()

fun String.asBuildConfigLiteral(): String =
    "\"" + replace("\\", "\\\\").replace("\"", "\\\"") + "\""

// Release signing material comes only from the environment (protected CI or a local shell).
// Nothing here is ever read from, or written to, the repository.
fun signingEnv(name: String): String? =
    providers.environmentVariable(name).orNull?.takeIf { it.isNotBlank() }

val releaseKeystorePath = signingEnv("ANDROID_KEYSTORE_PATH")
val releaseKeystorePassword = signingEnv("ANDROID_KEYSTORE_PASSWORD")
val releaseKeyAlias = signingEnv("ANDROID_KEY_ALIAS")
val releaseKeyPassword = signingEnv("ANDROID_KEY_PASSWORD")
val hasReleaseSigning = listOf(
    releaseKeystorePath,
    releaseKeystorePassword,
    releaseKeyAlias,
    releaseKeyPassword
).all { it != null }

android {
    namespace = "com.kachima.app"
    compileSdk = 37
    compileSdkMinor = 1

    defaultConfig {
        applicationId = "com.kachima.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "READER_BASE_URL", readerBaseUrl.asBuildConfigLiteral())
        buildConfigField("String", "API_BASE_URL", apiBaseUrl.asBuildConfigLiteral())
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

// An unsigned APK must never be produced and mistaken for a final Release.
// Unit tests of the release variant stay runnable without any key material.
gradle.taskGraph.whenReady {
    val packagesRelease = allTasks.any {
        it.project == project && it.name in setOf("assembleRelease", "packageRelease", "bundleRelease")
    }
    if (packagesRelease && !hasReleaseSigning) {
        throw GradleException(
            "Release signing is not configured. Set ANDROID_KEYSTORE_PATH, " +
                "ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD."
        )
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.12.00")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation("junit:junit:4.13.2")
}
