"""Local dev server for the portfolio.

Serves the site like `python3 -m http.server`, plus:
  GET  /__notes  -> notes.json (on-canvas notes left with notes.js)
  POST /__notes  -> replaces notes.json with the posted JSON list
  GET/POST /__layout -> assets/layout-draft.json (layout admin edits, waiting to be applied)
Pages are sent with no-cache headers so edits show up on a normal refresh.

Run:  python3 tools/serve.py [port]     (default 8767, localhost only)
"""
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "notes.json"
# JSON files the page tools can read and replace: url -> (file, expected JSON type)
STORES = {
    "/__notes": (NOTES, list),                              # notes.js
    "/__layout": (ROOT / "assets/layout-draft.json", dict),  # layout.js (draft; Claude applies it)
}
MAX_BODY = 2 * 1024 * 1024


class Server(ThreadingHTTPServer):
    # The stdlib default queues only 5 waiting connections and resets the rest, which drops
    # images when a page asks for many at once. Queue plenty and don't block exit on threads.
    request_queue_size = 256
    daemon_threads = True


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Pages, scripts and styles: always fresh, so edits show on a normal refresh.
        # Images under /assets/: cached for a day, so the next page has them instantly (the page
        # transition needs the project page's first image ready the moment it appears).
        cache = "max-age=86400" if self.path.startswith("/assets/") and not self.path.endswith(".json") else "no-cache"
        self.send_header("Cache-Control", cache)
        super().end_headers()

    def _json(self, status, body):
        data = json.dumps(body, indent=2, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        store = STORES.get(self.path.split("?")[0])
        if store:
            path, kind = store
            return self._json(200, json.loads(path.read_text()) if path.exists() else kind())
        return super().do_GET()

    def do_POST(self):
        store = STORES.get(self.path.split("?")[0])
        if not store:
            return self._json(404, {"error": "not found"})
        path, kind = store
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            return self._json(413, {"error": "too large"})
        try:
            data = json.loads(self.rfile.read(length) or b"null")
            if not isinstance(data, kind):
                raise ValueError(f"expected a {kind.__name__}")
        except ValueError as e:
            return self._json(400, {"error": str(e)})
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        return self._json(200, {"saved": len(data)})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8767
    server = Server(("127.0.0.1", port), partial(Handler, directory=str(ROOT)))
    print(f"Serving {ROOT} on http://localhost:{port}  (notes -> {NOTES.name})")
    server.serve_forever()
