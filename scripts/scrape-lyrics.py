#!/usr/bin/env python3
"""Recale les chansons de « N'oubliez pas les paroles » avec Scrapling.

Pour chaque entrée de shared/questions/lyrics-prompts.json :
  1. paroles synchronisées (time codes) via LRCLIB ;
  2. vidéo YouTube dont la durée colle à la piste (donc même time code), trouvée en scrappant la recherche YouTube ;
  3. recalage fin avec les sous-titres YouTube quand ils sont disponibles ;
  4. extrait de 5 s qui se termine pile au passage à compléter.

Usage : py scripts/scrape-lyrics.py   (ou npm run lyrics:scrape)
"""
import json
import logging
import re
import sys
import time
import unicodedata
import urllib.parse
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

try:
    from scrapling.fetchers import Fetcher
except ImportError:
    print('Scrapling est introuvable : py -m pip install "scrapling[fetchers]==0.4.8"', file=sys.stderr)
    sys.exit(1)

logging.getLogger("scrapling").setLevel(logging.WARNING)

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "shared" / "questions" / "lyrics-prompts.json"
CLIP_SECONDS = 5
BAD_TITLE = re.compile(r"live|cover|remix|karaok|instrumental|slowed|sped|speed|nightcore|reaction|8d|acoustic|piano|tutorial|concert", re.I)


