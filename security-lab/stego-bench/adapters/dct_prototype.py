"""PROTOTYPE JETABLE : QIM sur DCT 8x8 (luminance). NON SÛR, ne pas utiliser en production.

Référence de comparaison pour le banc : image ramenée à 1024 px de grand côté, 256 octets de
trame (longueur + charge utile + CRC32), répétition et vote pondéré. Ne gère pas le recadrage.
La charge utile doit être déjà chiffrée : cette méthode ne protège rien.
"""
import hashlib
import io
import zlib

import numpy as np
from PIL import Image

NAME = "dct-prototype (jetable, non sûr)"
LONG_SIDE = 1024
DELTA = 64.0
COEFS = [(2, 1), (1, 2)]
FRAME_BYTES = 256
DATA_BYTES = FRAME_BYTES - 6
SEED = b"kachima-bench-dct-v0"


def _matrix():
    m = np.zeros((8, 8))
    for k in range(8):
        for i in range(8):
            m[k, i] = np.cos((2 * i + 1) * k * np.pi / 16)
    m[0] *= np.sqrt(1 / 8)
    m[1:] *= np.sqrt(2 / 8)
    return m


T = _matrix()


def _blocks(plane):
    h, w = plane.shape
    return plane.reshape(h // 8, 8, w // 8, 8).transpose(0, 2, 1, 3).reshape(-1, 8, 8)


def _unblocks(blocks, h, w):
    return blocks.reshape(h // 8, w // 8, 8, 8).transpose(0, 2, 1, 3).reshape(h, w)


def _owner(n_blocks, n_bits):
    seed = int.from_bytes(hashlib.sha256(SEED + b"perm").digest()[:8], "big")
    return np.random.default_rng(seed).permutation(n_blocks) % n_bits


def _canonical(img):
    w, h = img.size
    s = LONG_SIDE / max(w, h)
    return img.resize((max(8, round(w * s / 8) * 8), max(8, round(h * s / 8) * 8)), Image.LANCZOS)


def embed(image_bytes: bytes, payload: bytes) -> bytes:
    if len(payload) > DATA_BYTES:
        raise ValueError("charge utile trop grande")
    frame = len(payload).to_bytes(2, "big") + payload.ljust(DATA_BYTES, b"\0")
    frame += zlib.crc32(frame).to_bytes(4, "big")
    bits = np.unpackbits(np.frombuffer(frame, dtype=np.uint8)).astype(np.float64)
    ycc = np.asarray(_canonical(Image.open(io.BytesIO(image_bytes)).convert("RGB")).convert("YCbCr"), dtype=np.float64)
    h, w = ycc.shape[:2]
    blocks = T @ _blocks(ycc[:, :, 0] - 128.0) @ T.T
    b = bits[_owner(blocks.shape[0], bits.size)]
    for r, c in COEFS:
        off = b * DELTA / 2.0
        blocks[:, r, c] = np.round((blocks[:, r, c] - off) / DELTA) * DELTA + off
    ycc[:, :, 0] = _unblocks(T.T @ blocks @ T, h, w) + 128.0
    out = Image.fromarray(np.clip(np.round(ycc), 0, 255).astype(np.uint8), "YCbCr").convert("RGB")
    buf = io.BytesIO()
    out.save(buf, "JPEG", quality=95)
    return buf.getvalue()


def extract(image_bytes: bytes):
    img = _canonical(Image.open(io.BytesIO(image_bytes)).convert("RGB"))
    ycc = np.asarray(img.convert("YCbCr"), dtype=np.float64)
    h, w = ycc.shape[0] // 8 * 8, ycc.shape[1] // 8 * 8
    blocks = T @ _blocks(ycc[:h, :w, 0] - 128.0) @ T.T
    n_bits = FRAME_BYTES * 8
    llr = np.zeros(blocks.shape[0])
    for r, c in COEFS:
        x = blocks[:, r, c]
        d0 = np.abs(x - np.round(x / DELTA) * DELTA)
        d1 = np.abs(x - (np.round((x - DELTA / 2) / DELTA) * DELTA + DELTA / 2))
        llr += d1 - d0
    score = np.bincount(_owner(blocks.shape[0], n_bits), weights=llr, minlength=n_bits)
    frame = np.packbits((score < 0).astype(np.uint8)).tobytes()
    body, crc = frame[:-4], frame[-4:]
    if zlib.crc32(body).to_bytes(4, "big") != crc:
        return None
    length = int.from_bytes(body[:2], "big")
    return body[2 : 2 + length] if length <= DATA_BYTES else None
