#!/usr/bin/env python3
"""Banc d'essai de dissimulation KACHIMA.

Évalue une méthode (adaptateur Python) sur les sept critères de
docs/specification-module-dissimulation-v1.md. Laboratoire uniquement : aucun lien avec
l'application ni l'API.

Un adaptateur est un module Python exposant :
    NAME: str
    embed(image_bytes: bytes, payload: bytes) -> bytes      # image porteuse (JPEG ou PNG)
    extract(image_bytes: bytes) -> bytes | None             # charge utile, ou None si absente/altérée

Résultat de chaque essai : "ok" (charge utile identique), "detected" (None ou exception),
"wrong" (charge utile différente de l'originale : fausse réussite, la pire issue).
"""
from __future__ import annotations

import argparse
import importlib.util
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

PAYLOAD_BYTES = 250
PSNR_MIN_DB = 38.0
WHATSAPP_LONG_SIDE = 1600
WHATSAPP_QUALITY = 62

# scénario -> (libellé, taux minimal de réussite, ou None si le critère est « aucune fausse réussite »)
SCENARIOS = {
    1: ("Fichier original non transformé", 1.00),
    2: ("Recompression JPEG, qualités 95 à 60", 0.99),
    3: ("Équivalent WhatsApp (qualité 62, grand côté 1600 px)", 0.95),
    4: ("Double recompression", 0.95),
    5: ("Conversion PNG / WebP vers JPEG", 0.95),
    6: ("Recadrage, rotation, capture d'écran (échec détecté)", None),
    7: ("Image modifiée au hasard (aucune fausse réussite)", None),
}


# --------------------------------------------------------------------------- outils image
def _decode(data: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(data))
    img.load()
    return img.convert("RGB")


def _jpeg(img: Image.Image, quality: int) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=quality)
    return buf.getvalue()


def _fit_long_side(img: Image.Image, long_side: int) -> Image.Image:
    w, h = img.size
    if max(w, h) <= long_side:
        return img
    s = long_side / max(w, h)
    return img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


def psnr(a: Image.Image, b: Image.Image) -> float:
    if a.size != b.size:
        a = a.resize(b.size, Image.LANCZOS)
    x = np.asarray(a.convert("RGB"), dtype=np.float64)
    y = np.asarray(b.convert("RGB"), dtype=np.float64)
    mse = float(np.mean((x - y) ** 2))
    return 99.0 if mse == 0 else 10 * np.log10(255.0 ** 2 / mse)


# --------------------------------------------------------------------------- transformations
def t_identity(data):
    return [("original", data)]


def t_jpeg_qualities(data):
    img = _decode(data)
    return [(f"q{q}", _jpeg(img, q)) for q in (95, 85, 75, 60)]


def t_whatsapp(data):
    img = _fit_long_side(_decode(data), WHATSAPP_LONG_SIDE)
    return [("whatsapp", _jpeg(img, WHATSAPP_QUALITY))]


def t_double(data):
    img = _decode(data)
    first = _decode(_jpeg(img, 80))
    return [("q80+q62", _jpeg(first, 62))]


def t_convert(data):
    img = _decode(data)
    out = []
    buf = io.BytesIO()
    img.save(buf, "PNG")
    out.append(("png->jpeg85", _jpeg(_decode(buf.getvalue()), 85)))
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=90)
    out.append(("webp90->jpeg85", _jpeg(_decode(buf.getvalue()), 85)))
    return out


def t_geometry(data):
    img = _decode(data)
    w, h = img.size
    shot = img.resize((round(w * 0.75), round(h * 0.75)), Image.LANCZOS).crop((20, 20, round(w * 0.75) - 20, round(h * 0.75) - 20))
    return [
        ("crop8px", _jpeg(img.crop((8, 8, w, h)), 90)),
        ("crop1px", _jpeg(img.crop((1, 0, w, h)), 90)),
        ("rotate90", _jpeg(img.rotate(90, expand=True), 90)),
        ("resize90%", _jpeg(img.resize((round(w * 0.9), round(h * 0.9)), Image.LANCZOS), 90)),
        ("screenshot", _jpeg(shot, 80)),
    ]


