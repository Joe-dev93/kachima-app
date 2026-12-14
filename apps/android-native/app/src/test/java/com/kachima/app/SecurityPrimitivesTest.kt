package com.kachima.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SecurityPrimitivesTest {
    @Test
    fun acceptsOnlySupportedImageSignatures() {
        val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte()) + ByteArray(9)
        val png = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) + ByteArray(4)
        val webp = "RIFF".encodeToByteArray() + ByteArray(4) + "WEBP".encodeToByteArray()
        assertTrue(ImageValidation.hasSupportedSignature(jpeg))
        assertTrue(ImageValidation.hasSupportedSignature(png))
        assertTrue(ImageValidation.hasSupportedSignature(webp))
        assertFalse(ImageValidation.hasSupportedSignature("GIF89a------".encodeToByteArray()))
        assertFalse(ImageValidation.hasSupportedSignature(ByteArray(11)))
    }

    @Test
    fun enforcesSideAndPixelBoundaries() {
        assertTrue(ImageValidation.dimensionsAreAllowed(6000, 4000))
        assertTrue(ImageValidation.dimensionsAreAllowed(12000, 2000))
        assertFalse(ImageValidation.dimensionsAreAllowed(12001, 1000))
        assertFalse(ImageValidation.dimensionsAreAllowed(6000, 4001))
        assertFalse(ImageValidation.dimensionsAreAllowed(0, 100))
    }

    @Test
    fun buildsOnlyHttpsReaderLinksWithOpaqueReferences() {
        assertEquals(
            "https://reader.example/read/abcdefghijklmnop",
            ReaderLinks.build("https://reader.example/", "abcdefghijklmnop")
        )
        assertFalse(ReaderLinks.build("http://reader.example", "abcdefghijklmnop") != null)
        assertFalse(ReaderLinks.build("https://reader.example", "short") != null)
        assertFalse(ReaderLinks.build("https://reader.example?token=x", "abcdefghijklmnop") != null)
    }
}
