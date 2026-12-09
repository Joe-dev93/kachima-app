#!/usr/bin/env python3
"""KACHIMA-specific smoke test against the pinned OPAQUE-Store threshold reference."""

import os
import re
import secrets
import shutil
import subprocess
import time
from pathlib import Path

from opaquestore import client
from opaquestore.cfg import getcfg
from pyoprf.multiplexer import Multiplexer

ROOT = Path(os.environ["OPAQUE_STORE_ROOT"]).resolve()
TEST_ROOT = ROOT / "test"
SERVER_BINARY = ROOT / "server" / "zig-out" / "bin" / "opaqueztore"
PIN = f"{secrets.randbelow(10000):04d}"
WRONG_PIN = f"{(int(PIN) + 1) % 10000:04d}"
KEY_ID = b"kachima-threshold-pin-smoke"
WRAPPED_CONTENT_KEY = b"kachima-wrapped-content-key-test"


def credential_appears_as_log_value(line, credential):
    """Match a credential as a separate log value, not inside opaque IDs."""
    pattern = rf"(?<![A-Za-z0-9]){re.escape(credential)}(?![A-Za-z0-9])"
    return re.search(pattern, line) is not None


def load_client_config():
    client.config = client.processcfg(getcfg("opaque-store", str(TEST_ROOT)))
    client.config["verbose"] = False
    for server in client.config["servers"].values():
        server["ssl_cert"] = str(TEST_ROOT / server["ssl_cert"])
        server["ltsigkey"] = str(TEST_ROOT / server["ltsigkey"])
    if client.config["threshold"] != 2:
        raise AssertionError(f"expected threshold 2, got {client.config['threshold']}")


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

    # Guard the scanner itself against false positives inside opaque hex IDs.
    for credential in (PIN, WRONG_PIN):
        if not credential_appears_as_log_value(f"password={credential}", credential):
            raise AssertionError("PIN log scanner missed a standalone credential")
        if credential_appears_as_log_value(f"op get {secrets.token_hex(32)}", credential):
            raise AssertionError("PIN log scanner matched an opaque hexadecimal identifier")

    load_client_config()
    processes, logs = start_servers()
    servers = client.config["servers"]
    all_three = dict(servers)
    two_of_three = dict(list(servers.items())[:2])
    one_of_three = dict(list(servers.items())[:1])

    try:
        # Registration uses a randomly generated four-digit test PIN.
        if len(PIN) != 4 or not PIN.isascii() or not PIN.isdigit():
            raise AssertionError("generated test PIN is not exactly four ASCII digits")

        with connected(all_three) as mux:
            if not client.create(mux, PIN, KEY_ID, WRAPPED_CONTENT_KEY):
                raise AssertionError("threshold registration failed")

        # Two of three servers must be sufficient to recover the wrapped test blob.
        with connected(two_of_three) as mux:
            recovered = client.get(mux, PIN, KEY_ID)
        if recovered.encode("utf-8") != WRAPPED_CONTENT_KEY:
            raise AssertionError("correct PIN did not recover the wrapped test blob")

        # A wrong PIN must not recover the export key or the protected blob.
        with connected(two_of_three) as mux:
            try:
                client.get(mux, WRONG_PIN, KEY_ID)
            except ValueError:
                pass
            else:
                raise AssertionError("wrong PIN unexpectedly recovered the protected blob")

        # One participant is below the 2-of-3 threshold and must be insufficient.
        with connected(one_of_three) as mux:
            try:
                client.get(mux, PIN, KEY_ID)
            except ValueError:
                pass
            else:
                raise AssertionError("one server unexpectedly satisfied a 2-of-3 threshold")

        # A single failed attempt must not prevent a subsequent valid read.
        with connected(two_of_three) as mux:
            recovered = client.get(mux, PIN, KEY_ID)
        if recovered.encode("utf-8") != WRAPPED_CONTENT_KEY:
            raise AssertionError("valid PIN failed after one rejected attempt")

        print("PASS: four-digit PIN, OPAQUE export_key, 2-of-3 success, 1-of-3 refusal, wrong-PIN refusal")
    finally:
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
                # Never expose either test credential in CI output.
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
