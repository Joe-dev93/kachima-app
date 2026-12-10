package com.kachima.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    var selectedImage by remember { mutableStateOf<Uri?>(null) }
                    var status by remember {
                        mutableStateOf("Sélectionnez une photo JPEG, PNG ou WebP.")
                    }
                    val picker = rememberLauncherForActivityResult(
                        contract = ActivityResultContracts.OpenDocument()
                    ) { uri ->
                        if (uri == null) {
                            status = "Aucune photo sélectionnée."
                            selectedImage = null
                        } else {
                            val result = ImageValidation.validate(this, uri)
                            result.fold(
                                onSuccess = { dimensions ->
                                    selectedImage = uri
                                    status = "Photo valide : ${dimensions.first} × ${dimensions.second} px."
                                },
                                onFailure = {
                                    selectedImage = null
                                    status = it.message ?: "Photo refusée."
                                }
                            )
                        }
                    }

                    Column(
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Text("KACHIMA", style = MaterialTheme.typography.headlineLarge)
                        Text("Préparez votre partage", style = MaterialTheme.typography.titleLarge)
                        Text(status, style = MaterialTheme.typography.bodyMedium)
                        Button(onClick = {
                            picker.launch(arrayOf("image/jpeg", "image/png", "image/webp"))
                        }) {
                            Text(if (selectedImage == null) "Choisir une photo" else "Remplacer la photo")
                        }
                        Text(
                            "Le partage reste indisponible tant que la création sécurisée du message, " +
                                "le paquet chiffré et une référence serveur réelle ne sont pas raccordés."
                        )
                    }
                }
            }
        }
    }

    @Suppress("unused")
    private fun shareReaderLink(reference: String) {
        val url = ReaderLinks.build(BuildConfig.READER_BASE_URL, reference) ?: return
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, url)
        }
        startActivity(Intent.createChooser(send, "Partager le lien KACHIMA"))
    }
}
