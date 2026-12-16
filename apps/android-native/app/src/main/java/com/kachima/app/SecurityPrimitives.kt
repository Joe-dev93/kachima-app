package com.kachima.app

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.InputStream
import java.net.URI

internal object ImageValidation {
    const val MAX_SIDE_PX = 12_000
    const val MAX_TOTAL_PIXELS = 24_000_000L

    const val ERROR_UNREADABLE =
        "Image illisible : le fichier est abîmé ou n'est plus accessible. Choisissez une autre photo."
    const val ERROR_FORMAT =
        "Format non pris en charge. Choisissez une photo JPEG, PNG ou WebP (pas de HEIC, GIF, PDF ou vidéo)."
    const val ERROR_DIMENSIONS =
        "Photo trop grande : 12 000 px par côté et 24 mégapixels au maximum. Réduisez-la ou choisissez-en une plus petite."

    private fun readHeader(stream: InputStream): ByteArray {
        val header = ByteArray(12)
        var offset = 0
        while (offset < header.size) {
            val count = stream.read(header, offset, header.size - offset)
            if (count <= 0) break
            offset += count
        }
        return header.copyOf(offset)
    }

    fun hasSupportedSignature(bytes: ByteArray): Boolean {
        if (bytes.size < 12) return false
        val jpeg = bytes[0] == 0xFF.toByte() &&
            bytes[1] == 0xD8.toByte() &&
            bytes[2] == 0xFF.toByte()
        val png = bytes.copyOfRange(0, 8).contentEquals(
            byteArrayOf(
                0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
            )
        )
        val webp = bytes.copyOfRange(0, 4).decodeToString() == "RIFF" &&
            bytes.copyOfRange(8, 12).decodeToString() == "WEBP"
        return jpeg || png || webp
    }

    fun dimensionsAreAllowed(width: Int, height: Int): Boolean {
        if (width <= 0 || height <= 0) return false
        if (width > MAX_SIDE_PX || height > MAX_SIDE_PX) return false
        return width.toLong() * height.toLong() <= MAX_TOTAL_PIXELS
    }

    fun validate(context: Context, uri: Uri): Result<Pair<Int, Int>> = runCatching {
        val signature = context.contentResolver.openInputStream(uri)?.use(::readHeader)
            ?: error(ERROR_UNREADABLE)
        require(hasSupportedSignature(signature)) { ERROR_FORMAT }

        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { stream ->
            // With inJustDecodeBounds the call returns null by design: the result is
            // carried by `options`, so the return value must not be used as a success flag.
            BitmapFactory.decodeStream(stream, null, options)
            true
        } ?: error(ERROR_UNREADABLE)

        require(options.outMimeType in setOf("image/jpeg", "image/png", "image/webp")) {
            ERROR_FORMAT
        }
        require(dimensionsAreAllowed(options.outWidth, options.outHeight)) {
            ERROR_DIMENSIONS
        }
        options.outWidth to options.outHeight
    }
}

internal object ReaderLinks {
    fun build(readerBaseUrl: String, reference: String): String? {
        val base = runCatching { URI(readerBaseUrl) }.getOrNull() ?: return null
        if (!base.scheme.equals("https", ignoreCase = true)) return null
        if (base.host.isNullOrBlank() || base.rawUserInfo != null) return null
        if (base.rawQuery != null || base.rawFragment != null) return null
        val normalizedPath = base.path.trimEnd('/')
        if (!reference.matches(Regex("[A-Za-z0-9_-]{16,256}"))) return null
        return URI("https", null, base.host, base.port, "$normalizedPath/read/$reference", null, null).toASCIIString()
    }
}