def t_tamper(data):
    img = _decode(data)
    rng = np.random.default_rng(7)
    arr = np.asarray(img, dtype=np.float64)
    noisy = np.clip(arr + rng.normal(0, 25, arr.shape), 0, 255).astype(np.uint8)
    cut = arr.copy().astype(np.uint8)
    h, w = cut.shape[:2]
    cut[: h // 3, : w // 2] = 128
    return [
        ("bruit25", _jpeg(Image.fromarray(noisy), 90)),
        ("decoupe", _jpeg(Image.fromarray(cut), 90)),
        ("flou", _jpeg(img.filter(ImageFilter.GaussianBlur(3)), 90)),
    ]


TRANSFORMS = {1: t_identity, 2: t_jpeg_qualities, 3: t_whatsapp, 4: t_double, 5: t_convert, 6: t_geometry, 7: t_tamper}


# --------------------------------------------------------------------------- jeu de photos
def synthetic_photos(count: int = 30):
    """Photos synthétiques variées. Ne remplacent pas des photos réelles (--photos)."""
    sizes = [(1600, 1200), (1200, 1600), (2400, 1800), (3000, 2000)]
    for i in range(count):
        rng = np.random.default_rng(1000 + i)
        w, h = sizes[i % len(sizes)]
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        base = np.zeros((h, w, 3), np.float32) + rng.uniform(40, 200, 3)
        for _ in range(int(rng.integers(3, 12))):
            fx, fy = rng.uniform(0.002, 0.03, 2)
            ph = rng.uniform(0, 6.28, 3)
            amp = rng.uniform(5, 60) * (0.15 if i % 6 == 0 else 1.0)  # un sixième de photos très uniformes
            base += amp * np.sin(fx * xx[..., None] * 6.28 + fy * yy[..., None] * 6.28 + ph)
        texture = rng.normal(0, [2, 6, 14, 22][i % 4], (h, w, 1))
        arr = np.clip(base + texture, 0, 255).astype(np.uint8)
        yield f"synthetique-{i:02d}", _jpeg(Image.fromarray(arr), 95)


def load_photos(directory: str | None, count: int):
    if directory is None:
        yield from synthetic_photos(count)
        return
    paths = sorted(p for p in Path(directory).iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"})
    if not paths:
        sys.exit(f"Aucune photo dans {directory}")
    for p in paths[:count] if count else paths:
        yield p.name, p.read_bytes()


# --------------------------------------------------------------------------- exécution
def load_adapter(path: str):
    spec = importlib.util.spec_from_file_location("kachima_adapter", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for attr in ("NAME", "embed", "extract"):
        if not hasattr(module, attr):
            sys.exit(f"Adaptateur invalide : '{attr}' manquant")
    return module


def classify(adapter, image: bytes, payload: bytes) -> str:
    try:
        got = adapter.extract(image)
    except Exception:
        return "detected"
    if got is None:
        return "detected"
    return "ok" if got == payload else "wrong"


def run(adapter, photos, scenarios=None):
    scenarios = scenarios or sorted(SCENARIOS)
    stats = {s: {"ok": 0, "detected": 0, "wrong": 0, "variants": {}} for s in scenarios}
    psnrs, skipped = [], []
    for index, (name, source) in enumerate(photos):
        payload = np.random.default_rng(index).bytes(PAYLOAD_BYTES)
        try:
            carrier = adapter.embed(source, payload)
        except Exception as error:  # photo refusée par la méthode : comptée, pas masquée
            skipped.append((name, f"{type(error).__name__}: {error}"))
            continue
        psnrs.append(psnr(_decode(source), _decode(carrier)))
        for s in scenarios:
            for variant, data in TRANSFORMS[s](carrier):
                result = classify(adapter, data, payload)
                stats[s][result] += 1
                v = stats[s]["variants"].setdefault(variant, {"ok": 0, "detected": 0, "wrong": 0})
                v[result] += 1
    return stats, psnrs, skipped


def verdict(stats, psnrs, skipped, photo_count):
    lines, failed = [], False
    for s, (label, minimum) in SCENARIOS.items():
        if s not in stats:
            continue
        st = stats[s]
        total = st["ok"] + st["detected"] + st["wrong"]
        rate = st["ok"] / total if total else 0.0
        if minimum is not None:
            passed = total > 0 and rate >= minimum and st["wrong"] == 0
            crit = f"réussite {rate:.0%} (min {minimum:.0%}), fausses réussites {st['wrong']}"
        else:
            passed = total > 0 and st["wrong"] == 0
            crit = f"fausses réussites {st['wrong']}, détectés {st['detected']}, extraits {st['ok']}"
        failed |= not passed
        lines.append(f"[{'OK ' if passed else 'ECHEC'}] {s}. {label} : {crit}")
        if minimum is not None and not passed:
            for v, c in st["variants"].items():
                t = sum(c.values())
                lines.append(f"        {v}: {c['ok']}/{t} extraits")
    mean_psnr = float(np.mean(psnrs)) if psnrs else 0.0
    psnr_ok = bool(psnrs) and mean_psnr >= PSNR_MIN_DB
    failed |= not psnr_ok
    lines.append(f"[{'OK ' if psnr_ok else 'ECHEC'}] Qualité visuelle : PSNR moyen {mean_psnr:.1f} dB (min {PSNR_MIN_DB:.0f} dB)")
    if skipped:
        failed = True
        lines.append(f"[ECHEC] {len(skipped)} photo(s) refusée(s) par la méthode sur {photo_count} :")
        lines.extend(f"        {n} - {why}" for n, why in skipped[:5])
    return lines, failed


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("adapter", help="chemin du module adaptateur")
    parser.add_argument("--photos", help="dossier de photos réelles (par défaut : photos synthétiques)")
    parser.add_argument("--count", type=int, default=30, help="nombre de photos (0 = toutes, avec --photos)")
    parser.add_argument("--scenarios", type=int, nargs="*", help="sous-ensemble de scénarios (1 à 7)")
    parser.add_argument("--json", help="écrit le détail dans ce fichier")
    args = parser.parse_args(argv)

    adapter = load_adapter(args.adapter)
    photos = list(load_photos(args.photos, args.count))
    kind = "photos réelles" if args.photos else "photos SYNTHÉTIQUES (non représentatives)"
    print(f"Méthode : {adapter.NAME} ; {len(photos)} {kind} ; charge utile {PAYLOAD_BYTES} octets")
    stats, psnrs, skipped = run(adapter, photos, args.scenarios)
    lines, failed = verdict(stats, psnrs, skipped, len(photos))
    print("\n".join(lines))
    if args.json:
        Path(args.json).write_text(json.dumps({"method": adapter.NAME, "stats": stats, "psnr": psnrs, "skipped": skipped}, indent=2), encoding="utf-8")
    print("\nRésultat global :", "ECHEC" if failed else "TOUS LES CRITÈRES SATISFAITS")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
