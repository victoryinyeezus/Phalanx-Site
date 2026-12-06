#!/usr/bin/env python3
"""POST every sitemap URL to IndexNow. Exits 0 even on IndexNow errors so
deploy workflows stay green when Bing/IndexNow is down."""
from __future__ import annotations

import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
HOST = "inboxocd.com"
ENDPOINT = "https://api.indexnow.org/indexnow"
KEY_RE = re.compile(r"^[0-9a-f]{32}$")


def find_key() -> tuple[str, pathlib.Path]:
    keys = sorted(
        p for p in ROOT.glob("*.txt")
        if KEY_RE.match(p.stem) and p.read_text(encoding="utf-8").strip() == p.stem
    )
    if not keys:
        raise SystemExit("no IndexNow key file (<32-hex>.txt) at site root")
    return keys[0].stem, keys[0]


def sitemap_urls() -> list[str]:
    text = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    urls = re.findall(r"<loc>(https://inboxocd\.com[^<]*)</loc>", text)
    if not urls:
        raise SystemExit("sitemap.xml has no https://inboxocd.com URLs")
    return urls


def main() -> int:
    try:
        key, key_path = find_key()
        urls = sitemap_urls()
        body = json.dumps({
            "host": HOST,
            "key": key,
            "keyLocation": f"https://{HOST}/{key_path.name}",
            "urlList": urls,
        }).encode("utf-8")
        req = urllib.request.Request(
            ENDPOINT,
            data=body,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            print("IndexNow", resp.status, len(urls), "urls")
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError) as err:
        print("IndexNow request failed (ignored):", err, file=sys.stderr)
        return 0
    except SystemExit as err:
        print("IndexNow skipped (ignored):", err, file=sys.stderr)
        return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
