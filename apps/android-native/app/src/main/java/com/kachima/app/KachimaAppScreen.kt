package com.kachima.app

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val KachimaNavy = Color(0xFF020B18)
private val KachimaPanel = Color(0xFF061A2B)
private val KachimaGold = Color(0xFFFFD36A)
private val KachimaCyan = Color(0xFF00D8EE)
private val KachimaText = Color(0xFFF3F7FF)
private val KachimaGood = Color(0xFF5FD39A)
private val KachimaBad = Color(0xFFFFB6B6)

private enum class Mode { NONE, HIDE, READ }

internal const val SECRET_VISIBLE_SECONDS = 15

/**
 * Un seul écran : on choisit une photo (ou on la partage vers l'application) et l'application détecte
 * seule s'il faut cacher un message dedans ou lire celui qu'elle contient.
 */
@androidx.compose.runtime.Composable
internal fun KachimaAppScreen(initialUri: Uri? = null) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var bitmap by remember { mutableStateOf<Bitmap?>(null) }
    var mode by remember { mutableStateOf(Mode.NONE) }
    var inner by remember { mutableStateOf<ByteArray?>(null) }
    var message by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf<String?>(null) }
    var infoGood by remember { mutableStateOf(true) }
    var status by remember { mutableStateOf<String?>(null) }
    var statusBad by remember { mutableStateOf(false) }
    var created by remember { mutableStateOf<PhotoCodec.Created?>(null) }
    var createdFile by remember { mutableStateOf<File?>(null) }
    var verified by remember { mutableStateOf<Boolean?>(null) }
    var secret by remember { mutableStateOf<String?>(null) }
    var secondsLeft by remember { mutableStateOf(0) }

    fun reset() {
        secret = null
        mode = Mode.NONE
        inner = null
        message = ""
        pin = ""
        info = null
        status = null
        created = null
        createdFile = null
        verified = null
    }

    fun take(uri: Uri) {
        scope.launch {
            reset()
            busy = true
            infoGood = true
            info = "Analyse de la photo…"
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    ImageValidation.validate(context, uri).getOrThrow()
                    val loaded = PhotoCodec.load(context, uri)
                    loaded to PhotoCodec.findMessage(loaded)
                }
            }
            result.fold(
                onSuccess = { (loaded, found) ->
                    bitmap = loaded
                    if (found != null) {
                        inner = found
                        mode = Mode.READ
                        info = "Cette photo contient un message secret. Entrez le code à 4 chiffres pour le lire."
                    } else {
                        mode = Mode.HIDE
                        info = "Aucun message dans cette photo : vous pouvez en cacher un."
                    }
                },
                onFailure = {
                    bitmap = null
                    infoGood = false
                    info = it.message ?: ImageValidation.ERROR_UNREADABLE
                }
            )
            busy = false
        }
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) take(uri)
    }

    LaunchedEffect(initialUri) {
        if (initialUri != null) take(initialUri)
    }

    // Le message s'efface seul après quelques secondes.
    LaunchedEffect(secret) {
        if (secret != null) {
            secondsLeft = SECRET_VISIBLE_SECONDS
            while (secondsLeft > 0) {
                delay(1000)
                secondsLeft -= 1
            }
            secret = null
        }
    }

    // Et dès que l'application passe en arrière-plan.
    DisposableEffect(context) {
        val owner = context as? LifecycleOwner
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) secret = null
        }
        owner?.lifecycle?.addObserver(observer)
        onDispose { owner?.lifecycle?.removeObserver(observer) }
    }

    fun runHide() {
        val bmp = bitmap
        if (bmp == null) { statusBad = true; status = "Choisissez d'abord une photo."; return }
        if (MessageDraft.usedBytes(message) == 0) { statusBad = true; status = "Écrivez votre message."; return }
        if (!SecretCodec.isValidPin(pin)) { statusBad = true; status = "Le code doit faire exactement 4 chiffres."; return }
        val text = message
        val code = pin
        scope.launch {
            busy = true
            statusBad = false
            status = "Chiffrement et dissimulation en cours…"
            created = null
            verified = null
            val outcome = withContext(Dispatchers.IO) {
                runCatching {
                    val c = PhotoCodec.hide(bmp, text, code)
                    val ok = runCatching {
                        val back = PhotoCodec.findMessage(PhotoCodec.decodeBytes(c.jpeg))
                        back != null && SecretCodec.decrypt(back, code) == text
                    }.getOrDefault(false)
                    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
                    val file = File(dir, "kachima-photo-secrete.jpg")
                    file.writeBytes(c.jpeg)
                    Triple(c, ok, file)
                }
            }
            outcome.fold(
                onSuccess = { (c, ok, file) ->
                    created = c
                    createdFile = file
                    verified = ok
                    status = null
                    pin = ""
                    sharePhoto(context, file, c)
                },
                onFailure = {
                    statusBad = true
                    status = it.message ?: "Une erreur est survenue."
                }
            )
            busy = false
        }
    }

    fun runRead() {
        val encrypted = inner ?: return
        if (!SecretCodec.isValidPin(pin)) { statusBad = true; status = "Le code doit faire exactement 4 chiffres."; return }
        val code = pin
        scope.launch {
            busy = true
            statusBad = false
            status = "Déchiffrement…"
            val result = withContext(Dispatchers.IO) { runCatching { SecretCodec.decrypt(encrypted, code) } }
            result.fold(
                onSuccess = { secret = it; status = null; pin = "" },
                onFailure = { statusBad = true; status = "Code incorrect. Vérifiez-le et réessayez." }
            )
            busy = false
        }
    }

    MaterialTheme {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(KachimaNavy)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Column(Modifier.fillMaxWidth()) {
                Text("KACHIMA", color = KachimaGold, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
                Text("UN MESSAGE DANS UNE PHOTO", color = KachimaCyan, style = MaterialTheme.typography.labelSmall)
            }

            PhotoCard(bitmap)

            Button(
                onClick = { picker.launch(arrayOf("image/jpeg", "image/png", "image/webp")) },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = KachimaGold,
                    contentColor = KachimaNavy,
                    disabledContainerColor = KachimaGold.copy(alpha = 0.45f)
                )
            ) {
                Text(if (bitmap == null) "Choisir une photo" else "Changer de photo", fontWeight = FontWeight.Bold)
            }
            Text(
                "Pour cacher un message, ou pour lire celui d'une photo reçue. Vous pouvez aussi partager une photo reçue vers KACHIMA.",
                color = KachimaText.copy(alpha = 0.75f),
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center
            )

            val shownInfo = info
            if (shownInfo != null) {
                Text(
                    shownInfo,
                    color = if (infoGood) KachimaText else KachimaBad,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.testTag("info")
                )
            }

            if (mode == Mode.HIDE) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = KachimaPanel),
                    shape = RoundedCornerShape(15.dp)
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Écrivez votre message", color = KachimaGold, fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = message,
                            onValueChange = { message = MessageDraft.limit(it) },
                            modifier = Modifier.fillMaxWidth().testTag("message"),
                            minLines = 3,
                            maxLines = 6,
                            label = { Text("Message") }
                        )
                        Text(
                            "${MessageDraft.usedBytes(message)} / ${MessageDraft.MAX_UTF8_BYTES} octets",
                            color = KachimaText.copy(alpha = 0.75f),
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.align(Alignment.End)
                        )
                        PinField(pin) { pin = it }
                        Button(
                            onClick = { runHide() },
                            enabled = !busy,
                            modifier = Modifier.fillMaxWidth().height(52.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = KachimaGold,
                                contentColor = KachimaNavy,
                                disabledContainerColor = KachimaGold.copy(alpha = 0.45f)
                            )
                        ) { Text("Cacher et envoyer", fontWeight = FontWeight.Bold) }
                    }
                }
            }

            if (mode == Mode.READ) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = KachimaPanel),
                    shape = RoundedCornerShape(15.dp)
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Entrez le code à 4 chiffres", color = KachimaGold, fontWeight = FontWeight.Bold)
                        PinField(pin) {
                            pin = it
                            if (it.length == SecretCodec.PIN_DIGITS && !busy) runRead()
                        }
                        Button(
                            onClick = { runRead() },
                            enabled = !busy,
                            modifier = Modifier.fillMaxWidth().height(52.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = KachimaGold,
                                contentColor = KachimaNavy,
                                disabledContainerColor = KachimaGold.copy(alpha = 0.45f)
                            )
                        ) { Text("Lire le message", fontWeight = FontWeight.Bold) }
                    }
                }
            }

            val shownStatus = status
            if (shownStatus != null) {
                Text(
                    shownStatus,
                    color = if (statusBad) KachimaBad else KachimaText,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.testTag("status")
                )
            }

            val readyFile = createdFile
            val readyPhoto = created
            if (readyFile != null && readyPhoto != null) {
                InfoCard(
                    title = "Votre photo secrète est prête",
                    body = (if (verified == true) "Vérifié : la photo se relit correctement avec votre code.\n"
                    else "La vérification a échoué. Essayez avec une autre photo, plus détaillée.\n") +
                        "Envoyez-la comme une photo, puis donnez le code de vive voix. Une capture d'écran ou un recadrage détruit le message."
                )
                OutlinedButton(
                    onClick = { sharePhoto(context, readyFile, readyPhoto) },
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) { Text("Envoyer à nouveau", color = KachimaGold) }
            }

            val shownSecret = secret
            if (shownSecret != null) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = KachimaPanel),
                    shape = RoundedCornerShape(15.dp)
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("MESSAGE SECRET", color = KachimaCyan, style = MaterialTheme.typography.labelMedium)
                        Text(
                            shownSecret,
                            color = KachimaText,
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.testTag("secret")
                        )
                        Box(
                            Modifier
                                .fillMaxWidth(secondsLeft.coerceIn(0, SECRET_VISIBLE_SECONDS) / SECRET_VISIBLE_SECONDS.toFloat())
                                .height(6.dp)
                                .background(KachimaCyan, RoundedCornerShape(6.dp))
                        )
                        Text(
                            "Il disparaît dans $secondsLeft secondes.",
                            color = KachimaText.copy(alpha = 0.75f),
                            style = MaterialTheme.typography.labelSmall
                        )
                        OutlinedButton(onClick = { secret = null }, modifier = Modifier.fillMaxWidth()) {
                            Text("Masquer maintenant", color = KachimaGold)
                        }
                    }
                }
            }

            Spacer(Modifier.height(4.dp))
            InfoCard(
                title = "Limites à connaître",
                body = "Un code à 4 chiffres n'offre que 10 000 possibilités : une personne qui a la photo et sait programmer peut le retrouver. " +
                    "Il protège contre les curieux, pas contre un attaquant déterminé. " +
                    "Le message survit à la recompression habituelle des messageries, pas à un recadrage, une rotation ou une capture d'écran. " +
                    "Un spécialiste peut détecter qu'une photo contient des données cachées. " +
                    "Cette application n'a pas été auditée par un expert indépendant."
            )
            Text("KACHIMA ${BuildConfig.VERSION_NAME}", color = Color(0xFF91A9BA), style = MaterialTheme.typography.labelSmall)
        }
    }
}

