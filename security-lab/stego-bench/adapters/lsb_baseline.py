"""Témoin négatif : insertion dans le bit de poids faible (LSB), sortie PNG.

Doit réussir le scénario 1 (fichier non transformé) et échouer toute recompression JPEG.
Sert à vérifier que le banc distingue une méthode fragile d'une méthode robuste.
"""
import io
import zlib

import numpy as np
from PIL import Image

NAME = "lsb-baseline (témoin fragile)"


def embed(image_bytes: bytes, payload: bytes) -> bytes:
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    frame = len(payload).to_bytes(2, "big") + payload
    frame += zlib.crc32(frame).to_bytes(4, "big")
    bits = np.unpackbits(np.frombuffer(frame, dtype=np.uint8))
    arr = np.asarray(img).copy().reshape(-1)
    arr[: bits.size] = (arr[: bits.size] & 0xFE) | bits
    out = io.BytesIO()
    Image.fromarray(arr.reshape(np.asarray(img).shape)).save(out, "PNG")
    return out.getvalue()


def extract(image_bytes: bytes):
    arr = np.asarray(Image.open(io.BytesIO(image_bytes)).convert("RGB")).reshape(-1)
    head = np.packbits(arr[:16] & 1).tobytes()
    length = int.from_bytes(head, "big")
    if length > 4096 or (length + 6) * 8 > arr.size:
        return None
    frame = np.packbits(arr[: (length + 6) * 8] & 1).tobytes()
    body, crc = frame[:-4], frame[-4:]
    return body[2:] if zlib.crc32(body).to_bytes(4, "big") == crc else None
