#!/usr/bin/env python3
"""Scrape et vérifie une large base de lieux France & Monde pour « Où suis-je ? ».

Utilise Scrapling (https://github.com/d4vinci/Scrapling) pour :
1. Récupérer des communes variées dans toute la France (geo.api.gouv.fr, tous départements).
2. Récupérer des villes du monde entier avec leurs noms en français (Wikidata SPARQL).
3. Vérifier chaque point et le caler sur une vraie route Google Street View extérieure
   officielle (source = 2 : lat/lng exacts de la route + cap/heading), afin de garantir
   0 écran noir et 0 lieu sans couverture Street View.

Exemples :
    py scripts/scrape-geo.py --france 120 --world 130
    npm run geo:scrape -- --france 120 --world 130
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import logging
import math
import random
import re
import sys
import unicodedata
import urllib.parse
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

try:
    from scrapling.fetchers import Fetcher
except ImportError:
    print(
        "Scrapling est introuvable. Installe-le avec :\n"
        '  py -m pip install "scrapling[fetchers]==0.4.8"',
        file=sys.stderr,
    )
    sys.exit(1)

logging.getLogger("scrapling").setLevel(logging.WARNING)

ROOT = Path(__file__).resolve().parent.parent
LOCATIONS_PATH = ROOT / "shared" / "locations.json"
LOCATIONS_JS_PATH = ROOT / "shared" / "locations.js"

FRANCE_API = "https://geo.api.gouv.fr/communes?fields=nom,code,centre,population,departement,region"
GEONAMES_API = "https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/geonames-all-cities-with-a-population-1000/records"
SV_RPC = "https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch"

# 60 pays à forte couverture Street View officielle (ISO -> nom en français).
WORLD_SV_COUNTRIES = {
    "ES": "Espagne", "IT": "Italie", "PT": "Portugal", "GB": "Royaume-Uni", "IE": "Irlande",
    "BE": "Belgique", "NL": "Pays-Bas", "DE": "Allemagne", "CH": "Suisse", "AT": "Autriche",
    "SE": "Suède", "NO": "Norvège", "FI": "Finlande", "DK": "Danemark", "IS": "Islande",
    "PL": "Pologne", "CZ": "Tchéquie", "HU": "Hongrie", "RO": "Roumanie", "BG": "Bulgarie",
    "GR": "Grèce", "HR": "Croatie", "SK": "Slovaquie", "SI": "Slovénie", "EE": "Estonie",
    "LV": "Lettonie", "LT": "Lituanie", "TR": "Turquie", "UA": "Ukraine", "RS": "Serbie",
    "US": "États-Unis", "CA": "Canada", "MX": "Mexique", "BR": "Brésil", "AR": "Argentine",
    "CL": "Chili", "CO": "Colombie", "PE": "Pérou", "EC": "Équateur", "UY": "Uruguay",
    "JP": "Japon", "KR": "Corée du Sud", "TW": "Taïwan", "TH": "Thaïlande", "ID": "Indonésie",
    "MY": "Malaisie", "PH": "Philippines", "SG": "Singapour", "IN": "Inde", "IL": "Israël",
    "AE": "Émirats arabes unis", "JO": "Jordanie", "ZA": "Afrique du Sud", "KE": "Kenya",
    "GH": "Ghana", "SN": "Sénégal", "NG": "Nigeria", "TN": "Tunisie", "AU": "Australie",
    "NZ": "Nouvelle-Zélande",
}


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFD", text)
    norm = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    norm = re.sub(r"[^a-zA-Z0-9]+", "-", norm.lower()).strip("-")
    return norm[:64] or "lieu"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def snap_to_street_view(lat: float, lng: float, radius: int = 1200) -> dict | None:
    """Interroge le service Street View via Scrapling pour trouver un panorama officiel
    Google Car extérieur (source=2) dans le rayon donné et renvoie ses coordonnées exactes."""
    payload = [
        ["apiv3"],
        [[None, None, lat, lng], radius],
        [None, ["fr", "FR"], None, None, None, None, None, None, [2], None, [[[2, True, 2]]]],
        [[2, 6]],
    ]
    try:
        resp = Fetcher.post(
            SV_RPC,
            data=json.dumps(payload),
            headers={"Content-Type": "application/json+protobuf"},
            stealthy_headers=True,
            timeout=12,
        )
        if resp.status != 200 or not resp.body:
            return None
        data = json.loads(resp.body.decode("utf-8", "replace"))
    except Exception:
        return None

    # Format attendu : [[0], [[1], [2, "<panoId>"], ..., [[[1], [[null, null, lat, lng], [elev], [heading, ...]]]]]]
    if not isinstance(data, list) or len(data) < 2 or not isinstance(data[1], list):
        return None
    node = data[1]
    if len(node) < 6 or not isinstance(node[1], list) or len(node[1]) < 2:
        return None
    source_type, pano_id = node[1][0], node[1][1]
    if source_type != 2 or not isinstance(pano_id, str) or len(pano_id) < 12:
        return None

    try:
        loc_block = node[5][0][1]
        coords = loc_block[0]
        snapped_lat = float(coords[2])
        snapped_lng = float(coords[3])
        heading = 0
        if len(loc_block) >= 3 and isinstance(loc_block[2], list) and loc_block[2]:
            heading = int(round(float(loc_block[2][0]))) % 360
        return {
            "panoId": pano_id,
            "lat": round(snapped_lat, 5),
            "lng": round(snapped_lng, 5),
            "heading": heading,
        }
    except Exception:
        return None


def fetch_france_candidates(target: int, rng: random.Random) -> list[dict]:
    print("→ Récupération des communes françaises via Scrapling (geo.api.gouv.fr)…")
    resp = Fetcher.get(FRANCE_API, stealthy_headers=True, timeout=25)
    if resp.status != 200:
        raise RuntimeError(f"geo.api.gouv.fr a répondu {resp.status}")
    communes = json.loads(resp.body.decode("utf-8"))

    # Regroupe par département pour garantir une vraie diversité sur toute la France.
    by_dept: dict[str, list[dict]] = {}
    for item in communes:
        pop = item.get("population") or 0
        coords = (item.get("centre") or {}).get("coordinates")
        dept = (item.get("departement") or {}).get("nom")
        dept_code = (item.get("departement") or {}).get("code")
        region = (item.get("region") or {}).get("nom")
        if not coords or len(coords) != 2 or not dept or not dept_code or pop < 1500:
            continue
        by_dept.setdefault(dept_code, []).append(
            {
                "name": item["nom"],
                "country": "France",
                "region": f"{dept} · {region}" if region else dept,
                "map": "fr",
                "lat": float(coords[1]),
                "lng": float(coords[0]),
                "pop": int(pop),
            }
        )

    dept_keys = list(by_dept.keys())
    rng.shuffle(dept_keys)
    # Par département, trie entre villes connues et communes moyennes pour varier.
    for key in dept_keys:
        pool = by_dept[key]
        pool.sort(key=lambda x: x["pop"], reverse=True)
        # Garde top 12 + un mélange de villes moyennes
        top = pool[:12]
        mid = pool[12:40]
        rng.shuffle(top)
        rng.shuffle(mid)
        by_dept[key] = top[:4] + mid[:4]

    candidates: list[dict] = []
    round_idx = 0
    while len(candidates) < target * 2 and round_idx < 8:
        for key in dept_keys:
            if round_idx < len(by_dept[key]):
                c = dict(by_dept[key][round_idx])
                # Léger décalage aléatoire autour du centre pour tomber sur une vraie rue
                c["lat"] += rng.uniform(-0.009, 0.009)
                c["lng"] += rng.uniform(-0.012, 0.012)
                candidates.append(c)
        round_idx += 1

    print(f"  {len(candidates)} candidats France préparés sur {len(dept_keys)} départements.")
    return candidates


def fetch_world_candidates(target: int, rng: random.Random, workers: int = 10) -> list[dict]:
    print("→ Récupération des villes du monde via Scrapling (GeoNames / Opendatasoft)…", flush=True)
    isos = list(WORLD_SV_COUNTRIES.keys())

    def fetch_country(iso: str) -> tuple[str, list[dict]]:
        country_fr = WORLD_SV_COUNTRIES[iso]
        params = urllib.parse.urlencode(
            {
                "select": "name,country_code,population,coordinates",
                "where": f'country_code="{iso}"',
                "order_by": "population DESC",
                "limit": 14,
            }
        )
        try:
            resp = Fetcher.get(f"{GEONAMES_API}?{params}", stealthy_headers=True, timeout=14)
            if resp.status != 200 or not resp.body:
                return iso, []
            rows = json.loads(resp.body.decode("utf-8")).get("results", [])
        except Exception:
            return iso, []

        items: list[dict] = []
        seen: set[str] = set()
        for row in rows:
            name = str(row.get("name") or "").strip()
            coords = row.get("coordinates") or {}
            lat = coords.get("lat")
            lng = coords.get("lon")
            if not name or lat is None or lng is None:
                continue
            key = slugify(name)
            if key in seen:
                continue
            seen.add(key)
            items.append(
                {
                    "name": name,
                    "country": country_fr,
                    "region": country_fr,
                    "map": "world",
                    "lat": float(lat),
                    "lng": float(lng),
                    "pop": int(row.get("population") or 0),
                }
            )
        return iso, items

    country_lists: dict[str, list[dict]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(workers, 10)) as pool:
        for iso, items in pool.map(fetch_country, isos):
            if items:
                rng.shuffle(items)
                country_lists[iso] = items

    active_isos = list(country_lists.keys())
    rng.shuffle(active_isos)
    candidates: list[dict] = []
    round_idx = 0
    while len(candidates) < target * 2 and round_idx < 14:
        for iso in active_isos:
            if round_idx < len(country_lists[iso]):
                c = dict(country_lists[iso][round_idx])
                c["lat"] += rng.uniform(-0.011, 0.011)
                c["lng"] += rng.uniform(-0.013, 0.013)
                candidates.append(c)
        round_idx += 1

    print(f"  {len(candidates)} candidats Monde préparés sur {len(active_isos)} pays.", flush=True)
    return candidates


def verify_batch(
    candidates: list[dict],
    target_count: int,
    existing: list[dict],
    workers: int = 10,
) -> list[dict]:
    """Vérifie en parallèle que chaque candidat possède bien une vue Street View officielle."""
    accepted: list[dict] = []
    used_ids = {loc["id"] for loc in existing}
    coords_pool = [(loc["lat"], loc["lng"]) for loc in existing]

    def check(cand: dict) -> dict | None:
        snapped = snap_to_street_view(cand["lat"], cand["lng"], radius=1500)
        if not snapped:
            return None
        return {**cand, **snapped}

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        batch_size = max(workers * 3, 24)
        idx = 0
        while len(accepted) < target_count and idx < len(candidates):
            chunk = candidates[idx : idx + batch_size]
            idx += batch_size
            for result in pool.map(check, chunk):
                if not result or len(accepted) >= target_count:
                    continue
                # Évite les doublons trop proches (< 4 km).
                if any(haversine_km(result["lat"], result["lng"], la, ln) < 4.0 for la, ln in coords_pool):
                    continue
                base_id = slugify(f"{result['name']}-{result['country']}")
                loc_id = base_id
                suffix = 2
                while loc_id in used_ids:
                    loc_id = f"{base_id}-{suffix}"
                    suffix += 1
                used_ids.add(loc_id)
                coords_pool.append((result["lat"], result["lng"]))
                accepted.append(
                    {
                        "id": loc_id,
                        "name": result["name"],
                        "country": result["country"],
                        "region": result["region"],
                        "map": result["map"],
                        "lat": result["lat"],
                        "lng": result["lng"],
                        "heading": result["heading"],
                        "panoIdOrUrl": f"streetview:{result['lat']},{result['lng']},{result['heading']}",
                    }
                )
            print(f"  … {len(accepted)} / {target_count} vérifiés (testés : {min(idx, len(candidates))})", flush=True)

    return accepted


def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape des lieux Street View vérifiés avec Scrapling.")
    parser.add_argument("--france", type=int, default=120, help="Nombre de nouveaux lieux France à ajouter")
    parser.add_argument("--world", type=int, default=120, help="Nombre de nouveaux lieux Monde à ajouter")
    parser.add_argument("--workers", type=int, default=12, help="Requêtes parallèles pour la vérification Street View")
    parser.add_argument("--seed", type=int, default=None, help="Graine aléatoire optionnelle")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    existing: list[dict] = []
    if LOCATIONS_PATH.exists():
        existing = json.loads(LOCATIONS_PATH.read_text(encoding="utf-8"))
    print(f"Base actuelle : {len(existing)} lieux dans {LOCATIONS_PATH.relative_to(ROOT)}")

    added_fr: list[dict] = []
    if args.france > 0:
        fr_candidates = fetch_france_candidates(args.france, rng)
        added_fr = verify_batch(fr_candidates, args.france, existing, workers=args.workers)
        print(f"✓ {len(added_fr)} lieux France vérifiés Street View ajoutés.")

    added_world: list[dict] = []
    if args.world > 0:
        world_candidates = fetch_world_candidates(args.world, rng, workers=args.workers)
        added_world = verify_batch(world_candidates, args.world, existing + added_fr, workers=args.workers)
        print(f"✓ {len(added_world)} lieux Monde vérifiés Street View ajoutés.", flush=True)

    merged = existing + added_fr + added_world
    payload_text = json.dumps(merged, ensure_ascii=False, indent=2) + "\n"
    LOCATIONS_PATH.write_text(payload_text, encoding="utf-8")
    LOCATIONS_JS_PATH.write_text("export default " + payload_text, encoding="utf-8")

    fr_total = sum(1 for item in merged if item.get("map") == "fr")
    world_total = sum(1 for item in merged if item.get("map") == "world")
    countries = sorted({item.get("country", "") for item in merged if item.get("country")})
    print(
        f"\nTerminé ! {len(merged)} lieux enregistrés dans shared/locations.json "
        f"({fr_total} France · {world_total} Monde · {len(countries)} pays)."
    )


if __name__ == "__main__":
    main()

