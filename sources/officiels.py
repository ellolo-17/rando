"""Fiches officielles des itinéraires (DATAtourisme, Licence Ouverte), découpées en carreaux de 0,5 degré.

usage : python3 -I officiels.py datatourisme-tour.csv dossier
"""

import collections
import csv
import html
import json
import math
import os
import re
import sys

csv.field_size_limit(10**9)
RESEAUX = r"facebook|instagram|youtube|twitter|tripadvisor"


def fiches(source):
    """Une ligne par itinéraire : nom, latitude, longitude, pratiques (1 à pied, 2 vélo, 4 VTT), lien, description."""
    vus = set()
    for r in csv.DictReader(open(source, encoding="utf8")):
        try:
            la, lo = float(r["Latitude"]), float(r["Longitude"])
        except ValueError:
            continue
        genres = r["Categories_de_POI"]
        t = (1 if "WalkingTour" in genres else 0) | (2 if "CyclingTour" in genres else 0)
        if not t:
            continue
        liens = [
            u
            for u in re.findall(r'https?://[^|#<>\s"]+', r["Contacts_du_POI"])
            if len(re.sub(r"https?://[^/]+/?", "", u)) > 8 and not re.search(RESEAUX, u)
        ]
        if not liens:
            continue
        nom = html.unescape(re.sub(r"\s+", " ", r["Nom_du_POI"])).strip()[:80]
        cle = (nom.lower(), round(la, 2), round(lo, 2))
        if cle in vus:
            continue
        vus.add(cle)
        d = html.unescape(re.sub(r"<[^>]+>|\s+", " ", r["Description"])).strip()
        if len(d) > 170:
            d = d[:170].rsplit(" ", 1)[0] + "…"
        if re.search(r"\bVTT\b|mountain", nom + " " + genres):
            t |= 4
        yield [nom, round(la, 4), round(lo, 4), t, liens[0], d]


def ecrire(chemin, objet):
    with open(chemin, "w", encoding="utf8") as f:
        json.dump(objet, f, ensure_ascii=False, separators=(",", ":"))


def compter(dossier):
    return sum(len(json.load(open(f"{dossier}/{n}", encoding="utf8"))) for n in os.listdir(dossier) if re.fullmatch(r"-?\d+_-?\d+\.json", n))


def main(source, dossier):
    os.makedirs(dossier, exist_ok=True)
    carreaux = collections.defaultdict(list)
    for f in fiches(source):
        carreaux[f"{math.floor(f[1] * 2)}_{math.floor(f[2] * 2)}"].append(f)
    total, avant = sum(map(len, carreaux.values())), compter(dossier)
    # une liste soudain bien plus courte est une panne de la source, pas une vraie mise à jour
    if total < 1000 or total < avant * 0.7:
        sys.exit(f"Liste refusée : {total} fiches au lieu de {avant}")
    for n in os.listdir(dossier):
        if re.fullmatch(r"-?\d+_-?\d+\.json", n) and n[:-5] not in carreaux:
            os.remove(f"{dossier}/{n}")
    for k, l in carreaux.items():
        ecrire(f"{dossier}/{k}.json", sorted(l))
    ecrire(f"{dossier}/index.json", sorted(carreaux))
    print(f"{len(carreaux)} carreaux, {total} fiches (avant : {avant})")


if __name__ == "__main__":
    main(*sys.argv[1:3])
