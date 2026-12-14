package com.kachima.app

internal object MessageDraft {
    const val MAX_CODE_POINTS = 500

    fun limit(value: String): String {
        val count = value.codePointCount(0, value.length)
        if (count <= MAX_CODE_POINTS) return value
        return value.substring(0, value.offsetByCodePoints(0, MAX_CODE_POINTS))
    }

    fun count(value: String): Int = value.codePointCount(0, value.length)
}
