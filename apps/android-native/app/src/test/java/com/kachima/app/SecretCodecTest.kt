package com.kachima.app

import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.Random
import javax.imageio.IIOImage
import javax.imageio.ImageIO
import javax.imageio.ImageWriteParam
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** Tests du noyau sur la JVM : aucune dépendance Android, aucune émulation de téléphone. */
class SecretCodecTest {
    private val message = "Rendez-vous demain à 18h devant la gare."
    private val pin = "4821"

    // ---- outils de test --------------------------------------------------------------

    /** Photo synthétique avec dégradés, formes et grain, pour ressembler à une vraie photo. */
    private fun synthPhoto(w: Int, h: Int, seed: Long = 7): BufferedImage {
        val img = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
        val rnd = Random(seed)
        for (y in 0 until h) for (x in 0 until w) {
            val r = (60 + 120 * x / w + rnd.nextInt(9)).coerceIn(0, 255)
            val g = (40 + 140 * y / h + rnd.nextInt(9)).coerceIn(0, 255)
            val b = (150 - 60 * x / w + 40 * y / h + rnd.nextInt(9)).coerceIn(0, 255)
            img.setRGB(x, y, (r shl 16) or (g shl 8) or b)
        }
        val g2 = img.createGraphics()
        for (i in 0 until 40) {
            g2.color = java.awt.Color(rnd.nextInt(256), rnd.nextInt(256), rnd.nextInt(256))
            val d = 30 + rnd.nextInt(w / 5)
            g2.fillOval(rnd.nextInt(w), rnd.nextInt(h), d, d)
        }
        g2.dispose()
        return img
    }

