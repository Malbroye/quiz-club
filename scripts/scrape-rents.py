#!/usr/bin/env python3
"""Importe des annonces de location pour le mode « Devine le Loyer ».

Les annonces proviennent de l'API publique utilisée par https://www.rentguessr.fun/game
(elle-même alimentée par SeLoger, immobilier.ch, immovlan.be et Rightmove).
Scrapling sert à la fois à interroger l'API et à télécharger les photos.

Exemples :
    py scripts/scrape-rents.py --count 30
    py scripts/scrape-rents.py --count 10 --market fr --photos 3
    npm run rents:scrape -- --count 30

Les fichiers déjà présents dans public/media/rents/ sont conservés : les nouvelles
annonces sont fusionnées avec celles du catalogue existant (data/rent-guess.json).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import re
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA = ROOT / "data" / "rent-guess.json"
DEFAULT_MEDIA = ROOT / "public" / "media" / "rents"
DEFAULT_BANK = ROOT / "shared" / "questions" / "rents.js"
API = "https://hurt-trista-nolanpcrd-projects-610b0003.koyeb.app"

MARKETS = {
    "fr": {
        "id": "fr",
        "label": "France",
        "apiPath": "seloger",
        "currency": "€",
        "currencyPosition": "after",
        "locale": "fr-FR",
        "areaUnit": "m²",
        "areaSuffix": " m²",
        "listingName": "SeLoger",
        "listingUrl": "https://www.seloger.com?tab=rent&utm_source=rentguessr&utm_medium=referral&utm_campaign=gaming_partnership",
        "maxGuess": 6000,
    },
    "ch": {
        "id": "ch",
        "label": "Suisse",
        "apiPath": "ch",
        "currency": "CHF",
        "currencyPosition": "before",
        "locale": "fr-CH",
        "areaUnit": "m²",
        "areaSuffix": " m²",
        "listingName": "immobilier.ch",
        "listingUrl": "https://www.immobilier.ch",
        "maxGuess": 8000,
    },
    "be": {
        "id": "be",
        "label": "Belgique",
        "apiPath": "be",
        "currency": "€",
        "currencyPosition": "after",
        "locale": "fr-BE",
        "areaUnit": "m²",
        "areaSuffix": " m²",
        "listingName": "immovlan.be",
        "listingUrl": "https://immovlan.be",
        "maxGuess": 5000,
    },
    "uk": {
        "id": "uk",
        "label": "Royaume-Uni",
        "apiPath": "uk",
        "currency": "£",
        "currencyPosition": "before",
        "locale": "en-GB",
        "areaUnit": "ft²",
        "areaSuffix": " ft²",
        "listingName": "Rightmove",
        "listingUrl": "https://www.rightmove.co.uk",
        "maxGuess": 6000,
    },
}

# Les bannières Facebook, logos d'agence et visuels de marque ne sont pas des photos du logement.
REJECT_PHOTO = re.compile(
    r"(?:^|[/_-])(?:logo|facebook|gallery-like-image|default|placeholder|watermark|plan|virtual)", re.I
)
PHOTO_EXTENSIONS = {
    "jpeg": ".jpg",
    "png": ".png",
    "webp": ".webp",
    "gif": ".gif",
    "avif": ".avif",
}

FRENCH_GEOCODE = "https://api-adresse.data.gouv.fr/reverse/?lon={lon}&lat={lat}&limit=1"
NOMINATIM = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat={lat}&lon={lon}&accept-language=fr&zoom=10"


def log(message: str) -> None:
    print(message, flush=True)


def http_get(url: str, timeout: int = 40):
    """GET via Scrapling, avec repli sur urllib si Scrapling est absent."""
    try:
        from scrapling.fetchers import Fetcher

        # Scrapling reconfigure son logger à l'import : on le repasse en silence.
        logging.getLogger("scrapling").setLevel(logging.ERROR)
        return Fetcher.get(url, timeout=timeout, stealthy_headers=True)
    except ImportError:
        from urllib.request import Request, urlopen

        request = Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) RentGuessBot/1.0", "Accept": "*/*"})
        with urlopen(request, timeout=timeout) as response:  # noqa: S310 - URL de confiance
            return SimpleResponse(response.status, response.read(), dict(response.headers))


class SimpleResponse:
    def __init__(self, status: int, body: bytes, headers: dict) -> None:
        self.status = status
        self.body = body
        self.headers = headers


def response_json(response) -> dict:
    body = response.body
    if isinstance(body, str):
        body = body.encode()
    return json.loads(body.decode("utf-8", "replace"))


def image_kind(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp"
    if data.startswith(b"GIF8"):
        return "gif"
    if data[4:12] in (b"ftypavif", b"ftypavis"):
        return "avif"
    return None


def is_real_photo(url: str) -> bool:
    if not url.lower().startswith("http"):
        return False
    parsed = urlparse(url)
    if REJECT_PHOTO.search(parsed.path) or "logo" in parsed.path.lower():
        return False
    return True


def reverse_geocode(listing: dict) -> dict | None:
    """Ville, département et région à partir des coordonnées de l'annonce."""
    latitude = listing.get("latitude")
    longitude = listing.get("longitude")
    if latitude is None or longitude is None:
        return None
    market = listing.get("market")
    if market == "fr":
        try:
            response = http_get(FRENCH_GEOCODE.format(lon=longitude, lat=latitude), timeout=25)
            if response.status == 200:
                features = response_json(response).get("features") or []
                if features:
                    props = features[0].get("properties") or {}
                    context = [part.strip() for part in (props.get("context") or "").split(",") if part.strip()]
                    return {
                        "city": props.get("city") or props.get("municipality") or props.get("village"),
                        "postcode": props.get("postcode"),
                        "departmentCode": context[0] if len(context) > 0 else None,
                        "department": context[1] if len(context) > 1 else None,
                        "region": context[2] if len(context) > 2 else None,
                        "country": "France",
                    }
            log("  · adresse France introuvable, repli sur OpenStreetMap")
        except Exception as error:  # noqa: BLE001 - le géocodage ne doit pas bloquer l'import
            log(f"  ! géocodage France impossible : {error}")
    try:
        from urllib.request import Request, urlopen

        request = Request(
            NOMINATIM.format(lat=latitude, lon=longitude),
            headers={"User-Agent": "QuizClub/1.2 (Devine le Loyer; import local)", "Accept": "application/json"},
        )
        with urlopen(request, timeout=25) as response:  # noqa: S310 - URL de confiance
            data = json.loads(response.read().decode("utf-8", "replace"))
        address = data.get("address") or {}
        return {
            "city": address.get("city") or address.get("town") or address.get("village") or address.get("municipality"),
            "postcode": address.get("postcode"),
            "department": address.get("county") or address.get("state_district"),
            "region": address.get("state") or address.get("region"),
            "country": address.get("country"),
        }
    except Exception as error:  # noqa: BLE001
        log(f"  ! géocodage impossible : {error}")
        return None


