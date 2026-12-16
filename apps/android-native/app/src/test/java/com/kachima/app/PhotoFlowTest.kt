package com.kachima.app

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performScrollTo
import androidx.core.app.ActivityOptionsCompat
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Parcours de l'écran expéditeur simulé sur la JVM (Robolectric), sans émulateur ni téléphone.
 * Le sélecteur de documents du système est remplacé par un registre qui renvoie le fichier prévu.
 * Ne couvre pas le vrai sélecteur Android ni le rendu réel d'un écran.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class PhotoFlowTest {
    @get:Rule val compose = createComposeRule()
    @get:Rule val folder = TemporaryFolder()

    private var nextPick: Uri? = null

    // Le champ reste identifiable même désactivé (il perd alors son action de saisie).
    private val draftField = SemanticsMatcher.keyIsDefined(SemanticsProperties.EditableText)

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
        compose.waitUntil(timeoutMillis = 10_000) {
            compose.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun pick(uri: Uri, expectedStatus: String) {
        nextPick = uri
        val label = if (compose.onAllNodesWithText("Choisir une autre photo").fetchSemanticsNodes().isEmpty()) {
            "Sélectionner une photo"
        } else {
            "Choisir une autre photo"
        }
        compose.onNodeWithText(label).performScrollTo().performClick()
        waitForText(expectedStatus)
    }

    @Test
    fun draftIsLockedUntilAPhotoIsAccepted() {
        compose.onNode(draftField).performScrollTo().assertIsNotEnabled()
        compose.onNodeWithText("0 / ${MessageDraft.MAX_UTF8_BYTES} octets").assertExists()
        compose.onNodeWithText("Partager — bientôt disponible").performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun acceptedPhotoUnlocksTheDraftAndCountsBytes() {
        pick(jpeg("a.jpg", 64, 48), "Photo valide : 64 × 48 px.")
        compose.onNode(draftField).performScrollTo().assertIsEnabled()
        compose.onNodeWithText("Choisir une autre photo").assertExists()

        compose.onNode(draftField).performTextInput("Bonjour é")
        // 8 lettres simples + 1 accent (2 octets) = 10 octets
        waitForText("10 / ${MessageDraft.MAX_UTF8_BYTES} octets")
    }

    @Test
    fun draftIsCutAtTheByteLimit() {
        pick(jpeg("a.jpg", 64, 48), "Photo valide")
        compose.onNode(draftField).performScrollTo().performTextInput("a".repeat(300))
        waitForText("${MessageDraft.MAX_UTF8_BYTES} / ${MessageDraft.MAX_UTF8_BYTES} octets")
    }

    @Test
    fun anotherPhotoKeepsTheDraft() {
        pick(jpeg("a.jpg", 64, 48), "Photo valide : 64 × 48 px.")
        compose.onNode(draftField).performScrollTo().performTextInput("abc")
        waitForText("3 / ${MessageDraft.MAX_UTF8_BYTES} octets")

        pick(jpeg("b.jpg", 80, 60), "Photo valide : 80 × 60 px.")
        waitForText("3 / ${MessageDraft.MAX_UTF8_BYTES} octets")
    }

    @Test
    fun removingThePhotoClearsTheDraftAndLocksIt() {
        pick(jpeg("a.jpg", 64, 48), "Photo valide")
        compose.onNode(draftField).performScrollTo().performTextInput("secret")
        waitForText("6 / ${MessageDraft.MAX_UTF8_BYTES} octets")

        compose.onNodeWithText("Retirer la photo et effacer le brouillon").performScrollTo().performClick()
        waitForText("0 / ${MessageDraft.MAX_UTF8_BYTES} octets")
        compose.onNode(draftField).performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun aFileThatIsNotAnImageIsRefusedWithAClearReason() {
        pick(textFile("notes.txt"), "La photo n'a pas été acceptée.")
        compose.onNodeWithText("Photo refusée").performScrollTo().assertExists()
        assertTrue(
            compose.onAllNodesWithText(ImageValidation.ERROR_FORMAT, substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        )
        compose.onNode(draftField).performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun shareStaysDisabledWhateverTheState() {
        pick(jpeg("a.jpg", 64, 48), "Photo valide")
        compose.onNodeWithText("Partager — bientôt disponible").performScrollTo().assertIsNotEnabled()
    }
}