def norm(text):
    text = unicodedata.normalize("NFD", str(text).lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", text)


def get(url, tries=2):
    for _ in range(tries):
        try:
            r = Fetcher.get(url, timeout=25, stealthy_headers=True)
            if r.status == 200:
                return r.body.decode("utf-8", "ignore")
        except Exception:
            time.sleep(1)
    return ""


def lrclib(artist, title):
    q = urllib.parse.urlencode({"track_name": title, "artist_name": artist})
    raw = get("https://lrclib.net/api/search?" + q)
    if not raw:
        raw = get("https://lrclib.net/api/search?" + urllib.parse.urlencode({"q": f"{title} {artist}"}))
    try:
        items = json.loads(raw)
    except Exception:
        return None
    items = [i for i in items if i.get("syncedLyrics") and 90 <= (i.get("duration") or 0) <= 480]
    return items[0] if items else None


def parse_lrc(text):
    lines = []
    for row in text.splitlines():
        m = re.match(r"\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)", row)
        if m and m.group(3).strip():
            lines.append((int(m.group(1)) * 60 + float(m.group(2)), m.group(3).strip()))
    return lines


def locate(lines, before):
    """Retourne (index de ligne, nb de mots de la ligne déjà chantés) à la fin de `before`."""
    want = [norm(w) for w in before.split() if norm(w)][-5:]
    if len(want) < 2:
        return None
    best = None
    for i, (_, text) in enumerate(lines):
        toks = [norm(w) for w in text.split()]
        for end in range(len(toks), 0, -1):
            window = toks[max(0, end - len(want)):end]
            tail = want[-len(window):]
            hits = sum(1 for a, b in zip(window, tail) if a == b or (len(a) > 3 and (a in b or b in a)))
            score = hits / len(want)
            if hits >= min(len(want), len(window)) - 1 and score >= 0.6 and (best is None or score > best[0]):
                best = (score, i, end)
    return (best[1], best[2]) if best else None


def yt_initial(html, name):
    m = re.search(name + r"\s*=\s*(\{.*?\});(?:</script>|var )", html, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except Exception:
        return None


def walk(node, key):
    if isinstance(node, dict):
        if key in node:
            yield node[key]
        for v in node.values():
            yield from walk(v, key)
    elif isinstance(node, list):
        for v in node:
            yield from walk(v, key)


def parse_dur(text):
    parts = [int(p) for p in text.split(":") if p.isdigit()]
    s = 0
    for p in parts:
        s = s * 60 + p
    return s


def yt_search(query):
    html = get("https://www.youtube.com/results?hl=fr&search_query=" + urllib.parse.quote(query))
    data = yt_initial(html, "var ytInitialData")
    out = []
    if not data:
        return out
    for v in walk(data, "videoRenderer"):
        try:
            title = "".join(r["text"] for r in v["title"]["runs"])
            dur = parse_dur(v["lengthText"]["simpleText"])
            out.append({"id": v["videoId"], "title": title, "dur": dur, "owner": "".join(r["text"] for r in v.get("ownerText", {}).get("runs", []))})
        except Exception:
            continue
    return out


def pick_video(artist, title, duration):
    cands = []
    for q in (f"{artist} {title} audio", f"{artist} {title} clip officiel"):
        cands += yt_search(q)
    seen, uniq = set(), []
    for c in cands:
        if c["id"] not in seen and not BAD_TITLE.search(c["title"]) and c["dur"] > 0:
            seen.add(c["id"])
            uniq.append(c)
    want_title = norm(re.sub(r"\(.*?\)", "", title))
    want_artist = [norm(w) for w in re.split(r"[ &,]+", artist) if len(norm(w)) > 3]
    good = []
    for c in uniq:
        blob = norm(c["title"] + c["owner"])
        if want_title and want_title[:12] not in blob:
            continue
        if abs(c["dur"] - duration) > 4:
            continue
        a_hit = any(w in blob for w in want_artist) if want_artist else True
        good.append((0 if a_hit else 1, 0 if re.search(r"audio|lyrics|paroles|topic", c["title"] + c["owner"], re.I) else 1, abs(c["dur"] - duration), c))
    good.sort(key=lambda g: g[:3])
    return good[0][3] if good else None


def yt_captions(video_id):
    html = get(f"https://www.youtube.com/watch?v={video_id}&hl=fr")
    data = yt_initial(html, "var ytInitialPlayerResponse")
    if not data:
        return []
    tracks = next(walk(data, "captionTracks"), [])
    if not tracks:
        return []
    track = next((t for t in tracks if t.get("languageCode", "").startswith(("fr", "en"))), tracks[0])
    raw = get(track["baseUrl"] + "&fmt=json3")
    try:
        events = json.loads(raw).get("events", [])
    except Exception:
        return []
    out = []
    for e in events:
        txt = "".join(s.get("utf8", "") for s in e.get("segs", []) or []).replace("\n", " ").strip()
        if txt:
            out.append((e["tStartMs"] / 1000, txt))
    return out


def caption_offset(captions, lines, idx):
    """Décalage (s) entre le time code YouTube réel et celui de LRCLIB pour la ligne idx."""
    words = [norm(w) for w in lines[idx][1].split() if len(norm(w)) > 2][:4]
    if len(words) < 2:
        return None
    for t, txt in captions:
        n = norm(txt)
        if sum(1 for w in words if w in n) >= min(3, len(words)):
            off = t - lines[idx][0]
            return off if abs(off) < 40 else None
    return None


def main():
    songs = json.loads(FILE.read_text(encoding="utf-8"))
    report = []
    for s in songs:
        tag = f"{s['artist']} — {s['title']}"
        track = lrclib(s["artist"], s["title"])
        if not track:
            report.append(f"[PAROLES ?] {tag} : introuvable sur LRCLIB, entrée conservée")
            continue
        lines = parse_lrc(track["syncedLyrics"])
        loc = locate(lines, s["before"])
        fallback = False
        if not loc:
            # le 'before' mémorisé ne colle pas : on prend une ligne répétée (refrain) et on coupe en son milieu
            counts = {}
            for k, (_, tx) in enumerate(lines):
                counts.setdefault(norm(tx), []).append(k)
            rep_idx = [v[0] for v in counts.values() if len(v) >= 2 and len(lines[v[0]][1].split()) >= 5 and v[0] >= 1]
            if not rep_idx:
                report.append(f"[CUT ?] {tag} : pas de refrain exploitable, entrée conservée")
                continue
            i = min(rep_idx)
            end = max(2, len(lines[i][1].split()) // 2)
            fallback = True
        else:
            i, end = loc
        toks = lines[i][1].split()
        t0 = lines[i][0]
        nxt = lines[i + 1][0] if i + 1 < len(lines) else t0 + 5
        span = min(nxt - t0, 5.0)
        rest = toks[end:]
        if rest:
            stop = t0 + span * end / len(toks)
            answer_toks = rest[:]
            j = i + 1
            while len(answer_toks) < 2 and j < len(lines):
                answer_toks += lines[j][1].split()
                j += 1
        else:
            stop = nxt - 0.15
            answer_toks = lines[i + 1][1].split() if i + 1 < len(lines) else []
        if not answer_toks:
            report.append(f"[FIN ?] {tag} : rien après le cut, entrée conservée")
            continue
        before_toks = (lines[i - 1][1].split() if i > 0 and end <= 4 else []) + toks[:end]
        before = " ".join(before_toks[-12:]) + "..."
        answer = " ".join(answer_toks[:10])

        video = pick_video(s["artist"], s["title"], track["duration"])
        if not video:
            s.update({"before": before, "answer": answer})
            s.pop("url", None)
            s.pop("stop", None)
            report.append(f"[TEXTE] {tag} : paroles OK, aucune vidéo à la bonne durée (texte seul)")
            continue
        off, how = 0.0, "durée"
        if abs(video["dur"] - track["duration"]) > 4:
            how = f"durée ±{abs(video['dur'] - track['duration']):.0f}s (à vérifier)"
        caps = yt_captions(video["id"])
        if caps:
            o = caption_offset(caps, lines, i)
            if o is not None:
                off, how = o, "sous-titres YouTube"
        stop_yt = max(CLIP_SECONDS, stop + off)
        start_yt = max(0, int(round(stop_yt - CLIP_SECONDS)))
        s.update({
            "before": before,
            "answer": answer,
            "url": f"https://www.youtube.com/watch?v={video['id']}&t={start_yt}",
            "stop": int(round(stop_yt)),
        })
        s.pop("genre", None)
        s.pop("videoId", None)
        s.pop("videoTitle", None)
        s.pop("id", None)
        report.append(f"[OK{'*' if fallback else ''}] {tag} → {video['title'][:50]} | {start_yt}-{int(round(stop_yt))}s ({how}) | « …{before[-35:]} » → « {answer[:35]} »")
        time.sleep(0.4)
    lines_out = ["  " + json.dumps(s, ensure_ascii=False) for s in songs]
    FILE.write_text("[\n" + ",\n".join(lines_out) + "\n]\n", encoding="utf-8")
    print("\n".join(report))
    print(f"\n{sum(r.startswith('[OK') for r in report)}/{len(songs)} recalées")


if __name__ == "__main__":
    main()

