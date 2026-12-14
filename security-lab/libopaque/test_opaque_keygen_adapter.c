#include "opaque_keygen_adapter.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static void test_copies_only_scalar_value(void) {
    TOPRF_Share share = {0};
    share.index = 2;
    memset(share.value, 0xA5, sizeof share.value);

    KachimaOpaqueKeygenContext context = {
        .share = &share,
        .expected_index = 2,
    };
    uint8_t out[crypto_core_ristretto255_SCALARBYTES] = {0};

    assert(kachima_opaque_keygen_from_dkg_share(&context, out) == 0);
    for (size_t i = 0; i < sizeof out; ++i) {
        assert(out[i] == 0xA5);
    }
    /* The participant index is metadata, not byte zero of the scalar. */
    assert(out[0] != share.index);
}

static void test_rejects_mismatched_or_missing_share(void) {
    TOPRF_Share share = {0};
    share.index = 1;
    KachimaOpaqueKeygenContext context = {
        .share = &share,
        .expected_index = 2,
    };
    uint8_t out[crypto_core_ristretto255_SCALARBYTES];
    memset(out, 0xCC, sizeof out);

    assert(kachima_opaque_keygen_from_dkg_share(&context, out) != 0);
    for (size_t i = 0; i < sizeof out; ++i) {
        assert(out[i] == 0xCC);
    }

    context.share = NULL;
    assert(kachima_opaque_keygen_from_dkg_share(&context, out) != 0);
    assert(kachima_opaque_keygen_from_dkg_share(NULL, out) != 0);
    assert(kachima_opaque_keygen_from_dkg_share(&context, NULL) != 0);
}

static void test_zero_share_index_binding(void) {
    uint8_t zero[TOPRF_Share_BYTES] = {0};
    zero[0] = 3;

    assert(kachima_opaque_validate_zero_share(zero, 3) == 0);
    assert(kachima_opaque_validate_zero_share(zero, 2) != 0);
    assert(kachima_opaque_validate_zero_share(zero, 0) != 0);
    assert(kachima_opaque_validate_zero_share(NULL, 3) != 0);
}

int main(void) {
    test_copies_only_scalar_value();
    test_rejects_mismatched_or_missing_share();
    test_zero_share_index_binding();
    puts("PASS: OPAQUE keygen adapter copies only the local DKG scalar and binds the zero-share index");
    return 0;
}
