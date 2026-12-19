package com.kachima.app

import java.security.SecureRandom
import java.text.Normalizer
import java.util.zip.CRC32
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Noyau « message chiffré caché dans une photo ».
 *
 * Kotlin pur (aucune dépendance Android) pour pouvoir être testé sur la JVM.
 * Le format est IDENTIQUE à celui de KACHIMA Web : une photo créée ici se lit dans
 * l'application web, et inversement.
 *
 *  - Chiffrement : AES-256-GCM, clé dérivée du code par PBKDF2-HMAC-SHA256 (600 000 itérations),
 *    sel 16 octets, IV 12 octets, donnée authentifiée = octet de version 1.
 *  - Trame de 256 octets : longueur (2) + données (250) + CRC32 (4).
 *  - Dissimulation : modulation par quantification (QIM) des coefficients DCT (2,1) et (1,2) de la
 *    luminance, blocs de 8x8, pas de 56, blocs répartis par une permutation à graine fixe.
 *
 * ATTENTION : avec un code à 4 chiffres, il n'y a que 10 000 possibilités. Une personne qui possède
 * la photo peut retrouver le code hors ligne. Ce n'est pas une protection contre un attaquant motivé.
 */
internal object SecretCodec {
    const val LONG_SIDE = 1024
    const val FRAME_BYTES = 256
    const val DATA_BYTES = 250
    const val MAX_MESSAGE_BYTES = 200
    const val PBKDF2_ITERATIONS = 600_000
    const val MIN_BLOCKS = 6144
    const val PIN_DIGITS = 4
    private const val DELTA = 56.0
    private const val SEED = 0x4B414348
    private val COEFS = arrayOf(intArrayOf(2, 1), intArrayOf(1, 2))
    private val AAD = byteArrayOf(1)
    private val TRIES = arrayOf(
        intArrayOf(0, 0), intArrayOf(8, 0), intArrayOf(-8, 0), intArrayOf(0, 8), intArrayOf(0, -8),
        intArrayOf(8, 8), intArrayOf(-8, -8), intArrayOf(8, -8), intArrayOf(-8, 8)
    )

    class BadPinException : Exception("Code incorrect ou message abîmé.")
    class MessageTooLongException : Exception("Message trop long.")
    class PhotoTooSmallException : Exception("Photo trop petite : choisissez une photo d'au moins 200 pixels.")
    class PhotoTooNarrowException :
        Exception("Photo trop allongée : choisissez une photo de forme plus classique (pas de panorama).")

    /** Image en pixels 0xRRGGBB, ligne par ligne. */
    class Raster(val width: Int, val height: Int, val rgb: IntArray) {
        init { require(rgb.size == width * height) }
    }

    fun isValidPin(pin: String): Boolean = pin.length == PIN_DIGITS && pin.all { it in '0'..'9' }

    // ---------------------------------------------------------------- chiffrement

    private fun deriveKey(pin: String, salt: ByteArray): SecretKeySpec {
        val spec = PBEKeySpec(Normalizer.normalize(pin, Normalizer.Form.NFKC).toCharArray(), salt, PBKDF2_ITERATIONS, 256)
        try {
            val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
            return SecretKeySpec(raw, "AES")
        } finally {
            spec.clearPassword()
        }
    }

    fun encrypt(text: String, pin: String, random: SecureRandom = SecureRandom()): ByteArray {
        val plain = text.toByteArray(Charsets.UTF_8)
        if (plain.size > MAX_MESSAGE_BYTES) throw MessageTooLongException()
        val salt = ByteArray(16).also { random.nextBytes(it) }
        val iv = ByteArray(12).also { random.nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, deriveKey(pin, salt), GCMParameterSpec(128, iv))
        cipher.updateAAD(AAD)
        val ct = cipher.doFinal(plain)
        val inner = ByteArray(1 + 16 + 12 + ct.size)
        inner[0] = 1
        salt.copyInto(inner, 1)
        iv.copyInto(inner, 17)
        ct.copyInto(inner, 29)
        if (inner.size > DATA_BYTES) throw MessageTooLongException()
        return inner
    }

