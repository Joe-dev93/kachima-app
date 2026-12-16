# Banc d'essai de dissimulation (laboratoire)

Évalue une méthode de dissimulation (stéganographie) sur les sept critères de `docs/specification-module-dissimulation-v1.md` : original, recompression JPEG, équivalent WhatsApp, double recompression, conversion PNG/WebP, géométrie (échec détecté) et altérations aléatoires (aucune fausse réussite), plus la qualité visuelle (PSNR).

**Laboratoire uniquement.** Aucun lien avec l'application, l'API ni le lecteur ; ne choisit aucune méthode. Les photos par défaut sont synthétiques et ne représentent pas des photos réelles : les décisions doivent s'appuyer sur `--photos <dossier>`.

## Utilisation

```
pip install -r requirements.txt
python3 bench.py adapters/lsb_baseline.py --count 6
python3 bench.py adapters/dct_prototype.py --photos <dossier de photos> --count 0 --json resultats.json
python3 -m unittest -v test_bench
```

Le code de sortie est 1 si un critère n'est pas satisfait.

## Écrire un adaptateur

Un module Python avec `NAME`, `embed(image_bytes, payload) -> bytes` et `extract(image_bytes) -> bytes | None`. Pour une méthode externe (par exemple un binaire en ligne de commande), l'adaptateur peut appeler le programme par `subprocess`. Une exception ou `None` à l'extraction compte comme « détecté » ; une charge utile différente de l'originale compte comme « fausse réussite » et fait échouer le critère.

## Adaptateurs fournis

- `adapters/lsb_baseline.py` : témoin négatif. Doit échouer toute recompression ; vérifie que le banc distingue une méthode fragile.
- `adapters/dct_prototype.py` : prototype jetable, **non sûr**, sans gestion du recadrage. Sert de référence de comparaison.

## Premiers résultats (photos synthétiques, 12 photos)

Le prototype DCT satisfait les critères 1 à 7 mais n'atteint pas la qualité visuelle (PSNR moyen 33,3 dB pour un minimum de 38 dB). Le témoin LSB échoue toute recompression comme prévu. Ces résultats valident l'outil, pas une méthode : à refaire sur photos réelles.
