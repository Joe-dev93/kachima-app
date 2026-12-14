package com.kachima.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageDraftTest {
    @Test
    fun acceptsExactlyFiveHundredCodePoints() {
        val value = "a".repeat(500)
        assertEquals(value, MessageDraft.limit(value))
        assertEquals(500, MessageDraft.count(value))
    }

    @Test
    fun truncatesWithoutSplittingSupplementaryCharacters() {
        val value = "😀".repeat(501)
        val limited = MessageDraft.limit(value)

        assertEquals(500, MessageDraft.count(limited))
        assertEquals(1000, limited.length)
        assertTrue(limited.endsWith("😀"))
    }

    @Test
    fun preservesMixedUnicodeCodePoints() {
        val value = "é😀".repeat(251)
        val limited = MessageDraft.limit(value)

        assertEquals(500, MessageDraft.count(limited))
        assertEquals(("é😀").repeat(250), limited)
    }
}
