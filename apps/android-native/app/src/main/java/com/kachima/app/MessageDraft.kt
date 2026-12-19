package com.kachima.app

/**
 * Le message est chiffré puis caché dans la photo : 200 octets UTF-8 au maximum, comme dans
 * KACHIMA Web (la trame de dissimulation contient 250 octets, dont 45 d'enveloppe chiffrée).
 */
internal object MessageDraft {
    const val MAX_UTF8_BYTES = SecretCodec.MAX_MESSAGE_BYTES

    fun limit(value: String): String {
        var bytes = 0
        var index = 0
        while (index < value.length) {
            val codePoint = value.codePointAt(index)
            val size = utf8Size(codePoint)
            if (bytes + size > MAX_UTF8_BYTES) break
            bytes += size
            index += Character.charCount(codePoint)
        }
        return value.substring(0, index)
    }

    fun usedBytes(value: String): Int {
        var bytes = 0
        var index = 0
        while (index < value.length) {
            val codePoint = value.codePointAt(index)
            bytes += utf8Size(codePoint)
            index += Character.charCount(codePoint)
        }
        return bytes
    }

    private fun utf8Size(codePoint: Int): Int = when {
        codePoint < 0x80 -> 1
        codePoint < 0x800 -> 2
        codePoint < 0x10000 -> 3
        else -> 4
    }
}
