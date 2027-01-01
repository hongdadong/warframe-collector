#!/usr/bin/env python3
"""Local companion HTTP server for live warframe.market orders."""

from __future__ import annotations

import re
import time
import urllib.error
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock

HOST = "127.0.0.1"
PORT = 17862
ROOT = Path(__file__).resolve().parents[1]
ASSETS_DIR = ROOT / "assets"

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".json": "application/json; charset=utf-8",
}

rate_lock = Lock()
last_order_ts = 0.0


def proxy_json(url: str, headers: dict[str, str], rate_limit: bool = False) -> bytes:
    global last_order_ts
    if rate_limit:
        with rate_lock:
            wait = last_order_ts + 0.4 - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            last_order_ts = time.monotonic()

    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.read()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.headers.get("Host") != f"{HOST}:{PORT}":
            self.send_error(403)
            return

        path = self.path.split("?", 1)[0]

        if path in ("/", "/index.html"):
            self._send(200, (ROOT / "index.html").read_bytes(), MIME_TYPES[".html"])
            return

        if path.startswith("/assets/"):
            rel = path[len("/assets/") :]
            target = (ASSETS_DIR / rel).resolve()
            if ASSETS_DIR not in target.parents or not target.is_file():
                self.send_error(404)
                return
            mime = MIME_TYPES.get(target.suffix.lower())
            if not mime:
                self.send_error(403)
                return
            self._send(200, target.read_bytes(), mime)
            return

        if re.fullmatch(r"/orders/[a-z0-9_-]+", path):
            sec_site = self.headers.get("Sec-Fetch-Site")
            if sec_site not in (None, "same-origin", "none"):
                self.send_error(403)
                return
            slug = path.rsplit("/", 1)[-1]
            try:
                body = proxy_json(
                    f"https://api.warframe.market/v2/orders/item/{slug}",
                    {
                        "Platform": "pc",
                        "Crossplay": "true",
                        "User-Agent": "WarframeCollector/1.0.0",
                        "Accept": "application/json",
                    },
                    rate_limit=True,
                )
            except urllib.error.HTTPError as err:
                self.send_error(err.code)
                return
            except OSError:
                self.send_error(502)
                return
            self._send(200, body, MIME_TYPES[".json"])
            return

        self.send_error(404)

    def _send(self, code: int, body: bytes, mime: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    with ThreadingHTTPServer((HOST, PORT), Handler) as server:
        url = f"http://{HOST}:{PORT}/"
        print(f"{url}   Ctrl+C 退出")
        webbrowser.open(url)
        server.serve_forever()


if __name__ == "__main__":
    main()
