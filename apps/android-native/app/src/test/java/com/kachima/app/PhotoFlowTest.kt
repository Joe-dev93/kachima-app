package com.kachima.app

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.core.app.ActivityOptionsCompat
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Parcours de l'écran unique simulé sur la JVM (Robolectric), sans émulateur ni téléphone :
 * choix de la photo, détection, cacher un message, relire le message avec le code.
 * Le sélecteur de documents du système est remplacé par un registre qui renvoie le fichier prévu.
 * Ne couvre ni le vrai sélecteur Android, ni la vraie fenêtre d'envoi, ni le rendu réel d'un écran.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class PhotoFlowTest {
    @get:Rule val compose = createComposeRule()
    @get:Rule val folder = TemporaryFolder()

    private var nextPick: Uri? = null

    private val registryOwner = object : ActivityResultRegistryOwner {
        override val activityResultRegistry = object : ActivityResultRegistry() {
            override fun <I : Any?, O : Any?> onLaunch(
                requestCode: Int,
                contract: ActivityResultContract<I, O>,
                input: I,
                options: ActivityOptionsCompat?
            ) {
                @Suppress("UNCHECKED_CAST")
                dispatchResult(requestCode, nextPick as O)
            }
        }
    }

    @Before
    fun start() {
        compose.setContent {
            CompositionLocalProvider(LocalActivityResultRegistryOwner provides registryOwner) {
                KachimaAppScreen()
            }
        }
    }

    private fun jpeg(name: String, width: Int, height: Int): Uri {
        val file = File(folder.root, name)
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(0xFF3366AA.toInt())
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        return Uri.fromFile(file)
    }

    private fun textFile(name: String): Uri {
        val file = File(folder.root, name)
        file.writeText("ceci n'est pas une image, juste du texte pour le test")
        return Uri.fromFile(file)
    }

    private fun waitForText(text: String) {
        compose.waitUntil(timeoutMillis = 60_000) {
            compose.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun waitForTag(tag: String) {
        compose.waitUntil(timeoutMillis = 60_000) {
            compose.onAllNodesWithTag(tag).fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun pick(uri: Uri, expected: String) {
        nextPick = uri
        val label = if (compose.onAllNodesWithText("Choisir une photo").fetchSemanticsNodes().isEmpty()) {
            "Changer de photo"
        } else {
            "Choisir une photo"
        }
        compose.onNodeWithText(label).performScrollTo().performClick()
        waitForText(expected)
    }

    @Test
    fun startsWithOnlyThePhotoChoice() {
        compose.onNodeWithText("Choisir une photo").assertExists()
        assertTrue(compose.onAllNodesWithTag("message").fetchSemanticsNodes().isEmpty())
        assertTrue(compose.onAllNodesWithTag("pin").fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun aPlainPhotoOffersToHideAMessage() {
        pick(jpeg("a.jpg", 1200, 900), "Aucun message dans cette photo")
        compose.onNodeWithTag("message").assertExists()
        compose.onNodeWithTag("pin").assertExists()
        compose.onNodeWithText("Cacher et envoyer").assertExists()
    }

    @Test
    fun aFileThatIsNotAnImageIsRefusedWithAClearReason() {
        pick(textFile("notes.txt"), ImageValidation.ERROR_FORMAT)
        assertTrue(compose.onAllNodesWithTag("message").fetchSemanticsNodes().isEmpty())
        assertTrue(compose.onAllNodesWithTag("pin").fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun theButtonExplainsWhatIsMissingInsteadOfDoingNothing() {
        pick(jpeg("a.jpg", 1200, 900), "Aucun message dans cette photo")
        compose.onNodeWithText("Cacher et envoyer").performScrollTo().performClick()
        waitForText("Écrivez votre message.")

        compose.onNodeWithTag("message").performScrollTo().performTextInput("Bonjour")
        waitForText("7 / ${MessageDraft.MAX_UTF8_BYTES} octets")
        compose.onNodeWithText("Cacher et envoyer").performScrollTo().performClick()
        waitForText("Le code doit faire exactement 4 chiffres.")

        compose.onNodeWithTag("pin").performScrollTo().performTextInput("12")
        compose.onNodeWithText("Cacher et envoyer").performScrollTo().performClick()
        waitForText("Le code doit faire exactement 4 chiffres.")
    }

    @Test
    fun hideThenReadBackWithTheCode() {
        val message = "Rendez-vous demain à 18h devant la gare."
        pick(jpeg("a.jpg", 1200, 900), "Aucun message dans cette photo")
        compose.onNodeWithTag("message").performScrollTo().performTextInput(message)
        compose.onNodeWithTag("pin").performScrollTo().performTextInput("4821")
        compose.onNodeWithText("Cacher et envoyer").performScrollTo().performClick()
        waitForText("Vérifié : la photo se relit correctement avec votre code.")

        // La photo produite est reprise comme si elle avait été reçue.
        val produced = File(RuntimeEnvironment.getApplication().cacheDir, "shared/kachima-photo-secrete.jpg")
        assertTrue("la photo secrète doit exister", produced.exists())
        val received = File(folder.root, "recue.jpg").also { produced.copyTo(it, overwrite = true) }
        pick(Uri.fromFile(received), "Cette photo contient un message secret")

        compose.onNodeWithTag("pin").performScrollTo().performTextReplacement("0000")
        waitForText("Code incorrect")

        compose.onNodeWithTag("pin").performScrollTo().performTextReplacement("4821")
        waitForTag("secret")
        compose.onNodeWithTag("secret").assertTextEquals(message)
    }
}
