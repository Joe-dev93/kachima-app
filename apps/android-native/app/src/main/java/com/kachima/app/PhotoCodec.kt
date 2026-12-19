package com.kachima.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import java.io.ByteArrayOutputStream

/** Raccord Android du noyau [SecretCodec] : décodage de la photo, redimensionnement, encodage JPEG. */
internal object PhotoCodec {
    private const val JPEG_QUALITY = 95

    class Created(val jpeg: ByteArray, val inner: ByteArray)

    /** Décode la photo (en la réduisant si elle est très grande) et applique son orientation EXIF. */
    fun load(context: Context, uri: Uri): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, bounds)
            true
        } ?: error(ImageValidation.ERROR_UNREADABLE)
        val longest = maxOf(bounds.outWidth, bounds.outHeight)
        var sample = 1
        while (longest / (sample * 2) >= SecretCodec.LONG_SIDE) sample *= 2
        val options = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, options)
        } ?: error(ImageValidation.ERROR_UNREADABLE)
        val orientation = runCatching {
            context.contentResolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            }
        }.getOrNull() ?: ExifInterface.ORIENTATION_NORMAL
        return applyOrientation(decoded, orientation)
    }

    fun decodeBytes(bytes: ByteArray): Bitmap =
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: error(ImageValidation.ERROR_UNREADABLE)

    private fun applyOrientation(src: Bitmap, orientation: Int): Bitmap {
        val m = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(-90f); m.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(-90f)
            else -> return src
        }
        return Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
    }

    /** Dessine la photo aux dimensions demandées, sur fond blanc, avec lissage. */
    private fun renderer(src: Bitmap): (Int, Int) -> SecretCodec.Raster = { w, h ->
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        canvas.drawColor(Color.WHITE)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
        canvas.drawBitmap(src, Rect(0, 0, src.width, src.height), Rect(0, 0, w, h), paint)
        val px = IntArray(w * h)
        out.getPixels(px, 0, w, 0, 0, w, h)
        out.recycle()
        SecretCodec.Raster(w, h, IntArray(px.size) { px[it] and 0xFFFFFF })
    }

    private fun toJpeg(r: SecretCodec.Raster): ByteArray {
        val bmp = Bitmap.createBitmap(r.width, r.height, Bitmap.Config.ARGB_8888)
        bmp.setPixels(IntArray(r.rgb.size) { r.rgb[it] or (0xFF shl 24) }, 0, r.width, 0, 0, r.width, r.height)
        val out = ByteArrayOutputStream()
        check(bmp.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)) { "Encodage JPEG impossible." }
        bmp.recycle()
        return out.toByteArray()
    }

    /** Message chiffré trouvé dans la photo (sans connaître le code), ou null. */
    fun findMessage(bitmap: Bitmap): ByteArray? =
        SecretCodec.findInner(bitmap.width, bitmap.height, renderer(bitmap))

    fun hide(bitmap: Bitmap, text: String, pin: String): Created {
        val hidden = SecretCodec.hide(bitmap.width, bitmap.height, renderer(bitmap), text, pin)
        return Created(toJpeg(hidden.image), hidden.inner)
    }
}
