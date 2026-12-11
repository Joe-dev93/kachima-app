# KACHIMA Android natif — migration Kotlin / Jetpack Compose

Ce module démarre la migration Android demandée par `KACHIMA_AI_BUILD_SPEC.md`. Il est isolé dans `apps/android-native` afin de conserver l'application Expo existante pendant que les parcours sont portés et testés. L'ancien module ne sera retiré qu'après parité fonctionnelle démontrée.

## Présent dans cette première étape

- Projet Android natif Kotlin + Jetpack Compose Material 3.
- `FLAG_SECURE` activé dès la création de l'activité.
- Sélection d'une photo JPEG, PNG ou WebP.
- Contrôle de signature binaire, du MIME réellement décodé, des dimensions et de la surface (12 000 px / 24 MP).
- Décodage des seules dimensions via `inJustDecodeBounds`, sans allocation du bitmap complet.
- Lecture de l'en-tête compatible avec le niveau Android minimal 26.
- Construction de lien lecteur conditionnée à une URL HTTPS sans identifiants, requête ni fragment, et à une référence opaque.
- Tests unitaires des signatures, limites de dimensions et liens.

## Configuration de compilation

- Android Gradle Plugin : 9.4.1.
- Gradle : 9.6.0.
- Kotlin : support intégré à AGP 9 ; le plugin `org.jetbrains.kotlin.android` ne doit pas être appliqué en plus.
- Compose Compiler Gradle Plugin : 2.5.0.
- JDK : 17 ; compile SDK : 37.

Ces versions sont épinglées pour respecter la compatibilité publiée entre AGP, Kotlin et Gradle.

## Non implémenté volontairement

Le partage est désactivé dans l'interface : aucun backend de création sécurisé, aucun paquet chiffré et aucune référence réelle ne sont raccordés. Aucun PIN, OPAQUE, grant, transfert de clé, révocation ou chiffrement de contenu n'est simulé. Le protocole d'accès demeure bloqué par sa spécification en statut « proposition, non approuvée ».

## Compilation locale

Depuis ce dossier, avec JDK 17 et Android SDK 37 :

```bash
gradle wrapper --gradle-version 9.6.0 --distribution-type bin
./gradlew testDebugUnitTest assembleDebug
```

## Build Release signé

La signature est lue uniquement dans l'environnement : `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Sans ces quatre variables, `assembleRelease` échoue explicitement : aucune APK non signée n'est produite. `testReleaseUnitTest` reste exécutable sans clé.

Les URL sont injectées par `KACHIMA_READER_BASE_URL` et `KACHIMA_API_BASE_URL` (ou les propriétés Gradle `kachimaReaderBaseUrl` et `kachimaApiBaseUrl`). Sans URL HTTPS valide du lecteur, le partage reste désactivé.

Localement :

```bash
export ANDROID_KEYSTORE_PATH=~/kachima-release.jks ANDROID_KEYSTORE_PASSWORD=... ANDROID_KEY_ALIAS=kachima ANDROID_KEY_PASSWORD=...
./gradlew testReleaseUnitTest assembleRelease
"$ANDROID_HOME"/build-tools/37.0.0/apksigner verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk
```

Sur GitHub : `.github/workflows/build-release-apk.yml` (déclenchement manuel ou tag `v*`) attend les secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` et les variables `KACHIMA_READER_BASE_URL`, `KACHIMA_API_BASE_URL`.

Cette APK ne couvre que la préparation côté expéditeur : le protocole d'accès reste bloqué (voir ADR-003). La clé de signature ne doit jamais être commitée ; sauvegardez-la hors du dépôt.