    fun decrypt(inner: ByteArray, pin: String): String {
        if (inner.size < 29 + 16 || inner[0] != 1.toByte()) throw BadPinException()
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                deriveKey(pin, inner.copyOfRange(1, 17)),
                GCMParameterSpec(128, inner.copyOfRange(17, 29))
            )
            cipher.updateAAD(AAD)
            return String(cipher.doFinal(inner, 29, inner.size - 29), Charsets.UTF_8)
        } catch (e: java.security.GeneralSecurityException) {
            throw BadPinException()
        }
    }

    // ---------------------------------------------------------------- trame

    private fun crc32(bytes: ByteArray, length: Int): Long {
        val c = CRC32()
        c.update(bytes, 0, length)
        return c.value
    }

    fun buildFrame(inner: ByteArray): ByteArray {
        require(inner.size <= DATA_BYTES)
        val f = ByteArray(FRAME_BYTES)
        f[0] = (inner.size shr 8).toByte()
        f[1] = (inner.size and 255).toByte()
        inner.copyInto(f, 2)
        val c = crc32(f, FRAME_BYTES - 4)
        f[252] = (c shr 24).toByte(); f[253] = (c shr 16).toByte(); f[254] = (c shr 8).toByte(); f[255] = c.toByte()
        return f
    }

    fun parseFrame(f: ByteArray): ByteArray? {
        if (f.size != FRAME_BYTES) return null
        val stored = ((f[252].toLong() and 255) shl 24) or ((f[253].toLong() and 255) shl 16) or
            ((f[254].toLong() and 255) shl 8) or (f[255].toLong() and 255)
        if (crc32(f, FRAME_BYTES - 4) != stored) return null
        val len = ((f[0].toInt() and 255) shl 8) or (f[1].toInt() and 255)
        if (len > DATA_BYTES || len < 45) return null
        return f.copyOfRange(2, 2 + len)
    }

    private fun toBits(bytes: ByteArray): IntArray =
        IntArray(bytes.size * 8) { (bytes[it shr 3].toInt() shr (7 - (it and 7))) and 1 }

    private fun fromBits(bits: IntArray): ByteArray {
        val out = ByteArray(bits.size shr 3)
        for (i in bits.indices) if (bits[i] != 0) out[i shr 3] = (out[i shr 3].toInt() or (128 shr (i and 7))).toByte()
        return out
    }

    // ---------------------------------------------------------------- DCT par blocs

    private val T: Array<DoubleArray> = Array(8) { k ->
        DoubleArray(8) { i ->
            Math.cos((2 * i + 1) * k * Math.PI / 16) * (if (k == 0) Math.sqrt(1.0 / 8) else Math.sqrt(2.0 / 8))
        }
    }

    private fun dct(block: DoubleArray, out: DoubleArray) {
        val tmp = DoubleArray(64)
        for (k in 0 until 8) for (j in 0 until 8) {
            var s = 0.0
            for (i in 0 until 8) s += T[k][i] * block[i * 8 + j]
            tmp[k * 8 + j] = s
        }
        for (k in 0 until 8) for (l in 0 until 8) {
            var s = 0.0
            for (j in 0 until 8) s += tmp[k * 8 + j] * T[l][j]
            out[k * 8 + l] = s
        }
    }

    private fun idct(coef: DoubleArray, out: DoubleArray) {
        val tmp = DoubleArray(64)
        for (i in 0 until 8) for (l in 0 until 8) {
            var s = 0.0
            for (k in 0 until 8) s += T[k][i] * coef[k * 8 + l]
            tmp[i * 8 + l] = s
        }
        for (i in 0 until 8) for (j in 0 until 8) {
            var s = 0.0
            for (l in 0 until 8) s += tmp[i * 8 + l] * T[l][j]
            out[i * 8 + j] = s
        }
    }

    /** Arrondi identique à Math.round de JavaScript. */
    private fun jsRound(v: Double): Double = Math.floor(v + 0.5)

    private fun mulberry32(seed: Int): () -> Double {
        var a = seed
        return {
            a += 0x6D2B79F5
            var t = (a xor (a ushr 15)) * (1 or a)
            t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
            ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL) / 4294967296.0
        }
    }

    private fun owners(nBlocks: Int, nBits: Int): IntArray {
        val rnd = mulberry32(SEED)
        val p = IntArray(nBlocks) { it }
        for (i in nBlocks - 1 downTo 1) {
            val j = Math.floor(rnd() * (i + 1)).toInt()
            val t = p[i]; p[i] = p[j]; p[j] = t
        }
        return IntArray(nBlocks) { p[it] % nBits }
    }

    fun canonicalDims(w: Int, h: Int): Pair<Int, Int> {
        val s = LONG_SIDE.toDouble() / maxOf(w, h)
        return maxOf(8, (jsRound(w * s / 8) * 8).toInt()) to maxOf(8, (jsRound(h * s / 8) * 8).toInt())
    }

    private fun embedBits(img: Raster, bits: IntArray) {
        val w = img.width; val h = img.height; val n = w * h
        val y = DoubleArray(n); val cb = DoubleArray(n); val cr = DoubleArray(n)
        for (i in 0 until n) {
            val p = img.rgb[i]; val r = (p shr 16) and 255; val g = (p shr 8) and 255; val b = p and 255
            y[i] = 0.299 * r + 0.587 * g + 0.114 * b
            cb[i] = -0.168736 * r - 0.331264 * g + 0.5 * b + 128
            cr[i] = 0.5 * r - 0.418688 * g - 0.081312 * b + 128
        }
        val bx = w / 8; val by = h / 8
        val own = owners(bx * by, bits.size)
        val blk = DoubleArray(64); val co = DoubleArray(64); val back = DoubleArray(64)
        for (b in 0 until bx * by) {
            val x0 = (b % bx) * 8; val y0 = (b / bx) * 8
            for (i in 0 until 8) for (j in 0 until 8) blk[i * 8 + j] = y[(y0 + i) * w + x0 + j] - 128
            dct(blk, co)
            val off = bits[own[b]] * DELTA / 2
            for (c in COEFS) {
                val idx = c[0] * 8 + c[1]
                co[idx] = jsRound((co[idx] - off) / DELTA) * DELTA + off
            }
            idct(co, back)
            for (i in 0 until 8) for (j in 0 until 8) y[(y0 + i) * w + x0 + j] = back[i * 8 + j] + 128
        }
        fun clamp(v: Double): Int = if (v < 0) 0 else if (v > 255) 255 else jsRound(v).toInt()
        for (i in 0 until n) {
            val yy = y[i]; val cbb = cb[i] - 128; val crr = cr[i] - 128
            img.rgb[i] = (clamp(yy + 1.402 * crr) shl 16) or (clamp(yy - 0.344136 * cbb - 0.714136 * crr) shl 8) or
                clamp(yy + 1.772 * cbb)
        }
    }

    private fun extractBits(img: Raster, nBits: Int): IntArray {
        val w = img.width; val h = img.height
        val bx = w / 8; val by = h / 8
        val own = owners(bx * by, nBits)
        val blk = DoubleArray(64); val co = DoubleArray(64); val score = DoubleArray(nBits)
        for (b in 0 until bx * by) {
            val x0 = (b % bx) * 8; val y0 = (b / bx) * 8
            for (i in 0 until 8) for (j in 0 until 8) {
                val p = img.rgb[(y0 + i) * w + x0 + j]
                blk[i * 8 + j] = 0.299 * ((p shr 16) and 255) + 0.587 * ((p shr 8) and 255) + 0.114 * (p and 255) - 128
            }
            dct(blk, co)
            var llr = 0.0
            for (c in COEFS) {
                val x = co[c[0] * 8 + c[1]]
                val d0 = Math.abs(x - jsRound(x / DELTA) * DELTA)
                val d1 = Math.abs(x - (jsRound((x - DELTA / 2) / DELTA) * DELTA + DELTA / 2))
                llr += d1 - d0
            }
            score[own[b]] += llr
        }
        return IntArray(nBits) { if (score[it] < 0) 1 else 0 }
    }

    // ---------------------------------------------------------------- opérations

    class Hidden(val image: Raster, val inner: ByteArray)

    /**
     * @param render dessine la photo d'origine aux dimensions demandées (fond blanc, lissage de bonne qualité).
     */
    fun hide(srcWidth: Int, srcHeight: Int, render: (Int, Int) -> Raster, text: String, pin: String): Hidden {
        if (maxOf(srcWidth, srcHeight) < 200) throw PhotoTooSmallException()
        val (w, h) = canonicalDims(srcWidth, srcHeight)
        if ((w / 8) * (h / 8) < MIN_BLOCKS) throw PhotoTooNarrowException()
        val inner = encrypt(text, pin)
        val image = render(w, h)
        check(image.width == w && image.height == h)
        embedBits(image, toBits(buildFrame(inner)))
        return Hidden(image, inner)
    }

    /** Cherche une trame valide dans la photo, sans connaître le code. Null s'il n'y en a pas. */
    fun findInner(srcWidth: Int, srcHeight: Int, render: (Int, Int) -> Raster): ByteArray? {
        val (w0, h0) = canonicalDims(srcWidth, srcHeight)
        for (t in TRIES) {
            val w = w0 + t[0]; val h = h0 + t[1]
            if (w < 64 || h < 64 || (w / 8) * (h / 8) < MIN_BLOCKS / 2) continue
            val img = render(w, h)
            val inner = parseFrame(fromBits(extractBits(img, FRAME_BYTES * 8)))
            if (inner != null) return inner
        }
        return null
    }

    /** Lien lisible par KACHIMA Web : le message déjà chiffré voyage dans la partie #m=… de l'adresse. */
    fun readerLink(baseUrl: String, inner: ByteArray): String =
        baseUrl.trimEnd('#') + "#m=" + java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(inner)
}
