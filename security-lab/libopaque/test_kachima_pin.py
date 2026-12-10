#!/usr/bin/env python3
"""KACHIMA-specific smoke test against the pinned OPAQUE-Store threshold reference."""

import multiprocessing
import os
import re
import secrets
import shutil
import subprocess
import time
from itertools import combinations
from pathlib import Path

from opaquestore import client
from opaquestore.cfg import getcfg
from pyoprf.multiplexer import Multiplexer

ROOT = Path(os.environ["OPAQUE_STORE_ROOT"]).resolve()
TEST_ROOT = ROOT / "test"
SERVER_BINARY = ROOT / "server" / "zig-out" / "bin" / "opaqueztore"
KEY_ID = b"kachima-threshold-pin-smoke"
WRAPPED_CONTENT_KEY = b"kachima-wrapped-content-key-test"


def credential_appears_as_log_value(line, credential):
    """Match a credential as a separate alphanumeric log token."""
    return credential in re.findall(r"[A-Za-z0-9]+", line)


def load_client_config():
    client.config = client.processcfg(getcfg("opaque-store", str(TEST_ROOT)))
    client.config["verbose"] = False
    for server in client.config["servers"].values():
        server["ssl_cert"] = str(TEST_ROOT / server["ssl_cert"])
        server["ltsigkey"] = str(TEST_ROOT / server["ltsigkey"])
    if client.config["threshold"] != 2:
        raise AssertionError(f"expected threshold 2, got {client.config['threshold']}")


def server_identity(peer):
    """Return a stable server identity, independent of subset ordering."""
    identity = peer.name.encode("utf-8")
    if peer.name not in client.config["servers"]:
        raise AssertionError(f"unknown OPAQUE server identity: {peer.name}")
    return identity


def server_participant_index(peer):
    """Return the original 1-based DKG participant index for this server."""
    names = list(client.config["servers"])
    try:
        return names.index(peer.name) + 1
    except ValueError as error:
        raise AssertionError(f"unknown OPAQUE server identity: {peer.name}") from error


def stable_record_id(peer, key_id):
    # The upstream sample uses the peer's current list position. That changes
    # when only a subset is selected. KACHIMA binds records to stable peer IDs.
    return client.pysodium.crypto_generichash(server_identity(peer) + key_id)


def receive_coordinator_message(connection, timeout=60):
    if not connection.poll(timeout):
        raise TimeoutError("OPAQUE coordinator process did not respond")
    return connection.recv()


def run_dkg_coordinator(connection, key_id, registration_request):
    """Run TP-DKG in a spawned process without receiving the user's PIN.

    The coordinator receives only the blinded OPAQUE registration request,
    stable public record identifiers and later the public records/ciphertexts.
    The client retains the PIN, registration secret and export keys.
    """
    try:
        load_client_config()
        with connected(dict(client.config["servers"])) as mux:
            for index, peer in enumerate(mux):
                mux.send(
                    index,
                    client.CREATE_DKG
                    + stable_record_id(peer, key_id)
                    + registration_request,
                )

            # The reference TP-DKG helper also creates and distributes the
            # 3hashTDH zero shares. Their dealer/distribution model remains
            # a separate unresolved security decision; this test does not
            # approve that arrangement for production.
            client.dkg(mux, client.config["threshold"])

            responses = mux.gather(client.opaque.OPAQUE_REGISTER_PUBLIC_LEN)
            if len(responses) != len(mux) or any(
                response is None for response in responses
            ):
                raise AssertionError(
                    "all three OPAQUE registration responses are required"
                )

            connection.send(
                ("registration-responses", [bytes(response) for response in responses])
            )
            message = connection.recv()
            if not isinstance(message, tuple) or len(message) != 2:
                raise ValueError("invalid client message to OPAQUE coordinator")
            records, encrypted_blobs = message
            if len(records) != len(mux) or len(encrypted_blobs) != len(mux):
                raise ValueError("incomplete per-server OPAQUE registration material")

            for index, record in enumerate(records):
                mux.send(index, record)
                client.send_pkt(mux, encrypted_blobs[index], index)

            for index in range(len(mux)):
                response = client.read_pkt(mux, index, 2)
                if response != b"ok":
                    raise AssertionError(
                        f"OPAQUE server {index + 1} did not acknowledge registration"
                    )

            connection.send(("complete", None))
    except BaseException as error:
        try:
            connection.send(("error", f"{type(error).__name__}: {error}"))
        except (BrokenPipeError, EOFError, OSError):
            pass
        raise
    finally:
        connection.close()


