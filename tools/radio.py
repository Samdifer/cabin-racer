"""Makes the radio: the song files in radio/ and their list in assets/radio.json, for tools/pack.ts.

Usage: python3 tools/radio.py FOLDER ...
Each FOLDER holds Epidemic Sound downloads (ES_*.mp3, or a folder per song; stems are left out).
To add a song, download it, put its title under a station below, run this and pack again.
Songs that are in radio/ already are kept, so their downloads may be gone. Requires ffmpeg.
"""
import html
import json
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
# Titles as Epidemic Sound writes them, without "(Instrumental Version)".
STATIONS = {
    "Rock": ["Tidal Wave", "Never Say Never (Don't You Stop)", "Divergent", "Warzone", "Grit and Gravel"],
    "Country": ["Flower Country", "The Curveball", "Walk the Floor and Think of You", "Blurred Vision", "Mud Slingin"],
    "Surf": ["Surfing Astray", "Inferno", "Under the Surface"],
    "Dance": ["Crevasse", "Did It Again", "Go", "Go On"],
    "Synthwave": ["Helium Drive", "Midnight Rider", "Neon Flash"],
    "Hip hop": ["DOOMSDAY", "Still Buggin", "Oak City", "Strike Back"],
    "Funk": ["Swindler's Groove", "Outlaw Funk", "Rocket Funk"],
    "Big screen": ["Entering the Field", "Flying to the Summit", "New Adventures!", "In the Hall of the Mountain King"],
    "Christmas": ["Runaway Sleigh Ride", "I Want a Glamrock Christmas", "That's Christmas To Me", "Christmas Evening Chores"],
    "Fireside": ["Noonvale", "Wyoming Waltz", "Snowfi", "Phases", "Woke Up in Vienna"],
}
LOUDNESS = -17  # LUFS, as loud as the score in assets/recordings.json


def run(*args):
    return subprocess.run(args, capture_output=True, text=True, check=True)


def slug(title):
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"['\u2019\\]", "", title.lower())).strip("-")


def short(title):
    """The name of the song: no version in brackets, and only the last part of a classical title."""
    title = re.sub(r"\s*\((Instrumental|Clean) Version\)", "", title)
    return title.rsplit(", ", 1)[-1] if "Suite No." in title else title


found = {}
for folder in map(Path, sys.argv[1:]):
    for file in sorted([*folder.glob("ES_*.mp3"), *folder.glob("ES_*/ES_*.mp3")]):
        if " STEMS " in file.name:
            continue
        tags = json.loads(run("ffprobe", "-v", "error", "-show_entries", "format_tags", "-of", "json", str(file)).stdout)["format"].get("tags", {})
        if tags.get("title"):
            found.setdefault(slug(short(html.unescape(tags["title"]))), (file, html.unescape(tags.get("artist", "") or file.stem.rsplit(" - ", 1)[-1]).replace("; ", ", ")))

(root / "radio").mkdir(exist_ok=True)
listing = root / "assets/radio.json"
before = {s["id"]: s for s in json.loads(listing.read_text())} if listing.exists() else {}
songs, missing = [], []
for station, titles in STATIONS.items():
    for title in titles:
        song, artist = found.get(slug(title), (None, ""))
        out = root / "radio" / f"{slug(title)}.m4a"
        if not out.exists() and song:
            loud = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", run("ffmpeg", "-hide_banner", "-i", str(song), "-af", "ebur128", "-f", "null", "-").stderr)[-1])
            part = out.with_suffix(".part")
            run("ffmpeg", "-v", "error", "-y", "-i", str(song), "-map", "0:a", "-map_metadata", "-1", "-map_chapters", "-1", "-af", f"volume={LOUDNESS - loud:.2f}dB,alimiter=limit=0.9:level=false", "-ar", "44100", "-c:a", "aac_at" if sys.platform == "darwin" else "aac", "-b:a", "112k", "-movflags", "+faststart", "-f", "ipod", str(part))
            part.rename(out)
            print(f"{title}: {loud} LUFS, now {out.stat().st_size / 1e6:.1f} MB", flush=True)
        if not out.exists():
            missing.append(title)
            continue
        songs.append({"id": slug(title), "title": title, "artist": artist or before[slug(title)]["artist"], "station": station})
listing.write_text(json.dumps(songs, ensure_ascii=False, indent=1) + "\n")
print(len(songs), "songs,", round(sum(f.stat().st_size for f in (root / "radio").glob("*.m4a")) / 1e6), "MB. Missing:", ", ".join(missing) or "none")
