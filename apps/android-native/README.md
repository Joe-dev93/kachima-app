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
- Injection de `READER_BASE_URL` et `API_BASE_URL` dans `BuildConfig`.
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

## APK Release signée — workflow protégé

Le workflow `.github/workflows/build-release-apk.yml` exécute les tests Release, `assembleRelease`, puis `apksigner verify` avant de publier l'artefact `kachima-android-release-final`.

Il est volontairement inactif tant que la variable de dépôt GitHub `KACHIMA_RELEASE_ENABLED` n'est pas définie à `true`. Avant de l'activer, configurer dans GitHub Actions :

- Secrets : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- Variables : `KACHIMA_RELEASE_ENABLED=true`, `KACHIMA_READER_BASE_URL`, `KACHIMA_API_BASE_URL`.

Le keystore doit être généré et conservé hors du dépôt ; seul son contenu encodé en base64 est stocké dans le secret GitHub. Le workflow le décode dans le répertoire temporaire du runner et le supprime à la fin. Ne jamais committer le keystore, les mots de passe ou les clés.

La réussite du workflow et la présence de l'artefact signé restent nécessaires avant de déclarer l'APK finale disponible. Un APK debug ou un APK Release non signé ne satisfait pas ce critère.

## Compilation locale

Depuis ce dossier, avec JDK 17 et Android SDK 37 :

```bash
gradle wrapper --gradle-version 9.6.0 --distribution-type bin
./gradlew testDebugUnitTest assembleDebug
```
