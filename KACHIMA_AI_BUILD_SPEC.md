# KACHIMA — Cahier des Charges Exécutable pour Agent IA (Build Android Release)

> **Instructions pour l'agent IA exécutant :** Tu as accès au dépôt GitHub KACHIMA, au SDK Android, à Gradle et aux outils de signature cryptographique (`keytool` / `apksigner`). Ta mission est de finaliser l'application Android en **Kotlin + Jetpack Compose (Option A)**, de raccorder le parcours expéditeur-destinataire conformément aux invariants de sécurité ci-dessous, et de produire une **APK Release signée (`app-release.apk`)** validée depuis `main`.

---

## 1. Contexte & État initial vérifié
- **Projet :** KACHIMA (partage de photos protégées par code PIN à 4 chiffres, lecture temporisée à 15 secondes via `/read/:reference`).
- **État de départ :**
  - `main` intègre le contrôle des dimensions d'images décodées (plafond : **12 000 px par côté** et **24 mégapixels** au total, formats **JPEG, PNG, WebP**).
  - La **PR #39** (`test(reader): cover decoded image dimension boundaries`, CI #312 verte) doit être fusionnée dans `main` en premier lieu si ce n'est pas encore fait.
  - Les primitives cryptographiques (**DKG / TOPRF / OPAQUE à seuil**) et les tests de limites sont en place en CI, mais le raccordement bout-en-bout (partage natif mobile avec URL HTTPS réelle + endpoints API V1 sensibles + lecture/déchiffrement réel) reste à finaliser avant le build Release.

---

## 2. Invariants de Sécurité Non Négociables
Tu dois respecter strictement ces règles à chaque étape :
1. **Zéro donnée sensible en clair dans PostgreSQL :** Aucune photo, aucun message en clair et aucun code PIN en clair ne doivent être persistés dans PostgreSQL.
2. **Aucun secret utilisateur supplémentaire :** Conserver le modèle existant (référence + code PIN à 4 chiffres + primitives DKG/TOPRF/OPAQUE à seuil). Ne pas inventer de second mot de passe ou de clé manuelle supplémentaire.
3. **Protection écran Android :** Activer `WindowManager.LayoutParams.FLAG_SECURE` sur tous les écrans affichant des contenus sensibles, la saisie du PIN ou la prévisualisation.
4. **Validation stricte des images :** Rejeter tout fichier qui n'est pas un JPEG, PNG ou WebP valide (vérification de signature/en-tête binaire + dimensions \(\le 12\,000\text{ px}\) par côté et \(\le 24\text{ MP}\)). Libérer immédiatement les buffers/bitmaps après traitement.
5. **Partage natif conditionnel :** N'activer le partage système Android (`Intent.ACTION_SEND`) que lorsque l'URL HTTPS réelle du lecteur Web (`READER_BASE_URL`) est configurée et valide.

---

## 3. Contrats API V1 & Protocole de Déverrouillage à Raccorder

### Flux complet à implémenter
1. **Création (`POST /api/v1/messages`) :**
   - En-tête `Idempotency-Key` obligatoire.
   - L'application mobile chiffre localement la charge utile, initialise l'engagement cryptographique lié au PIN (sans transmettre ni stocker le PIN en clair), téléverse la ressource protégée (stockage objet chiffré, hors PostgreSQL) et reçoit `{ reference, readerUrl, revocationToken }`.
2. **Partage natif (Android) :**
   - L'application mobile déclenche `Intent.ACTION_SEND` avec le lien HTTPS complet `${READER_BASE_URL}/read/${reference}` (et le média stéganographié/associé si applicable selon la configuration).
