"""Build projects.js from assets/manifest.json.

Run from the josh-portfolio folder:  python3 tools/build_projects.py
Edit ORDER / TITLES below to reorder or rename projects.
Asset order and half-width assets come from assets/layout.json (see layout.js).
"""
import json
import re
import subprocess
from pathlib import Path


def image_size(path):
    """Pixel size via macOS sips, so the page can reserve space before images load."""
    if path.suffix.lower() == ".svg":
        head = path.read_text(errors="ignore")[:2000]
        vb = re.search(r'viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"', head)
        return (round(float(vb.group(1))), round(float(vb.group(2)))) if vb else None
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                         capture_output=True, text=True).stdout
    vals = dict(l.split(":") for l in out.splitlines()[1:] if ":" in l)
    try:
        return int(vals["  pixelWidth"]), int(vals["  pixelHeight"])
    except (KeyError, ValueError):
        return None

ROOT = Path(__file__).resolve().parent.parent

# Order as on the original /work page
ORDER = [
    # Rare Days
    "koala", "mark-manson", "lovers-by-shan", "sophia-amoruso", "contrarian-thinking",
    # Studio Mann
    "media-button", "arcteryx-rebird", "tough-love-agency",
    "pure-sunfarms", "6ix-sigma", "edgar-development", "tiktok-athletes-hub",
    "simply-bare", "doctors-manitoba", "table-architecture-collective",
    "museum-house", "fluxwerx-illumination", "seeking-blue-records",
    "integrative-naturopathic",
]
TITLES = {
    "koala": "Koala",
    "mark-manson": "Mark Manson",
    "lovers-by-shan": "Lovers by Shan",
    "sophia-amoruso": "Sophia Amoruso",
    "contrarian-thinking": "Contrarian Thinking",
    "2025-canada-games": "2025 Canada Games",
    "6ix-sigma": "6ix Sigma",
    "arcteryx-rebird": "Arc’teryx ReBird",
    "doctors-manitoba": "Doctors Manitoba",
    "edgar-development": "Edgar Development",
    "fluxwerx-illumination": "Fluxwerx Illumination",
    "integrative-naturopathic": "Integrative Naturopathic",
    "media-button": "Media Button",
    "museum-house": "Museum House",
    "pure-sunfarms": "Pure Sunfarms",
    "seeking-blue-records": "Seeking Blue Records",
    "simply-bare": "Simply Bare Organics",
    "table-architecture-collective": "Table Architecture Collective",
    "tiktok-athletes-hub": "TikTok Athlete’s Hub",
    "tough-love-agency": "Tough Love Agency",
}

# Page background while each project's title is past the middle of the screen:
# a vibrant colour picked from the project's own images
COLORS = {
    "koala": "#d0e359",
    "mark-manson": "#ef6933",
    "lovers-by-shan": "#2a5bb0",
    "sophia-amoruso": "#e05a3a",
    "contrarian-thinking": "#b3241f",
    "media-button": "#d4a72c",
    "arcteryx-rebird": "#dc4440",
    "tough-love-agency": "#d9785a",
    "pure-sunfarms": "#f7c948",
    "6ix-sigma": "#2f82ab",
    "edgar-development": "#d9a24f",
    "tiktok-athletes-hub": "#27d7d8",
    "simply-bare": "#ef9c15",
    "doctors-manitoba": "#5930bb",
    "table-architecture-collective": "#c74010",
    "museum-house": "#c9902e",
    "fluxwerx-illumination": "#0a7fb4",
    "seeking-blue-records": "#d5b550",
    "integrative-naturopathic": "#4a4ab8",
}

# Lines shown beside each project title on the Work page: what it was, then the role.
# Every project uses the placeholder until it has its own entry here.

# Project page details, edited by hand in assets/details.json (year, the work, my focus, the crew,
# description paragraphs). Anything left empty shows a placeholder so the layout reads.
PLACEHOLDER_DETAILS = {
    "year": "2026",
    "caption": "Direction, Design, Build",  # Work page caption, second line (the first is the year)
    "work": ["Branding", "Website", "Product Design"],
    "focus": ["Brand Strategy", "Brand Design", "Website Design"],
    "crew": ["Name (Role)", "Name (Role)"],   # "Our crew:"
    "clients": ["Name", "Name"],              # "Their crew:"
    "description": ["Project description to come."],
}
_details_path = ROOT / "assets/details.json"
DETAILS = json.loads(_details_path.read_text()) if _details_path.exists() else {}
def details_for(slug):
    d = DETAILS.get(slug, {})
    return {k: d.get(k) or v for k, v in PLACEHOLDER_DETAILS.items()}
def caption_for(slug):
    d = details_for(slug)
    return [d["year"], d["caption"]]  # Work page: the year, then what the project was