def enrich_listings(listings: list[dict], delay: float) -> int:
    """Complète les annonces qui n'ont pas encore de ville/région."""
    enriched = 0
    pending = [listing for listing in listings if not listing.get("city")]
    if not pending:
        return 0
    log(f"Géocodage inverse de {len(pending)} annonce(s)…")
    for listing in pending:
        location = reverse_geocode(listing)
        if location:
            listing.update({key: value for key, value in location.items() if value})
            enriched += 1
            log(f"  {listing['id']} → {listing.get('city')} · {listing.get('department')} · {listing.get('region')}")
        time.sleep(delay)
    return enriched


def listing_key(listing: dict) -> str:
    location = f"{float(listing.get('latitude') or 0):.5f}:{float(listing.get('longitude') or 0):.5f}"
    photos = ",".join(sorted((listing.get("photos") or [])[:1]))
    seed = f"{location}:{listing.get('rent')}:{listing.get('rooms')}:{listing.get('surface')}:{photos}"
    return hashlib.sha1(seed.encode("utf-8")).hexdigest()[:10]


def normalize_listing(payload: dict, market: dict) -> dict | None:
    try:
        rent = float(payload.get("rent"))
        latitude = float(payload.get("latitude"))
        longitude = float(payload.get("longitude"))
    except (TypeError, ValueError):
        return None
    if rent <= 0 or not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
        return None
    photos = [url for url in (payload.get("photos") or []) if is_real_photo(url)]
    if not photos:
        return None
    surface = payload.get("surfaceSqm") if payload.get("surfaceSqm") is not None else payload.get("sqm")
    if surface is None:
        surface = payload.get("surface")
    try:
        surface = round(float(surface)) if surface not in (None, "") else None
        if surface is not None and surface <= 0:
            surface = None
    except (TypeError, ValueError):
        surface = None
    if surface is None:
        return None
    rooms = payload.get("rooms")
    try:
        rooms = float(rooms) if rooms is not None else None
        rooms = int(rooms) if rooms is not None and float(rooms).is_integer() else rooms
    except (TypeError, ValueError):
        rooms = None
    return {
        "id": f"rent-{market['id']}-{listing_key(payload)}",
        "market": market["id"],
        "rent": round(rent),
        "rooms": rooms,
        "surface": surface,
        "latitude": round(latitude, 6),
        "longitude": round(longitude, 6),
        "photos": [],
        "photoUrls": photos,
        "source": market["listingUrl"],
        "sourceName": market["listingName"],
        "capturedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def download_photos(listing: dict, media_root: Path, limit: int, session_delay: float) -> list[str]:
    folder = media_root / listing["id"]
    folder.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []
    for index, url in enumerate(listing["photoUrls"], start=1):
        if len(saved) >= limit:
            break
        try:
            response = http_get(url, timeout=45)
            if response.status != 200:
                log(f"  ! photo {index} HTTP {response.status} — ignorée")
                continue
            data = response.body.encode() if isinstance(response.body, str) else response.body
            kind = image_kind(data)
            if not kind:
                log(f"  ! photo {index} n'est pas une image — ignorée")
                continue
            extension = PHOTO_EXTENSIONS[kind]
            destination = folder / f"photo-{len(saved) + 1}{extension}"
            destination.write_bytes(data)
            saved.append(f"rents/{listing['id']}/{destination.name}")
            log(f"  ✓ {destination.relative_to(ROOT)} ({len(data) // 1024} Ko)")
        except Exception as error:  # noqa: BLE001 - une image manquante ne doit pas arrêter l'import
            log(f"  ! photo {index} inaccessible : {error}")
        time.sleep(session_delay)
    return saved


def existing_listing_is_valid(listing: dict, media_root: Path) -> bool:
    photos = listing.get("photos") or []
    surface = listing.get("surface")
    if not photos or not isinstance(surface, (int, float)) or surface <= 0:
        return False
    for photo in photos:
        relative = photo[len("rents/"):] if photo.startswith("rents/") else photo
        if not (media_root / relative).is_file():
            return False
    return True


def fetch_new_listings(market: dict, wanted: int, photos: int, attempts: int, delay: float, media_root: Path) -> list[dict]:
    collected: dict[str, dict] = {}
    misses = 0
    for attempt in range(1, attempts + 1):
        if len(collected) >= wanted:
            break
        url = f"{API}/{market['apiPath']}/random"
        try:
            response = http_get(url, timeout=45)
            if response.status != 200:
                misses += 1
                log(f"[{market['id']}] essai {attempt} : HTTP {response.status}")
                time.sleep(delay * 2)
                continue
            listing = normalize_listing(response_json(response), market)
            if not listing:
                misses += 1
                log(f"[{market['id']}] essai {attempt} : annonce incomplète, ignorée")
            elif listing["id"] in collected:
                log(f"[{market['id']}] essai {attempt} : doublon ignoré")
            else:
                log(f"[{market['id']}] essai {attempt} : {listing['rent']} € · {listing['rooms']} pièces · {listing['surface']} m²")
                listing["photos"] = download_photos(listing, media_root, photos, delay)
                listing.pop("photoUrls", None)
                if listing["photos"]:
                    collected[listing["id"]] = listing
                else:
                    log("  ! aucune photo exploitable, annonce ignorée")
        except Exception as error:  # noqa: BLE001 - on réessaie les erreurs réseau
            misses += 1
            log(f"[{market['id']}] essai {attempt} : erreur {error}")
        time.sleep(delay)
        if misses >= 8 and not collected:
            log("Trop d'échecs consécutifs, arrêt de la collecte.")
            break
    return list(collected.values())


def prune_orphans(media_root: Path, listings: list[dict]) -> None:
    used = {listing["id"] for listing in listings}
    for folder in media_root.iterdir():
        if not folder.is_dir() or folder.name in used:
            continue
        if re.fullmatch(r"rent-[a-z]{2}-[0-9a-f]{10}", folder.name):
            shutil.rmtree(folder, ignore_errors=True)
            log(f"Dossier orphelin supprimé : {folder.relative_to(ROOT)}")


def write_catalog(data_path: Path, bank_path: Path, listings: list[dict], media_root: Path) -> None:
    markets = sorted({listing["market"] for listing in listings})
    catalog = {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "https://www.rentguessr.fun/game",
        "api": API,
        "markets": markets,
        "listings": listings,
    }
    data_path.parent.mkdir(parents=True, exist_ok=True)
    data_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    rows = json.dumps(listings, ensure_ascii=False, indent=2)
    bank_path.parent.mkdir(parents=True, exist_ok=True)
    bank_path.write_text(
        "// Fichier généré par scripts/scrape-rents.py — ne pas éditer à la main.\n"
        "// Source : https://www.rentguessr.fun/game (annonces SeLoger / immobilier.ch / immovlan.be / Rightmove).\n"
        f"export const rentGeneratedAt = {json.dumps(catalog['generatedAt'])}\n"
        f"export const rentMarkets = {json.dumps(markets)}\n"
        f"export const rentListings = {rows}\n",
        encoding="utf-8",
    )
    log(f"Catalogue écrit : {data_path.relative_to(ROOT)} ({len(listings)} annonces)")
    log(f"Banque écrite   : {bank_path.relative_to(ROOT)}")
    prune_orphans(media_root, listings)


def main() -> int:
    parser = argparse.ArgumentParser(description="Importe des annonces de location pour Devine le Loyer.")
    parser.add_argument("--count", type=int, default=0, help="Annonces à conserver par marché (défaut : conserver l'existant, sinon 30).")
    parser.add_argument("--market", default="fr", choices=[*MARKETS, "all"], help="Marché à importer (défaut : fr).")
    parser.add_argument("--photos", type=int, default=4, help="Photos téléchargées par annonce (défaut : 4).")
    parser.add_argument("--attempts", type=int, default=120, help="Nombre maximal d'appels à l'API (défaut : 120).")
    parser.add_argument("--delay", type=float, default=0.35, help="Pause entre deux requêtes, en secondes (défaut : 0.35).")
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA, help="Catalogue JSON de sortie.")
    parser.add_argument("--media", type=Path, default=DEFAULT_MEDIA, help="Dossier des photos.")
    parser.add_argument("--bank", type=Path, default=DEFAULT_BANK, help="Module JS généré.")
    parser.add_argument("--fresh", action="store_true", help="Ignore le catalogue existant et repart de zéro.")
    parser.add_argument("--enrich", action="store_true", help="Complète seulement les villes et régions manquantes, sans importer d'annonces.")
    args = parser.parse_args()

    logging.getLogger().setLevel(logging.WARNING)
    logging.getLogger("scrapling").setLevel(logging.WARNING)

    media_root = args.media.resolve()
    data_path = args.data.resolve()
    bank_path = args.bank.resolve()
    media_root.mkdir(parents=True, exist_ok=True)

    existing: list[dict] = []
    if not args.fresh and data_path.is_file():
        try:
            catalog = json.loads(data_path.read_text(encoding="utf-8"))
            existing = [listing for listing in catalog.get("listings", []) if existing_listing_is_valid(listing, media_root)]
            log(f"Catalogue existant conservé : {len(existing)} annonces valides")
        except (OSError, ValueError) as error:
            log(f"Catalogue existant illisible ({error}), on repart de zéro.")

    selected_markets = list(MARKETS) if args.market == "all" else [args.market]
    targets = {}
    for market_id in selected_markets:
        current = len([listing for listing in existing if listing.get("market") == market_id])
        targets[market_id] = args.count if args.count > 0 else max(30, current)
    all_listings = list(existing)

    if args.enrich:
        selected = [listing for listing in all_listings if listing.get("market") in selected_markets]
        trimmed_existing = [listing for listing in all_listings if listing.get("market") not in selected_markets]
        for market_id in selected_markets:
            trimmed_existing.extend([listing for listing in selected if listing.get("market") == market_id][:targets[market_id]])
        enrich_listings(trimmed_existing, max(0.1, args.delay))
        trimmed_existing.sort(key=lambda listing: (listing["market"], listing["id"]))
        write_catalog(data_path, bank_path, trimmed_existing, media_root)
        log(f"Terminé : {len(trimmed_existing)} annonces géocodées.")
        return 0

    for market_id in selected_markets:
        market = MARKETS[market_id]
        already = [listing for listing in all_listings if listing.get("market") == market_id]
        wanted = targets[market_id]
        need = wanted - len(already)
        if need <= 0:
            log(f"--- {market['label']} : {len(already)} annonce(s) déjà présente(s), rien à importer ---")
            continue
        log(f"--- {market['label']} : {len(already)} annonce(s) déjà présente(s), {need} à importer ---")
        fresh = fetch_new_listings(
            market,
            wanted=need,
            photos=max(1, args.photos),
            attempts=args.attempts,
            delay=max(0.05, args.delay),
            media_root=media_root,
        )
        known = {listing["id"] for listing in all_listings}
        all_listings.extend(listing for listing in fresh if listing["id"] not in known)

    # Complète la ville et la région des nouvelles annonces (et des anciennes incomplètes).
    enrich_listings([listing for listing in all_listings if listing.get("market") in selected_markets], max(0.1, args.delay))

    # --count limite chaque marché sélectionné ; les autres marchés restent intacts.
    trimmed = [listing for listing in all_listings if listing.get("market") not in selected_markets]
    for market_id in selected_markets:
        trimmed.extend([listing for listing in all_listings if listing.get("market") == market_id][:targets[market_id]])
    all_listings = trimmed

    all_listings.sort(key=lambda listing: (listing["market"], listing["id"]))
    write_catalog(data_path, bank_path, all_listings, media_root)
    total_photos = sum(len(listing.get("photos") or []) for listing in all_listings)
    log(f"Terminé : {len(all_listings)} annonces, {total_photos} photos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
