#!/usr/bin/env python3
"""Process-isolated functional test for additive 3hashTDH zero sharing.

This proves the algebraic composition of independent zero polynomials and
threshold evaluation. It does NOT prove authenticated/encrypted transport,
independent hosts, malicious-security robustness, or production deployment.
"""

import multiprocessing
import queue
import secrets
from itertools import combinations

import pyoprf
import pysodium


N = 3
THRESHOLD = 2
SHARE_TIMEOUT_SECONDS = 20
PROCESS_TIMEOUT_SECONDS = 30


def zero_share_contributor(peer_index, key_share, inboxes, alpha, ssid_s, result_queue):
    """Contribute one independently sampled zero polynomial from one process."""
    try:
        # Each peer samples its own random polynomial with constant term zero.
        # It sends only the evaluation intended for each recipient.
        contributions = pyoprf.create_shares(bytes(32), N, THRESHOLD)
        for recipient_index, inbox in enumerate(inboxes):
            inbox.put(bytes(contributions[recipient_index]))

        received = []
        for _ in range(N):
            received.append(inboxes[peer_index].get(timeout=SHARE_TIMEOUT_SECONDS))

        expected_index = peer_index + 1
        if any(len(part) != pyoprf.TOPRF_Share_BYTES for part in received):
            raise ValueError("invalid TOPRF share length")
        if any(part[0] != expected_index for part in received):
            raise ValueError("received a share for the wrong participant index")

        # Add the three independently generated evaluations locally.
        combined_scalar = bytes(32)
        for part in received:
            combined_scalar = pysodium.crypto_core_ristretto255_scalar_add(
                combined_scalar, part[1:]
            )
        combined_zero_share = bytes([expected_index]) + combined_scalar

        # Return only group evaluations, never the scalar zero share.
        zero_partial = pyoprf.evaluate(combined_zero_share[1:], alpha)
        hashtdh_partial = pyoprf._3hashtdh(
            key_share, combined_zero_share, alpha, ssid_s
        )
        result_queue.put(
            (
                "ok",
                (
                    bytes([expected_index]) + zero_partial,
                    hashtdh_partial,
                ),
            )
        )
    except BaseException as error:
        result_queue.put(("error", f"{type(error).__name__}: {error}"))
        raise


def main():
    context = multiprocessing.get_context("spawn")
    inboxes = [context.Queue() for _ in range(N)]
    results = context.Queue()

    # Use a valid blinded Ristretto point as a common evaluation input.
    _, alpha = pyoprf.blind(b"KACHIMA 3hashTDH zero-share distribution test")
    ssid_s = secrets.token_bytes(32)
    # Test fixture only: production key shares must come from the peer DKG.
    oprf_key = pyoprf.keygen()
    oprf_key_shares = pyoprf.create_shares(oprf_key, N, THRESHOLD)
    processes = [
        context.Process(
            target=zero_share_contributor,
            args=(index, oprf_key_shares[index], inboxes, alpha, ssid_s, results),
            name=f"kachima-zero-share-peer-{index + 1}",
        )
        for index in range(N)
    ]

    try:
        for process in processes:
            process.start()

        partials = []
        for _ in range(N):
            try:
                status, payload = results.get(timeout=PROCESS_TIMEOUT_SECONDS)
            except queue.Empty as error:
                raise TimeoutError("zero-share peer process did not respond") from error
            if status != "ok":
                raise RuntimeError(f"zero-share peer failed: {payload}")
            partials.append(payload)

        for process in processes:
            process.join(timeout=PROCESS_TIMEOUT_SECONDS)
            if process.is_alive():
                raise TimeoutError(f"{process.name} did not terminate")
            if process.exitcode != 0:
                raise RuntimeError(f"{process.name} exited with {process.exitcode}")

        partials.sort(key=lambda item: item[0][0])
        if [item[0][0] for item in partials] != [1, 2, 3]:
            raise AssertionError("partial evaluations have unexpected participant IDs")

        zero_partials = [item[0] for item in partials]
        hashtdh_partials = [item[1] for item in partials]
        expected_oprf = pyoprf.evaluate(oprf_key, alpha)

        # Any two zero-share evaluations must interpolate to the identity.
        # The 3hashTDH partials must interpolate to the ordinary OPRF result.
        for indexes in combinations(range(N), THRESHOLD):
            zero_pair = [zero_partials[index] for index in indexes]
            zero_result = pyoprf.thresholdmult(zero_pair)
            if zero_result != bytes(pysodium.crypto_core_ristretto255_BYTES):
                raise AssertionError(
                    f"zero-sharing interpolation failed for pair "
                    f"{tuple(part[0] for part in zero_pair)}"
                )

            hashtdh_pair = [hashtdh_partials[index] for index in indexes]
            hashtdh_result = pyoprf.thresholdmult(hashtdh_pair)
            if hashtdh_result != expected_oprf:
                raise AssertionError(
                    f"3hashTDH did not match OPRF for pair "
                    f"{tuple(part[0] for part in zero_pair)}"
                )

        print(
            "PASS: three independent zero-polynomial processes; "
            "all three 2-of-3 zero subsets interpolate to identity; "
            "all three 3hashTDH subsets match ordinary OPRF; "
            "no scalar zero-share is returned to the parent process"
        )
    finally:
        for process in processes:
            if process.is_alive():
                process.terminate()
        for process in processes:
            process.join(timeout=5)
        for inbox in inboxes:
            inbox.close()
            inbox.join_thread()
        results.close()
        results.join_thread()


if __name__ == "__main__":
    main()