# "With …" shown at the right of each project head: the agency or studio the work was done with.
# Rare Days projects come from raredays.com; the rest are the agency credited on studio-mann.webflow.io
# (projects with no agency listed there were done directly by Studio Mann).
AGENCY = {
    "koala": "Rare Days", "mark-manson": "Rare Days", "lovers-by-shan": "Rare Days",
    "sophia-amoruso": "Rare Days", "contrarian-thinking": "Rare Days",
    "media-button": "Studio Mann", "6ix-sigma": "Studio Mann",
    "arcteryx-rebird": "Monday Creative",
    "tough-love-agency": "Haut Monde",
    "pure-sunfarms": "Glasfurd & Walker",
    "edgar-development": "Arithmetic Creative",
    "tiktok-athletes-hub": "Akcelo",
    "simply-bare": "Skeleton Crew",
    "doctors-manitoba": "Will Creative",
    "table-architecture-collective": "Skeleton Crew",
    "museum-house": "Blackjet Digital",
    "fluxwerx-illumination": "Goat Digital",
    "seeking-blue-records": "Goat Digital",
    "integrative-naturopathic": "Goat Digital",
}

manifest = json.loads((ROOT / "assets/manifest.json").read_text())
projects = []
for slug in ORDER:
    m = manifest[slug]
    assets = []
    if "assets" in m:
        # Entries with an explicit order (Rare Days pages): keep it, images and videos interleaved
        for a in m["assets"]:
            if a["type"] == "video":
                assets.append({"type": "video", "src": a["url"]})
                continue
            item = {"type": "image", "src": "assets/" + a["file"]}
            size = image_size(ROOT / "assets" / a["file"])
            if size:
                item["w"], item["h"] = size
            assets.append(item)
        projects.append({"slug": slug, "title": TITLES[slug], "color": COLORS[slug], "caption": caption_for(slug), "agency": AGENCY.get(slug, ""), "details": details_for(slug), "assets": assets})
        continue
    # Featured first (video, then image), then the project page's videos and images
    for role in ("featured", "page"):
        assets += [{"type": "video", "src": v["url"]} for v in m["videos"] if v["role"] == role]
        for i in m["images"]:
            if i["role"] != role:
                continue
            a = {"type": "image", "src": "assets/" + i["file"]}
            size = image_size(ROOT / "assets" / i["file"])
            if size:
                a["w"], a["h"] = size
            assets.append(a)
    projects.append({"slug": slug, "title": TITLES[slug], "color": COLORS[slug], "caption": caption_for(slug), "agency": AGENCY.get(slug, ""), "details": details_for(slug), "assets": assets})

# Video pixel sizes (measured once; remote videos can't be sized at build time). With them the
# pages reserve each video's real shape before it loads, so nothing jumps and the page transition
# lands on the right box.
VIDEO_SIZES_FILE = ROOT / "assets/video-sizes.json"
video_sizes = json.loads(VIDEO_SIZES_FILE.read_text()) if VIDEO_SIZES_FILE.exists() else {}
for p in projects:
    for a in p["assets"]:
        if a["type"] == "video" and a["src"] in video_sizes:
            a["w"], a["h"] = video_sizes[a["src"]]
missing = sorted({a["src"] for p in projects for a in p["assets"] if a["type"] == "video" and "w" not in a})
if missing:
    print(f"Note: {len(missing)} video(s) have no size in assets/video-sizes.json:", *missing, sep="\n  ")

# Layout edits made with the layout admin (layout.js) and applied: per project, the asset order
# (by src), which assets are half width, which are hidden, and the page colour. Assets not listed keep their place at the end.
LAYOUT_FILE = ROOT / "assets/layout.json"
layout = json.loads(LAYOUT_FILE.read_text()) if LAYOUT_FILE.exists() else {}
for p in projects:
    lay = layout.get(p["slug"])
    if not lay:
        continue
    rank = {src: i for i, src in enumerate(lay.get("order", []))}
    p["assets"].sort(key=lambda a: rank.get(a["src"], len(rank)))  # stable: unlisted keep their order
    if lay.get("color"):
        p["color"] = lay["color"]  # page colour picked in the layout admin
    half, hidden = set(lay.get("half", [])), set(lay.get("hidden", []))
    for a in p["assets"]:
        if a["src"] in half:
            a["half"] = True
        if a["src"] in hidden:
            a["hidden"] = True  # left out of the pages, but kept so the layout admin can unhide it

out = "// Generated by tools/build_projects.py from assets/manifest.json\nwindow.PROJECTS = " + json.dumps(projects, indent=1, ensure_ascii=False) + ";\n"
(ROOT / "projects.js").write_text(out)
print(f"{len(projects)} projects, {sum(len(p['assets']) for p in projects)} assets -> projects.js")
