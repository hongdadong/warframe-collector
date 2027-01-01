"""Build a catalog snapshot pinned to one commit per upstream source."""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import time
import urllib.error
import urllib.request
from scripts.catalog import classify_equipment
from scripts.sources import equipment_images, public_export
from urllib.parse import quote
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

EQUIPMENT_GROUPS = list(classify_equipment.EQUIPMENT_GROUPS)
GROUPS = [*EQUIPMENT_GROUPS, "Arcanes", "Mods", "Components", "Resources"]
REPO = "https://github.com/WFCD/warframe-items.git"
ROOT = "https://raw.githubusercontent.com/WFCD/warframe-items/"
TREE_API = "https://api.github.com/repos/WFCD/warframe-items/git/trees/"
USER_AGENT = "WarframeCollector/1.0.0"

def download(url: str, retries: int = 3) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code not in (429, 500, 502, 503, 504) or attempt + 1 == retries:
                raise
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            last_err = err
            if attempt + 1 == retries:
                raise
        time.sleep(1.5 * (attempt + 1))
    raise last_err or RuntimeError(f"Download failed: {url}")


def latest_revision() -> str:
    ref = subprocess.check_output(
        ["git", "ls-remote", REPO, "refs/heads/master"], text=True
    ).split()[0]
    if not re.fullmatch(r"[a-f0-9]{40}", ref):
        raise ValueError(f"Invalid WFCD commit: {ref}")
    return ref


def fetch_image_shas(ref: str, fetch) -> dict[str, str]:
    """Fetch upstream blob SHAs for data/img in one request to detect modified images."""
    try:
        raw = fetch(f"{TREE_API}{ref}:data/img")
        tree = json.loads(raw).get("tree") or []
        return {
            entry["path"]: entry["sha"]
            for entry in tree
            if entry.get("type") == "blob" and entry.get("path") and entry.get("sha")
        }
    except Exception:
        return {}


def snapshot(path: Path, *, image_dir: Path, previous: Path | None = None) -> None:
    ref = latest_revision()
    pack(path, ref, download, image_dir=image_dir, previous=previous)


def game_info(readme):
    match = re.search(r'warframe_update-(\d+(?:\.\d+)+)-', readme)
    if match:
        return {"version": match[1], "source": "README"}
    raise ValueError("Cannot read warframe_update version from WFCD README.md")


def referenced_images(raw_groups):
    items, origins = {}, {}
    for group in EQUIPMENT_GROUPS:
        for row in json.loads(raw_groups[group]):
            uid = row['uniqueName']
            items[uid], origins[uid] = row, group
    ids = classify_equipment.discover(items, origins)
    names = {items[k]['imageName'] for k in ids if items[k].get('imageName')}
    refs = {c['uniqueName'] for k in ids for c in items[k].get('components') or []}
    names.update(c['imageName'] for c in json.loads(raw_groups['Components'])
                 if c['uniqueName'] in refs and c.get('imageName') not in (None, '', 'GenericComponent.png'))
    names.update(c['imageName'] for c in json.loads(raw_groups['Resources'])
                 if c['uniqueName'] in refs and '/Resources/Mechs/' in c['uniqueName']
                 and c.get('imageName', '').startswith('Repaired'))
    return names


def pack(path: Path, ref: str, fetch, *, image_dir: Path, previous: Path | None = None) -> None:
    raw_groups = {
        name: fetch(ROOT + ref + "/data/json/" + name + ".json")
        for name in GROUPS
    }
    zh_raw = fetch(ROOT + ref + "/data/json/i18n/zh.json")

    version = game_info(fetch(ROOT + ref + "/README.md").decode())["version"]
    needed = referenced_images(raw_groups)
    remote = fetch_image_shas(ref, fetch)
    out_shas = {name:remote[name] for name in needed if name in remote}
    old_images, old_shas, digests = {}, {}, {}
    if previous and previous.is_file():
        with ZipFile(previous) as old:
            if "images/webp_sha256.json" in old.namelist():
                digests = json.loads(old.read("images/webp_sha256.json"))
                old_shas = json.loads(old.read("images/img_shas.json"))
                old_images = {f.name:f.read_bytes() for f in image_dir.glob('*.webp')}
    def image(name):
        return fetch(ROOT + ref + "/data/img/" + quote(name))
    bundled_imgs = equipment_images.prepare(needed, out_shas, image, old_images, old_shas, digests)
    digests = {key:hashlib.sha256(raw).hexdigest() for key,raw in bundled_imgs.items()}

    plus = public_export.snapshot(public_export.latest_revision(fetch), fetch)
    with ZipFile(path, "w", ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(dict(wfcd=ref, publicExport=plus.pop("revision"), gameVersion=version)))
        z.writestr('public-export/catalog.json', json.dumps(plus, ensure_ascii=False, separators=(',',':')))
        for name, raw in raw_groups.items():
            z.writestr("wfcd/" + name + ".json", raw)
        z.writestr("wfcd/i18n/zh.json", zh_raw)
        z.writestr("images/img_shas.json", json.dumps(out_shas, sort_keys=True))
        z.writestr("images/webp_sha256.json", json.dumps(digests,sort_keys=True))
    image_dir.mkdir(exist_ok=True, parents=True)
    for name, raw in bundled_imgs.items():
        (image_dir / name).write_bytes(raw)


def has_upstream_update(archive: Path) -> tuple[bool, dict]:
    """Compare both upstream revisions with the catalog manifest."""
    remote_rev = latest_revision()
    manifest = {}
    if archive.exists():
        with ZipFile(archive) as z:
            manifest = json.loads(z.read("manifest.json"))
    local_rev = manifest.get("wfcd", "")
    local_plus = manifest.get("publicExport", "")
    remote_plus = public_export.latest_revision(download)
    changed = remote_rev != local_rev or remote_plus != local_plus
    return changed, {
        "localRevision": local_rev,
        "remoteRevision": remote_rev,
        "exportRevision": remote_plus, "localExportRevision": local_plus,
        "updated": changed,
    }


def read(path: Path):
    items, groups = {}, {}
    with ZipFile(path) as z:
        for group in GROUPS:
            rows = json.loads(z.read("wfcd/" + group + ".json"))
            if not rows:
                raise ValueError("Empty WFCD group: " + group)
            for row in rows:
                uid = row["uniqueName"]
                items[uid], groups[uid] = row, group
        zh = json.loads(z.read("wfcd/i18n/zh.json"))
        manifest = json.loads(z.read("manifest.json"))
        plus = json.loads(z.read("public-export/catalog.json"))
        images = json.loads(z.read("images/webp_sha256.json"))
    return items, zh, groups, manifest, plus, images
