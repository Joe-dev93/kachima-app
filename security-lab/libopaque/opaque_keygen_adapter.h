#ifndef KACHIMA_OPAQUE_KEYGEN_ADAPTER_H
#define KACHIMA_OPAQUE_KEYGEN_ADAPTER_H

#include <stdint.h>
#include <oprf/toprf.h>

/*
 * This context must be constructed inside the owning peer process.
 * It contains only that peer's local DKG share; never serialize or send it
 * to the coordinator or another peer.
 */
typedef struct {
    const TOPRF_Share *share;
    uint8_t expected_index;
} KachimaOpaqueKeygenContext;

/*
 * Adapter for libopaque's toprf_keygencb:
 * copies exactly the 32-byte scalar value, never the 33-byte
 * TOPRF_Share structure or its participant index.
 */
int kachima_opaque_keygen_from_dkg_share(
    void *context,
    uint8_t out[crypto_core_ristretto255_SCALARBYTES]
);

/* Reject a 3hashTDH zero-share belonging to another participant. */
int kachima_opaque_validate_zero_share(
    const uint8_t zero[TOPRF_Share_BYTES],
    uint8_t expected_index
);

#endif