    private fun renderer(src: BufferedImage): (Int, Int) -> SecretCodec.Raster = { w, h ->
        val out = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
        val g = out.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC)
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY)
        g.color = java.awt.Color.WHITE
        g.fillRect(0, 0, w, h)
        g.drawImage(src, 0, 0, w, h, null)
        g.dispose()
        val px = IntArray(w * h)
        out.getRGB(0, 0, w, h, px, 0, w)
        SecretCodec.Raster(w, h, IntArray(px.size) { px[it] and 0xFFFFFF })
    }

    private fun toImage(r: SecretCodec.Raster): BufferedImage {
        val img = BufferedImage(r.width, r.height, BufferedImage.TYPE_INT_RGB)
        img.setRGB(0, 0, r.width, r.height, r.rgb, 0, r.width)
        return img
    }

    private fun jpeg(img: BufferedImage, quality: Float): ByteArray {
        val writer = ImageIO.getImageWritersByFormatName("jpeg").next()
        val param = writer.defaultWriteParam.apply {
            compressionMode = ImageWriteParam.MODE_EXPLICIT
            compressionQuality = quality
        }
        val bos = ByteArrayOutputStream()
        ImageIO.createImageOutputStream(bos).use { ios ->
            writer.output = ios
            writer.write(null, IIOImage(img, null, null), param)
        }
        writer.dispose()
        return bos.toByteArray()
    }

    private fun decode(bytes: ByteArray): BufferedImage = ImageIO.read(ByteArrayInputStream(bytes))

    private fun scale(img: BufferedImage, f: Double): BufferedImage {
        val w = Math.round(img.width * f).toInt(); val h = Math.round(img.height * f).toInt()
        val out = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
        val g = out.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC)
        g.drawImage(img, 0, 0, w, h, null)
        g.dispose()
        return out
    }

    private fun hideInto(src: BufferedImage): BufferedImage {
        val hidden = SecretCodec.hide(src.width, src.height, renderer(src), message, pin)
        return toImage(hidden.image)
    }

    private fun readBack(img: BufferedImage): String? {
        val inner = SecretCodec.findInner(img.width, img.height, renderer(img)) ?: return null
        return SecretCodec.decrypt(inner, pin)
    }

    // ---- format ----------------------------------------------------------------------

    @Test
    fun codeValide_quatreChiffresExactement() {
        assertTrue(SecretCodec.isValidPin("0000"))
        assertTrue(SecretCodec.isValidPin("4821"))
        assertFalse(SecretCodec.isValidPin("482"))
        assertFalse(SecretCodec.isValidPin("48210"))
        assertFalse(SecretCodec.isValidPin("48a1"))
        assertFalse(SecretCodec.isValidPin(""))
    }

    @Test
    fun trame_allerRetour_etCrcDetecteLaCorruption() {
        val inner = SecretCodec.encrypt(message, pin)
        val frame = SecretCodec.buildFrame(inner)
        assertEquals(SecretCodec.FRAME_BYTES, frame.size)
        assertArrayEquals(inner, SecretCodec.parseFrame(frame))
        frame[10] = (frame[10].toInt() xor 1).toByte()
        assertNull(SecretCodec.parseFrame(frame))
    }

    @Test
    fun chiffrement_mauvaisCodeRefuse_etMessageTropLongRefuse() {
        val inner = SecretCodec.encrypt(message, pin)
        assertEquals(message, SecretCodec.decrypt(inner, pin))
        try { SecretCodec.decrypt(inner, "1111"); fail("le mauvais code doit être refusé") } catch (e: SecretCodec.BadPinException) { }
        try { SecretCodec.encrypt("x".repeat(SecretCodec.MAX_MESSAGE_BYTES + 1), pin); fail() } catch (e: SecretCodec.MessageTooLongException) { }
        assertEquals("é".repeat(100), SecretCodec.decrypt(SecretCodec.encrypt("é".repeat(100), pin), pin))
    }

    // ---- dissimulation ---------------------------------------------------------------

    @Test
    fun dissimulation_directe_sansCompression() {
        val src = synthPhoto(1600, 1200)
        val hidden = SecretCodec.hide(1600, 1200, renderer(src), message, pin)
        val back = SecretCodec.findInner(hidden.image.width, hidden.image.height) { w, h ->
            assertEquals(hidden.image.width, w); assertEquals(hidden.image.height, h); hidden.image
        }
        assertNotNull(back)
        assertEquals(message, SecretCodec.decrypt(back!!, pin))
    }

    @Test
    fun resisteALaRecompressionJpegDesMessageries() {
        val stego = hideInto(synthPhoto(1600, 1200))
        for (q in floatArrayOf(0.95f, 0.8f, 0.7f, 0.5f, 0.35f)) {
            assertEquals("JPEG qualité $q", message, readBack(decode(jpeg(stego, q))))
        }
    }

    @Test
    fun resisteADeuxRecompressionsSuccessives() {
        val stego = hideInto(synthPhoto(1200, 1600))
        val twice = decode(jpeg(decode(jpeg(stego, 0.6f)), 0.6f))
        assertEquals(message, readBack(twice))
    }

    @Test
    fun resisteAUnAgrandissementEtUneRecompression() {
        val stego = hideInto(synthPhoto(1280, 720))
        assertEquals(message, readBack(decode(jpeg(scale(stego, 1.25), 0.75f))))
    }

    @Test
    fun resisteAUneLegereReductionDeTaille() {
        val stego = hideInto(synthPhoto(1600, 1200))
        assertEquals(message, readBack(decode(jpeg(scale(stego, 0.9), 0.85f))))
    }

    @Test
    fun photoSansMessage_neDonneRien_etMauvaisCodeEstRefuse() {
        val plain = synthPhoto(1600, 1200, seed = 99)
        assertNull(SecretCodec.findInner(plain.width, plain.height, renderer(plain)))
        val stego = decode(jpeg(hideInto(synthPhoto(1600, 1200)), 0.7f))
        val inner = SecretCodec.findInner(stego.width, stego.height, renderer(stego))
        assertNotNull(inner)
        try { SecretCodec.decrypt(inner!!, "0000"); fail() } catch (e: SecretCodec.BadPinException) { }
    }

    @Test
    fun refuseLesPhotosTropPetitesOuTropAllongees() {
        val tiny = synthPhoto(150, 100)
        try { SecretCodec.hide(150, 100, renderer(tiny), message, pin); fail() } catch (e: SecretCodec.PhotoTooSmallException) { }
        val pano = synthPhoto(3000, 600)
        try { SecretCodec.hide(3000, 600, renderer(pano), message, pin); fail() } catch (e: SecretCodec.PhotoTooNarrowException) { }
    }

    // ---- compatibilité avec KACHIMA Web ----------------------------------------------

    @Test
    fun litUnePhotoCreeeParLApplicationWeb() {
        val bytes = javaClass.getResourceAsStream("/photo-kachima-web.jpg")!!.readBytes()
        val img = decode(bytes)
        val inner = SecretCodec.findInner(img.width, img.height, renderer(img))
        assertNotNull("la photo créée par KACHIMA Web doit être reconnue", inner)
        assertEquals(message, SecretCodec.decrypt(inner!!, "4821"))
    }

    @Test
    fun lienLecteurContientLeMessageChiffre() {
        val inner = SecretCodec.encrypt(message, pin)
        val link = SecretCodec.readerLink("https://exemple.test/kachima-web/", inner)
        assertTrue(link.startsWith("https://exemple.test/kachima-web/#m="))
        val payload = link.substringAfter("#m=")
        assertArrayEquals(inner, java.util.Base64.getUrlDecoder().decode(payload))
    }
}
