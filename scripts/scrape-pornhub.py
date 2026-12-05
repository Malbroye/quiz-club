#!/usr/bin/env python3
"""
(OPTIONNEL) Scrape le répertoire public des interprètes de Pornhub — nom + avatar
(portrait de profil, sans aucun contenu explicite) — pour compléter la catégorie
« Acteur / Actrice X » du quiz.

AVERTISSEMENTS :
- Scraper Pornhub peut enfreindre ses conditions d'utilisation. À utiliser avec
  modération, à faible cadence, uniquement pour indexer des données publiques
  (noms de scène + photos de profil), jamais de contenu explicite.
- La page du répertoire est en partie rendue en JavaScript : ce script lit la
  version HTML renvoyée, qui peut varier d'une version du site à l'autre. Les
  sélecteurs sont donnés à titre indicatif et peuvent nécessiter un ajustement.
- Les avatars sont servis par un CDN avec des URL signées (elles expirent) : il
  faut donc les TÉLÉCHARGER (option --download-images) pour un usage durable.
  Sans téléchargement, les URL ne seront plus valides quelques heures après.

Note : la source encyclopédique Wikidata (scripts/scrape_x_category.py) fournit
déjà 2500+ personnalités avec des portraits stables et librement réutilisables.
Pornhub ne sert qu'à compléter avec des interprètes moins connus.

Installation :
    python -m pip install "scrapling[fetchers]==0.4.2"

Usage :
    python scripts/scrape-pornhub.py --pages 5 --download-images
    python scripts/scrape-pornhub.py --pages 10   # sans télécharger

Sortie :
    - data/pornhub_performers.json   (nom + avatar + lien)
    - public/quiz-assets/x-category/ (avatars téléchargés, si --download-images)
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

try:
    from scrapling.fetchers import Fetcher
except ImportError:
    sys.exit('Installe Scrapling : python -m pip install "scrapling[fetchers]==0.4.2".')

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "pornhub_performers.json"
IMAGES_DIR = ROOT / "public" / "quiz-assets" / "x-category"

USER_AGENT = "QuizClub/1.2 (educational trivia; public performer index; +https://github.com)"
REQUEST_PAUSE = 1.5
BASE = "https://fr.pornhub.com/pornstars"


def log(message: str) -> None:
    print(message, flush=True)


def slugify(name: str) -> str:
    value = name.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")


def fetch(url: str):
    time.sleep(REQUEST_PAUSE)
    return Fetcher.get(
        url,
        follow_redirects=True,
        impersonate="chrome",
        stealthy_headers=True,
        headers={"User-Agent": USER_AGENT, "Accept": "text/html"},
        timeout=30,
        retries=2,
    )


def extract_performers(page) -> list[dict]:
    """Extrait nom + avatar depuis la page HTML du répertoire (sélecteurs indicatifs)."""
    results: list[dict] = []
    # Le répertoire liste des cartes d'interprètes : un lien vers /model/<slug> ou
    # /pornstar/<slug>, avec une vignette et un nom.
    cards = page.css("li.pcVideoListItem, .pornstar-card, [data-mxptype='Pornstar']")
    if not cards:
        cards = page.css("a[href*='/model/'], a[href*='/pornstar/']")
    seen: set[str] = set()
    for card in cards:
        name = None
        img = None
        href = None
        try:
            name_el = card.css(".pornstarName, .pornstar-name, span[class*='name'], .title, img::attr(alt)")
            name = (name_el.get() if hasattr(name_el, "get") else None)
        except Exception:
            name = None
        try:
            img = card.css("img::attr(src)").get() if hasattr(card.css("img::attr(src)"), "get") else None
            img = card.css("img::attr(data-thumb_url)").get() if not img else img
        except Exception:
            img = None
        try:
            href = card.css("a::attr(href)").get() if hasattr(card.css("a::attr(href)"), "get") else None
        except Exception:
            href = None
        name = (name or "").strip()
        img = (img or "").strip()
        if not name or not img or "phncdn.com" not in img:
            continue
        slug = slugify(name)
        if slug in seen:
            continue
        seen.add(slug)
        results.append({
            "id": slug,
            "name": name,
            "image_url": img,
            "source_url": f"https://fr.pornhub.com{href}" if href and href.startswith("/") else (href or BASE),
            "country": "autre",
            "countryName": "Autre",
            "credit": "Pornhub",
            "license": None,
        })
    return results


def download_image(url: str, path: Path) -> None:
    time.sleep(REQUEST_PAUSE)
    response = Fetcher.get(
        url,
        follow_redirects=True,
        impersonate="chrome",
        stealthy_headers=True,
        headers={"User-Agent": USER_AGENT, "Accept": "image/jpeg,image/png"},
        timeout=25,
        retries=2,
    )
    if response.status != 200:
        raise RuntimeError(f"HTTP {response.status}")
    data = response.body
    if not data.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
        raise RuntimeError("format d'image inattendu")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=1, help="Nombre de pages du répertoire à parcourir.")
    parser.add_argument("--download-images", action="store_true", help="Télécharge les avatars localement.")
    args = parser.parse_args()

    all_performers: list[dict] = []
    for page_number in range(1, args.pages + 1):
        url = BASE if page_number == 1 else f"{BASE}?page={page_number}"
        try:
            page = fetch(url)
            if page.status != 200:
                log(f"page {page_number} : HTTP {page.status}")
                continue
            found = extract_performers(page)
            log(f"page {page_number} : {len(found)} interprète(s)")
            all_performers.extend(found)
        except Exception as error:
            log(f"page {page_number} : {error}")

    # Déduplication par slug.
    deduped: dict[str, dict] = {}
    for person in all_performers:
        deduped.setdefault(person["id"], person)
    persons = list(deduped.values())

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(
        json.dumps({"source": "pornhub", "count": len(persons), "persons": persons}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    if args.download_images:
        saved = 0
        for person in persons:
            ext = ".png" if person["image_url"].lower().endswith(".png") else ".jpg"
            try:
                download_image(person["image_url"], IMAGES_DIR / f"{person['id']}{ext}")
                saved += 1
            except Exception as error:
                log(f"  {person['name']} : {error}")
        log(f"{saved}/{len(persons)} avatars enregistrés dans public/quiz-assets/x-category/.")

    log(f"Résultat : {len(persons)} interprète(s) → data/pornhub_performers.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
