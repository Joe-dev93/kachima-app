package com.kachima.app

/**
 * Le message est dissimulé dans la photo. Sa taille est donc bornée par la capacité robuste de
 * la dissimulation (mesurée par simulation : environ 256 octets pour une photo recompressée),
 * moins l'enveloppe cryptographique (version, référence, nonce, tag, clé de contenu enveloppée,
 * soit environ 105 octets). 140 octets UTF-8 conservent une marge. Valeur provisoire, à
 * confirmer par le test sur messageries réelles.
 */
internal object MessageDraft {
    const val MAX_UTF8_BYTES = 140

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