def create_with_stable_server_identity(pin, key_id, protected_blob):
    """Keep PIN/export keys in the client; run only TP-DKG in a spawned process."""
    threshold = client.config["threshold"]
    server_names = list(client.config["servers"])
    if len(server_names) != 3 or threshold != 2:
        raise AssertionError("KACHIMA lab expects exactly three servers and threshold two")

    registration_secret, registration_request = client.opaque.CreateRegistrationRequest(pin)
    context = multiprocessing.get_context("spawn")
    client_connection, coordinator_connection = context.Pipe()
    coordinator = context.Process(
        target=run_dkg_coordinator,
        args=(coordinator_connection, key_id, bytes(registration_request)),
        name="kachima-tp-dkg-coordinator",
    )
    coordinator.start()
    coordinator_connection.close()

    try:
        status, payload = receive_coordinator_message(client_connection)
        if status != "registration-responses":
            raise RuntimeError(f"OPAQUE coordinator failed: {payload}")

        registration_responses = payload
        combined = b"".join(registration_responses)
        client.opaque.CombineRegistrationResponses(
            threshold, len(registration_responses), combined
        )
        per_server_responses = client.split_by_n(
            combined, client.opaque.OPAQUE_REGISTER_PUBLIC_LEN
        )

        records = []
        encrypted_blobs = []
        for index, server_name in enumerate(server_names):
            record, export_key = client.opaque.FinalizeRequest(
                registration_secret,
                bytes(per_server_responses[index]),
                client.opaque.Ids(None, None),
                unlink_masking_key=server_name.encode("utf-8"),
            )
            records.append(bytes(record))
            encrypted_blobs.append(
                client.encrypt_blob(
                    export_key[
                        : client.pysodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES
                    ],
                    protected_blob,
                )
            )

        client_connection.send((records, encrypted_blobs))
        status, payload = receive_coordinator_message(client_connection)
        if status != "complete":
            raise RuntimeError(f"OPAQUE coordinator failed: {payload}")

        coordinator.join(timeout=10)
        if coordinator.is_alive():
            raise TimeoutError("OPAQUE coordinator did not exit after registration")
        if coordinator.exitcode != 0:
            raise RuntimeError(
                f"OPAQUE coordinator exited with code {coordinator.exitcode}"
            )
        return True
    finally:
        client.clearmem(registration_secret)
        client_connection.close()
        if coordinator.is_alive():
            coordinator.terminate()
            coordinator.join(timeout=5)


def opaque_session_with_stable_server_identity(mux, pin, key_id, operation, force=False):
    """OPAQUE login using stable DKG participant indices for any server subset."""
    threshold = client.config["threshold"]
    ke1_oprf, sec_oprf = client.opaque.CreateCredentialRequest_oprf(pin)
    client_secrets = []

    for index, peer in enumerate(mux):
        ke1, client_secret = client.opaque.CreateCredentialRequest_ake(
            pin, sec_oprf, ke1_oprf
        )
        mux.send(index, operation + stable_record_id(peer, key_id) + ke1)
        client_secrets.append(client_secret)

    client.clearmem(sec_oprf)

    ke2_responses = mux.gather(client.opaque.OPAQUE_SERVER_SESSION_LEN)
    # Consume the per-server attempt counters even though the smoke test does
    # not display them.
    mux.gather(4)

    missing = [
        index for index, response in enumerate(ke2_responses) if response is None
    ]
    if operation in {client.DELETE, client.UPDATE} and missing:
        raise ValueError("all servers must participate in this operation")
    if (
        operation == client.GET or force
    ) and len(mux) - len(missing) < threshold:
        raise ValueError(f"fewer than {threshold} OPAQUE servers are available")

    indexes = bytes(
        server_participant_index(peer)
        for index, peer in enumerate(mux)
        if ke2_responses[index] is not None
    )
    combined_responses = b"".join(
        response for response in ke2_responses if response is not None
    )
    beta = client.opaque.CombineCredentialResponses(
        threshold, len(indexes), indexes, combined_responses
    )

    auth_messages = []
    export_keys = []
    for index, peer in enumerate(mux):
        ke2 = ke2_responses[index]
        if ke2 is None:
            client.clearmem(client_secrets[index])
            continue

        try:
            shared_key, auth_message, export_key = client.opaque.RecoverCredentials(
                ke2,
                client_secrets[index],
                b"opaque-store",
                client.opaque.Ids(None, None),
                beta,
                unlink_masking_key=server_identity(peer),
            )
        except Exception as error:
            client.clearmem(client_secrets[index])
            raise ValueError("OPAQUE authentication failed") from error

        client.clearmem(client_secrets[index])
        client.clearmem(shared_key)
        auth_messages.append((index, auth_message))
        export_keys.append(export_key)

    for index, auth_message in auth_messages:
        mux.send(index, auth_message)
        client.clearmem(auth_message)

    if operation in {client.GET, client.UPDATE}:
        return export_keys
    return []