@androidx.compose.runtime.Composable
private fun PinField(value: String, onChange: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = { raw -> onChange(raw.filter { it in '0'..'9' }.take(SecretCodec.PIN_DIGITS)) },
        modifier = Modifier.fillMaxWidth().testTag("pin"),
        singleLine = true,
        label = { Text("Code à 4 chiffres") },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
        visualTransformation = PasswordVisualTransformation()
    )
}

@androidx.compose.runtime.Composable
private fun InfoCard(title: String, body: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = KachimaPanel),
        shape = RoundedCornerShape(15.dp)
    ) {
        Column(Modifier.padding(16.dp)) {
            Text(title, color = KachimaGold, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(7.dp))
            Text(body, color = KachimaText, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@androidx.compose.runtime.Composable
private fun PhotoCard(bitmap: Bitmap?) {
    Card(
        modifier = Modifier.fillMaxWidth().height(200.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0C2940)),
        shape = RoundedCornerShape(20.dp)
    ) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (bitmap != null) {
                Image(
                    bitmap = bitmap.asImageBitmap(),
                    contentDescription = "Aperçu de la photo choisie",
                    modifier = Modifier.fillMaxSize().padding(6.dp),
                    contentScale = ContentScale.Fit
                )
            } else {
                Text("AUCUNE PHOTO", color = KachimaText.copy(alpha = 0.8f), style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

/** Ouvre la fenêtre d'envoi du téléphone avec la photo et, si l'adresse du lecteur est connue, un lien. */
private fun sharePhoto(context: Context, file: File, created: PhotoCodec.Created) {
    val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
    val base = BuildConfig.READER_BASE_URL
    val text = if (base.isNotBlank()) {
        "Message secret KACHIMA. Pour le lire, touchez ce lien et tapez le code à 4 chiffres : " +
            SecretCodec.readerLink(base, created.inner)
    } else {
        "Message secret KACHIMA."
    }
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/jpeg"
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_TEXT, text)
        clipData = ClipData.newRawUri("", uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    val chooser = Intent.createChooser(send, "Envoyer la photo secrète")
    if (context !is Activity) chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(chooser)
}
