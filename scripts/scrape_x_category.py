#!/usr/bin/env python3
"""
Scrape les portraits biographiques publics des acteurs / actrices du cinéma pour
adultes depuis Wikidata (occupation Q488111), sans jamais extraire de contenu explicite.

Sources : Wikidata + Wikimedia Commons. On ne conserve QUE le nom et le portrait
public (image hébergée sur Commons). Les pages sans portrait, ou avec un
pictogramme / signature / logo générique, sont ignorées.

L'import passe par le point d'accès SPARQL de Wikidata via Scrapling Fetcher :
une seule requête renvoie le nom, le portrait et le pays (label français + code ISO).

Installation :
    python -m pip install "scrapling[fetchers]==0.4.2"

Usage :
    python scripts/scrape_x_category.py --limit 1000 --download-images
    python scripts/scrape_x_category.py --limit 500   # sans télécharger

Sorties :
    - data/quiz_x_category.json        catalogue nettoyé (schéma aligné sur le projet)
    - shared/questions/adult/persons.js   module JS relu par le jeu (réécrit si >= 4 résultats)
    - public/quiz-assets/x-category/   portraits téléchargés (si --download-images)

Scraping responsable : User-Agent explicite, pause entre les requêtes, backoff en
cas de limitation (HTTP 429), déduplication par slug.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import quote, urlencode, unquote

try:
    from scrapling.fetchers import Fetcher
except ImportError:
    sys.exit('Installe Scrapling : python -m pip install "scrapling[fetchers]==0.4.2".')

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "quiz_x_category.json"
PERSONS_JS = ROOT / "shared" / "questions" / "adult" / "persons.js"
IMAGES_DIR = ROOT / "public" / "quiz-assets" / "x-category"

USER_AGENT = "QuizClub/1.2 (educational trivia; public biographical portraits)"
REQUEST_PAUSE = 1.0
WIDTH = 800

SPARQL = "https://query.wikidata.org/sparql"
QUERY = """SELECT ?person ?personLabel ?image ?countryLabelFr ?countryCode ?article ?sitelinks WHERE {
  ?person wdt:P106 wd:Q488111 .
  ?person wdt:P18 ?image .
  ?person wikibase:sitelinks ?sitelinks .
  OPTIONAL { ?person wdt:P27 ?country . ?country wdt:P297 ?countryCode . }
  OPTIONAL { ?person wdt:P27 ?country . ?country rdfs:label ?countryLabelFr . FILTER(LANG(?countryLabelFr) = "fr") }
  OPTIONAL { ?article schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY DESC(?sitelinks)
LIMIT 3000"""

# Fichiers génériques à rejeter (signatures, logos, drapeaux…).
PLACEHOLDER = re.compile(
    r"replace|no[._ ]image|question|disambig|ambox|flag|nuvola|commons[._ ]?logo|"
    r"wikimedia|wiktionary|red[._ ]?pog|icon|symbol|logo|map[._ ]of|coat[._ ]of[._ ]arms|"
    r"example|stub|pictogram|generic|silhouette|portrait[._ ]?placeholder|avatar|"
    r"defaut|neutre|signature|autograph|seal|shield",
    re.IGNORECASE,
)

# Normalisation de quelques libellés de pays renvoyés par Wikidata.
NORMALIZE = {
    "Royaume des Pays-Bas": "Pays-Bas",
    "République populaire de Chine": "Chine",
    "royaume de Danemark": "Danemark",
    "Institut d'études géologiques des États-Unis": "États-Unis",
    "couronne de Castille": "Espagne",
    "Union soviétique": "Russie",
}

# Faux positifs de Wikidata : personnes surtout connues hors du cinéma adulte.
DENYLIST = {
    "George Floyd", "Chyna", "Belle Delphine", "Chuy Bravo", "Tila Tequila",
    "Ray J", "Candice Michelle", "Dustin Diamond", "Amy Fisher", "Cara Cunningham",
}


def log(message: str) -> None:
    print(message, flush=True)


def slugify(name: str) -> str:
    value = name.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")


def get_json(url: str, accept: str) -> dict:
    for attempt in range(8):
        time.sleep(REQUEST_PAUSE)
        response = Fetcher.get(
            url,
            follow_redirects=True,
            impersonate=None,
            stealthy_headers=False,
            headers={"User-Agent": USER_AGENT, "Accept": accept},
            timeout=35,
            retries=1,
        )
        if response.status == 429 or response.status >= 500:
            wait = 4 * (attempt + 1)
            log(f"  limitation (HTTP {response.status}), nouvelle tentative dans {wait}s…")
            time.sleep(wait)
            continue
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}")
        return json.loads(response.text)
    raise RuntimeError("limité (HTTP 429)")


def query_wikidata() -> list[dict]:
    url = f"{SPARQL}?" + urlencode({"query": QUERY, "format": "json"})
    data = get_json(url, "application/sparql-results+json")
    return data.get("results", {}).get("bindings", [])


def file_name(image_url: str) -> str:
    try:
        return unquote(str(image_url).split("/Special:FilePath/")[1])
    except IndexError:
        return ""


def download_image(url: str, path: Path) -> None:
    time.sleep(REQUEST_PAUSE)
    response = Fetcher.get(
        url,
        follow_redirects=True,
        impersonate=None,
        stealthy_headers=False,
        headers={"User-Agent": USER_AGENT, "Accept": "image/jpeg,image/png"},
        timeout=25,
        retries=1,
    )
    if response.status != 200:
        raise RuntimeError(f"HTTP {response.status}")
    data = response.body
    signature = b"\x89PNG\r\n\x1a\n" if path.suffix.lower() == ".png" else b"\xff\xd8\xff"
    if not data.startswith(signature):
        raise RuntimeError("format du fichier inattendu")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def write_json(persons: list[dict]) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "category": "adult",
        "name": "Acteur / Actrice X",
        "description": "Personnalités du cinéma pour adultes — portraits biographiques publics issus de Wikidata / Wikimedia Commons. Aucun contenu explicite.",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(persons),
        "persons": persons,
    }
    DATA_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_persons_js(persons: list[dict]) -> None:
    lines = [
        "// Généré par scripts/scrape_x_category.py — portraits biographiques publics.",
        "// Relance le script pour actualiser les données (ne pas éditer à la main).",
        "export default [",
    ]
    for person in persons:
        lines.append("  " + json.dumps(person, ensure_ascii=False) + ",")
    lines.append("]")
    lines.append("")
    PERSONS_JS.parent.mkdir(parents=True, exist_ok=True)
    PERSONS_JS.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=1000, help="Nombre maximal de portraits à conserver.")
    parser.add_argument("--download-images", action="store_true", help="Télécharge les portraits localement.")
    args = parser.parse_args()

    log("Interrogation de Wikidata…")
    bindings = query_wikidata()
    log(f"[wikidata] {len(bindings)} résultats")

    persons: list[dict] = []
    by_slug: set[str] = set()
    for b in bindings:
        name = (b.get("personLabel", {}).get("value") or "").strip()
        image_url = b.get("image", {}).get("value") or ""
        filename = file_name(image_url)
        if not name or not filename or PLACEHOLDER.search(filename):
            continue
        if name in DENYLIST or re.fullmatch(r"Q\d+", name):
            continue
        slug = slugify(name)
        if not slug or slug in by_slug:
            continue
        by_slug.add(slug)

        code = (b.get("countryCode", {}).get("value") or "").lower()
        country_name = NORMALIZE.get(b.get("countryLabelFr", {}).get("value")) or b.get("countryLabelFr", {}).get("value") or "Autre"
        popularity = int(b.get("sitelinks", {}).get("value") or 0)
        ext = ".png" if re.search(r"\.(svg|png)$", filename, re.IGNORECASE) else ".jpg"
        person_qid = str(b.get("person", {}).get("value") or "").split("/")[-1]
        article = b.get("article", {}).get("value")
        persons.append({
            "id": slug,
            "name": name,
            "country": code or slugify(country_name) or "autre",
            "countryName": country_name,
            "popularity": popularity,
            "image_url": f"https://commons.wikimedia.org/wiki/Special:FilePath/{quote(filename)}?width={WIDTH}",
            "source_url": article or f"https://www.wikidata.org/wiki/{person_qid}",
            "image_page": f"https://commons.wikimedia.org/wiki/File:{quote(filename)}",
            "file": f"quiz-assets/x-category/{slug}{ext}",
            "alt": f"Portrait biographique de {name}.",
            "credit": "Wikimedia Commons",
            "license": None,
        })
        if len(persons) >= args.limit:
            break

    if not persons:
        log("Aucun portrait valide trouvé.")
        return 1

    # Les plus connus d'abord (nombre de liens interlangues), puis par nom.
    persons.sort(key=lambda p: (-(p.get("popularity") or 0), p["name"]))
    persons = persons[: args.limit]

    write_json(persons)
    if len(persons) >= 4:
        write_persons_js(persons)
        log(f"persons.js régénéré avec {len(persons)} personnalités.")
    else:
        log("Moins de 4 portraits valides : persons.js conservé tel quel.")

    if args.download_images:
        saved = 0
        for person in persons:
            ext = ".png" if person["file"].endswith(".png") else ".jpg"
            try:
                download_image(person["image_url"], IMAGES_DIR / f"{person['id']}{ext}")
                saved += 1
            except Exception as error:
                log(f"  {person['name']} : téléchargement impossible ({error})")
        log(f"{saved}/{len(persons)} portraits enregistrés dans public/quiz-assets/x-category/.")

    log(f"Résultat : {len(persons)} personnalité(s) avec portrait public.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
