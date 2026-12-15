package com.kachima.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageDraftTest {
    @Test
    fun acceptsExactlyTheByteLimitInAscii() {
        val value = "a".repeat(MessageDraft.MAX_UTF8_BYTES)
        assertEquals(value, MessageDraft.limit(value))
        assertEquals(MessageDraft.MAX_UTF8_BYTES, MessageDraft.usedBytes(value))
    }

    @Test
    fun truncatesAsciiAboveTheLimit() {
        val limited = MessageDraft.limit("a".repeat(MessageDraft.MAX_UTF8_BYTES + 20))
        assertEquals(MessageDraft.MAX_UTF8_BYTES, MessageDraft.usedBytes(limited))
    }

    @Test
    fun accentedCharactersCountTwoBytes() {
        val limited = MessageDraft.limit("é".repeat(200))
        assertEquals(MessageDraft.MAX_UTF8_BYTES / 2, limited.length)
        assertEquals(MessageDraft.MAX_UTF8_BYTES, MessageDraft.usedBytes(limited))
    }

    @Test
    fun truncatesWithoutSplittingSupplementaryCharacters() {
        val limited = MessageDraft.limit("😀".repeat(100))
        assertEquals(MessageDraft.MAX_UTF8_BYTES / 4, limited.codePointCount(0, limited.length))
        assertEquals(limited.length, (MessageDraft.MAX_UTF8_BYTES / 4) * 2)
        assertTrue(limited.endsWith("😀"))
        assertTrue(MessageDraft.usedBytes(limited) <= MessageDraft.MAX_UTF8_BYTES)
    }

    @Test
    fun neverExceedsTheLimitWithMixedContent() {
        val limited = MessageDraft.limit("é😀a".repeat(80))
        assertTrue(MessageDraft.usedBytes(limited) <= MessageDraft.MAX_UTF8_BYTES)
        assertEquals(limited, MessageDraft.limit(limited))
    }

    @Test
    fun matchesJvmUtf8Encoding() {
        val value = "Bonjour é€😀"
        assertEquals(value.toByteArray(Charsets.UTF_8).size, MessageDraft.usedBytes(value))
    }
}
