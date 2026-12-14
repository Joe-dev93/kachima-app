#include "opaque_keygen_adapter.h"

#include <stddef.h>
#include <string.h>

int kachima_opaque_keygen_from_dkg_share(
    void *opaque_context,
    uint8_t out[crypto_core_ristretto255_SCALARBYTES]
) {
    if (opaque_context == NULL || out == NULL) {
        return -1;
    }

    const KachimaOpaqueKeygenContext *context =
        (const KachimaOpaqueKeygenContext *)opaque_context;

    if (context->share == NULL || context->expected_index == 0 ||
        context->share->index != context->expected_index) {
        return -1;
    }

    /* TOPRF_Share is packed: offset 1 is the scalar, not the index. */
    memcpy(out,
           ((const uint8_t *)context->share) + 1,
           crypto_core_ristretto255_SCALARBYTES);
    return 0;
}

int kachima_opaque_validate_zero_share(
    const uint8_t zero[TOPRF_Share_BYTES],
    uint8_t expected_index
) {
    if (zero == NULL || expected_index == 0 || zero[0] != expected_index) {
        return -1;
    }
    return 0;
}
