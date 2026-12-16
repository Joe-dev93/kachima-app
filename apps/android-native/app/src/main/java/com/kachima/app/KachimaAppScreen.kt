package com.kachima.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val KachimaNavy = Color(0xFF020B18)
private val KachimaPanel = Color(0xFF061A2B)
private val KachimaGold = Color(0xFFFFD36A)
private val KachimaCyan = Color(0xFF00D8EE)
private val KachimaText = Color(0xFFF3F7FF)

@androidx.compose.runtime.Composable
internal fun KachimaAppScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var selectedImage by remember { mutableStateOf<Uri?>(null) }
    var messageText by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("Sélectionnez une photo JPEG, PNG ou WebP.") }
    var selectionError by remember { mutableStateOf<String?>(null) }
    var isSelecting by remember { mutableStateOf(false) }

    val picker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                isSelecting = true
                selectionError = null
                val result = withContext(Dispatchers.IO) {
                    ImageValidation.validate(context, uri)
                }
                result.fold(
                    onSuccess = { dimensions ->
                        selectedImage = uri
                        status = "Photo valide : ${dimensions.first} × ${dimensions.second} px."
                    },
                    onFailure = {
                        selectionError = it.message ?: "Photo refusée."
                        status = "La photo n'a pas été acceptée."
                    }
                )
                isSelecting = false
            }
        } else {
            status = if (selectedImage == null) {
                "Aucune photo sélectionnée."
            } else {
                "Sélection annulée : la photo actuelle est conservée."
            }
        }
    }

    MaterialTheme {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(KachimaNavy)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 52.dp, height = 34.dp)
                        .background(Color.Transparent, RoundedCornerShape(50))
                        .padding(3.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(KachimaCyan.copy(alpha = 0.18f), RoundedCornerShape(50))
                    )
                    Text("◉", color = KachimaGold, style = MaterialTheme.typography.headlineMedium)
                }
                Column {
                    Text(
                        "KACHIMA",
                        color = KachimaGold,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        "LA CONFIDENTIALITÉ EN IMAGE",
                        color = KachimaCyan,
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }

            Spacer(Modifier.height(4.dp))
            Text(
                "ESPACE EXPÉDITEUR",
                color = KachimaCyan,
                style = MaterialTheme.typography.labelMedium
            )
            Text(
                "Choisissez votre photo",
                color = KachimaGold,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.ExtraBold,
                textAlign = TextAlign.Center
            )
            Text(
                "Sélectionnez une image depuis votre téléphone. Elle reste locale pendant cette étape.",
                color = KachimaText,
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center
            )

            InfoCard(
                title = "Comment ça marche",
                body = "1. Choisissez une photo.\n2. Écrivez votre message (${MessageDraft.MAX_UTF8_BYTES} octets au maximum).\n3. Le chiffrement et le partage seront ajoutés dans une prochaine version : pour l'instant, rien n'est envoyé et rien n'est enregistré."
            )

            PhotoPreview(context = context, uri = selectedImage)

            Button(
                onClick = { picker.launch(arrayOf("image/jpeg", "image/png", "image/webp")) },
                enabled = !isSelecting,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = KachimaGold,
                    contentColor = KachimaNavy,
                    disabledContainerColor = KachimaGold.copy(alpha = 0.45f)
                )
            ) {
                Text(
                    if (isSelecting) "Vérification de la photo…"
                    else if (selectedImage == null) "Sélectionner une photo"
                    else "Choisir une autre photo",
                    fontWeight = FontWeight.Bold
                )
            }

            if (selectedImage != null) {
                TextButton(onClick = {
                    selectedImage = null
                    messageText = ""
                    selectionError = null
                    status = "Photo retirée. Le brouillon a été effacé de l'écran."
                }) {
                    Text("Retirer la photo et effacer le brouillon", color = Color(0xFFFFBDAA))
                }
            }

            Text(
                status,
                color = if (selectionError == null) KachimaText else Color(0xFFFFB6B6),
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center
            )
            if (selectionError != null) {
                InfoCard(title = "Photo refusée", body = selectionError!!)
            }

            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = KachimaPanel),
                shape = RoundedCornerShape(15.dp)
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(
                        "Votre brouillon de message",
                        color = KachimaGold,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        if (selectedImage == null) {
                            "Étape 2 : choisissez d'abord une photo (étape 1) pour pouvoir écrire votre message."
                        } else {
                            "Le texte reste uniquement en mémoire locale. Il n'est pas encore chiffré ni partagé."
                        },
                        color = KachimaText,
                        style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = messageText,
                        onValueChange = { messageText = MessageDraft.limit(it) },
                        enabled = selectedImage != null,
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 4,
                        maxLines = 6,
                        label = { Text("Message (facultatif)") },
                        placeholder = { Text("Écrivez votre message ici…") }
                    )
                    Text(
                        "${MessageDraft.usedBytes(messageText)} / ${MessageDraft.MAX_UTF8_BYTES} octets",
                        color = KachimaText.copy(alpha = 0.75f),
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.align(Alignment.End).padding(top = 6.dp)
                    )
                    Text(
                        "Une lettre simple compte 1 octet, une lettre accentuée 2, un emoji 4. Au-delà de la limite, le texte est coupé.",
                        color = KachimaText.copy(alpha = 0.6f),
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }

            InfoCard(
                title = "Étape 1 — Sélection locale",
                body = "Formats acceptés : JPEG, PNG et WebP. Dimensions maximales : 12 000 px par côté et 24 mégapixels. La photo n'est pas envoyée à un serveur par cette étape."
            )
            InfoCard(
                title = "Fonctions encore en développement",
                body = "Le chiffrement, la dissimulation du message dans l'image et le lecteur Web ne sont pas encore raccordés. Aucun message secret final n'a été créé ou partagé."
            )

            Button(
                onClick = {},
                enabled = false,
                modifier = Modifier.fillMaxWidth().height(50.dp),
                colors = ButtonDefaults.buttonColors(
                    disabledContainerColor = Color(0xFF17435A),
                    disabledContentColor = KachimaText.copy(alpha = 0.8f)
                )
            ) {
                Text("Partager — bientôt disponible")
            }

            Text(
                "Le brouillon n'est pas enregistré durablement. Retirer la photo efface le texte de l'écran ; cela ne garantit pas l'effacement sécurisé de toutes les traces.",
                color = Color(0xFF91A9BA),
                style = MaterialTheme.typography.labelSmall,
                textAlign = TextAlign.Center
            )
        }
    }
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
private fun PhotoPreview(context: Context, uri: Uri?) {
    var bitmap by remember(uri) { mutableStateOf<Bitmap?>(null) }
    var failure by remember(uri) { mutableStateOf<String?>(null) }

    LaunchedEffect(uri) {
        bitmap = null
        failure = null
        if (uri != null) {
            try {
                val decoded = loadBoundedPreview(context, uri)
                bitmap = decoded
                if (decoded == null) failure = "décodage impossible"
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Throwable) {
                // Shown on screen so a test on a real phone tells exactly what failed.
                failure = error::class.java.simpleName
            }
        }
    }
    // The bitmap is deliberately NOT recycled by hand: the garbage collector releases it,
    // which removes any risk of drawing a recycled bitmap.

    Card(
        modifier = Modifier.fillMaxWidth().height(220.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFF0C2940)),
        shape = RoundedCornerShape(20.dp)
    ) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            val currentBitmap = bitmap
            if (currentBitmap != null) {
                Image(
                    bitmap = currentBitmap.asImageBitmap(),
                    contentDescription = "Aperçu de la photo sélectionnée",
                    modifier = Modifier.fillMaxSize().padding(6.dp),
                    contentScale = ContentScale.Fit
                )
            } else {
                Text(
                    when {
                        uri == null -> "AUCUNE PHOTO SÉLECTIONNÉE"
                        failure != null -> "Aperçu indisponible ($failure)"
                        else -> "Chargement de l'aperçu…"
                    },
                    color = KachimaText.copy(alpha = 0.8f),
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

private suspend fun loadBoundedPreview(context: Context, uri: Uri): Bitmap? =
    withContext(Dispatchers.IO) {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use {
            // With inJustDecodeBounds the call returns null by design: the result is
            // carried by `bounds`, so the return value must not be used as a success flag.
            BitmapFactory.decodeStream(it, null, bounds)
            true
        } ?: return@withContext null

        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@withContext null

        var sampleSize = 1
        while (
            bounds.outWidth / sampleSize > 1600 ||
            bounds.outHeight / sampleSize > 1600 ||
            (bounds.outWidth.toLong() / sampleSize) *
                (bounds.outHeight.toLong() / sampleSize) > 2_500_000L
        ) {
            sampleSize *= 2
        }

        val options = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, options)
        }
    }
