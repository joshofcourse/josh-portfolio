"""Apply the layout admin's draft: merge assets/layout-draft.json into assets/layout.json,
clear the draft, and rebuild projects.js.

Run:  python3 tools/apply_layout.py            (all drafted projects)
      python3 tools/apply_layout.py koala      (only the projects named)
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DRAFT = ROOT / "assets/layout-draft.json"
LAYOUT = ROOT / "assets/layout.json"

draft = json.loads(DRAFT.read_text()) if DRAFT.exists() else {}
layout = json.loads(LAYOUT.read_text()) if LAYOUT.exists() else {}
only = set(sys.argv[1:])

applied = []
for slug, entry in list(draft.items()):
    if only and slug not in only:
        continue
    layout[slug] = {"order": entry["order"], "half": entry["half"], "hidden": entry.get("hidden", [])}
    if entry.get("color"):
        layout[slug]["color"] = entry["color"]  # the page colour set in the layout admin
    del draft[slug]
    applied.append(f'{entry.get("title", slug)} ({len(entry["half"])} half width, {len(entry.get("hidden", []))} hidden)')

LAYOUT.write_text(json.dumps(layout, indent=2, ensure_ascii=False) + "\n")
DRAFT.write_text(json.dumps(draft, indent=2, ensure_ascii=False) + "\n")
print("Applied:", ", ".join(applied) if applied else "nothing (no draft)")
subprocess.run([sys.executable, str(ROOT / "tools/build_projects.py")], check=True)