3. **Consultation (`GET /api/v1/messages/:reference`) :**
   - Le lecteur récupère les métadonnées publiques et le blob chiffré (vérification que la ressource n'est ni révoquée ni expirée).
4. **Preuve du PIN & Grant (`POST /api/v1/messages/:reference/unlock-challenge`) :**
   - Le destinataire soumet la preuve cryptographique dérivée du PIN à 4 chiffres.
   - Le serveur applique le *rate limiting* strict (plafond de tentatives par `reference`/IP, verrouillage sur abus) et retourne un `grant` temporaire à usage unique.
5. **Délivrance du secret (`POST /api/v1/messages/:reference/key-material`) :**
   - Échange du `grant` valide contre le matériel de déchiffrement protégé, suivi du déchiffrement local côté client et de l'affichage temporisé à **15 secondes**.
6. **Révocation (`POST /api/v1/messages/:reference/revoke`) :**
   - Invalidation immédiate par l'expéditeur via `revocationToken` (idempotent).

---

## 4. Spécifications de l'Application Android (Kotlin + Jetpack Compose)

### Structure attendue du module `:app`
- **Langage / UI :** Kotlin, Jetpack Compose (Material 3), Coroutines, Retrofit/OkHttp (TLS 1.3), AndroidX Security Crypto.
- **Configuration `BuildConfig` :**
  - Injection de `READER_BASE_URL` (URL HTTPS du lecteur Web) et `API_BASE_URL` via `build.gradle.kts` (variables d'environnement ou `local.properties`).
  - Désactivation automatique du bouton de partage si `READER_BASE_URL` est vide ou non-HTTPS.

### Code de référence pour l'écran principal sécurisé & le partage natif (`MainActivity.kt`)

```kotlin
package com.kachima.app

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Protection contre les captures d'écran et l'enregistrement vidéo
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )

        setContent {
            MaterialTheme {
                Surface {
                    // Écran Compose : Sélection photo -> Validation dimensions -> Chiffrement & PIN -> Partage
                    KachimaAppScreen(
                        readerBaseUrl = BuildConfig.READER_BASE_URL,
                        onShareReady = { shareUrl -> shareProtectedLink(this, shareUrl) }
                    )
                }
            }
        }
    }
}

object ImageValidator {
    private const val MAX_SIDE_PX = 12_000
    private const val MAX_TOTAL_PIXELS = 24_000_000L
    private val ALLOWED_MIME_TYPES = setOf("image/jpeg", "image/png", "image/webp")

    fun validateImageBounds(context: Context, uri: Uri): Result<Pair<Int, Int>> {
        return try {
            val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { stream ->
                BitmapFactory.decodeStream(stream, null, options)
            } ?: return Result.failure(IllegalArgumentException("Flux image illisible"))

            val width = options.outWidth
            val height = options.outHeight
            val mimeType = options.outMimeType

            if (mimeType !in ALLOWED_MIME_TYPES) {
                return Result.failure(IllegalArgumentException("Format non supporté : $mimeType"))
            }
            if (width <= 0 || height <= 0 || width > MAX_SIDE_PX || height > MAX_SIDE_PX) {
                return Result.failure(IllegalArgumentException("Dimensions hors limites : ${width}x${height}"))
            }
            if (width.toLong() * height.toLong() > MAX_TOTAL_PIXELS) {
                return Result.failure(IllegalArgumentException("Surface supérieure à 24 MP"))
            }
            Result.success(width to height)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}

fun shareProtectedLink(context: Context, readerUrl: String) {
    require(readerUrl.startsWith("https://")) { "L'URL du lecteur doit être en HTTPS" }
    val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, readerUrl)
    }
    val chooser = Intent.createChooser(sendIntent, "Partager le lien protégé KACHIMA")
    context.startActivity(chooser)
}
```

### Configuration `app/build.gradle.kts` (Release & Signature)

```kotlin
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.kachima.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kachima.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        val readerUrl = System.getenv("KACHIMA_READER_BASE_URL") ?: ""
        val apiUrl = System.getenv("KACHIMA_API_BASE_URL") ?: ""
        buildConfigField("String", "READER_BASE_URL", "\"$readerUrl\"")
        buildConfigField("String", "API_BASE_URL", "\"$apiUrl\"")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!keystorePath.isNullOrBlank()) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
```

---

## 5. Workflow GitHub Actions (`.github/workflows/build-release-apk.yml`)

```yaml
name: Build Final Signed Release APK

on:
  workflow_dispatch:
  push:
    branches:
      - main
    tags:
      - 'v*'

jobs:
  build-release-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Decode Release Keystore
        env:
          KEYSTORE_BASE64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
        run: |
          if [ -z "$KEYSTORE_BASE64" ]; then
            echo "Erreur : secret ANDROID_KEYSTORE_BASE64 manquant."
            exit 1
          fi
          echo "$KEYSTORE_BASE64" | base64 --decode > release.keystore

      - name: Run Unit & Security Tests
        run: ./gradlew testReleaseUnitTest

      - name: Build Signed Release APK
        env:
          ANDROID_KEYSTORE_PATH: ${{ github.workspace }}/release.keystore
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
          KACHIMA_READER_BASE_URL: ${{ vars.KACHIMA_READER_BASE_URL }}
          KACHIMA_API_BASE_URL: ${{ vars.KACHIMA_API_BASE_URL }}
        run: ./gradlew assembleRelease

      - name: Verify APK Signature
        run: |
          APK_PATH="app/build/outputs/apk/release/app-release.apk"
          apksigner verify --verbose "$APK_PATH"

      - name: Cleanup Keystore
        if: always()
        run: rm -f release.keystore

      - name: Upload Final Release APK
        uses: actions/upload-artifact@v4
        with:
          name: kachima-android-release-final
          path: app/build/outputs/apk/release/app-release.apk
          if-no-files-found: error
```

---

## 6. Checklist d'Exécution & Critères d'Acceptation pour l'IA
L'agent IA ne doit considérer la tâche terminée que lorsque tous les points suivants sont validés :
1. [ ] PR #39 fusionnée proprement dans `main` et CI verte.
2. [ ] Routes API V1 sensibles raccordées avec `Idempotency-Key`, *rate limiting* anti-brute-force, révocation et zéro donnée sensible en clair en base PostgreSQL.
3. [ ] Application Android compilée en Kotlin + Jetpack Compose avec `FLAG_SECURE`, validation des formats/dimensions d'image et partage natif `Intent.ACTION_SEND` pointant vers `KACHIMA_READER_BASE_URL`.
4. [ ] Test d'intégration bout-en-bout validé : envoi depuis l'app Android -> ouverture de `/read/:reference` -> vérification PIN -> déchiffrement -> affichage 15 secondes -> révocation.
5. [ ] Exécution réussie de `./gradlew assembleRelease` et vérification `apksigner verify` sur `app-release.apk`.