def start_servers():
    processes = []
    logs = []
    for index in range(3):
        server_dir = TEST_ROOT / "servers" / str(index)
        shutil.rmtree(server_dir / "data", ignore_errors=True)
        log = open(server_dir / "kachima-smoke.log", "w+", encoding="utf-8")
        logs.append(log)
        process = subprocess.Popen(
            [str(SERVER_BINARY)],
            cwd=server_dir,
            stdout=log,
            stderr=subprocess.STDOUT,
        )
        processes.append(process)

    time.sleep(1.5)
    failed = [(i, p.returncode) for i, p in enumerate(processes) if p.poll() is not None]
    if failed:
        for log in logs:
            log.flush()
            log.seek(0)
            print(log.read())
        raise RuntimeError(f"OPAQUE-Store test servers failed to start: {failed}")
    return processes, logs


def connected(peers):
    mux = Multiplexer(peers)
    mux.connect()
    disconnected = [peer.name for peer in mux if not peer.connected()]
    if disconnected:
        mux.close()
        raise RuntimeError(f"could not connect to test peers: {disconnected}")
    return mux


def main():
    if not SERVER_BINARY.is_file():
        raise FileNotFoundError(f"missing OPAQUE-Store test server: {SERVER_BINARY}")

    PIN = f"{secrets.randbelow(10000):04d}"
    WRONG_PIN = f"{(int(PIN) + 1) % 10000:04d}"

    # Guard the scanner itself against false positives inside opaque hex IDs.
    for credential in (PIN, WRONG_PIN):
        if not credential_appears_as_log_value(f"password={credential}", credential):
            raise AssertionError("PIN log scanner missed a standalone credential")
        if credential_appears_as_log_value(f"op get {secrets.token_hex(32)}", credential):
            raise AssertionError("PIN log scanner matched an opaque hexadecimal identifier")

    load_client_config()
    original_opaque_session = client.opaque_session
    client.opaque_session = opaque_session_with_stable_server_identity
    processes, logs = start_servers()
    servers = client.config["servers"]
    server_names = list(servers)
    pairs = list(combinations(server_names, 2))

    try:
        if len(PIN) != 4 or not PIN.isascii() or not PIN.isdigit():
            raise AssertionError("generated test PIN is not exactly four ASCII digits")

        # The spawned coordinator runs TP-DKG; this client process keeps the
        # PIN, OPAQUE registration secret and export keys locally.
        create_with_stable_server_identity(PIN, KEY_ID, WRAPPED_CONTENT_KEY)

        # Every possible 2-of-3 subset must authenticate and recover the same data.
        for pair in pairs:
            subset = {name: servers[name] for name in pair}
            with connected(subset) as mux:
                recovered = client.get(mux, PIN, KEY_ID)
            if recovered.encode("utf-8") != WRAPPED_CONTENT_KEY:
                raise AssertionError(f"correct PIN failed for server subset {pair}")

        # Each individual server is below threshold, regardless of its index.
        for name in server_names:
            with connected({name: servers[name]}) as mux:
                try:
                    client.get(mux, PIN, KEY_ID)
                except ValueError:
                    pass
                else:
                    raise AssertionError(
                        f"one server ({name}) unexpectedly satisfied 2-of-3"
                    )

        # A wrong PIN is rejected, and a later valid request still succeeds.
        wrong_pin_pair = {name: servers[name] for name in pairs[1]}
        with connected(wrong_pin_pair) as mux:
            try:
                client.get(mux, WRONG_PIN, KEY_ID)
            except ValueError:
                pass
            else:
                raise AssertionError("wrong PIN unexpectedly recovered protected data")

        retry_pair = {name: servers[name] for name in pairs[2]}
        with connected(retry_pair) as mux:
            recovered = client.get(mux, PIN, KEY_ID)
        if recovered.encode("utf-8") != WRAPPED_CONTENT_KEY:
            raise AssertionError("valid PIN failed after one rejected attempt")

        print(
            "PASS: OPAQUE 2-of-3 across all three server pairs; "
            "1-of-3 refusal on every server; wrong-PIN refusal; retry succeeds"
        )
    finally:
        client.opaque_session = original_opaque_session
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        for log in logs:
            log.flush()
            log.seek(0)
            output = log.read()
            matches = [
                (line_number, line)
                for line_number, line in enumerate(output.splitlines(), start=1)
                if credential_appears_as_log_value(line, PIN)
                or credential_appears_as_log_value(line, WRONG_PIN)
            ]
            if matches:
                redacted = []
                for line_number, line in matches[:10]:
                    safe_line = line.replace(PIN, "[PIN REDACTED]").replace(
                        WRONG_PIN, "[WRONG PIN REDACTED]"
                    )
                    redacted.append(f"{line_number}: {safe_line[:500]}")
                raise AssertionError(
                    "test PIN matched an OPAQUE-Store server log; "
                    "matching lines (credentials redacted): "
                    + " | ".join(redacted)
                )
            log.close()
        for index in range(3):
            shutil.rmtree(TEST_ROOT / "servers" / str(index) / "data", ignore_errors=True)


if __name__ == "__main__":
    main()
