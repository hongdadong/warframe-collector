#!/usr/bin/env python3
"""Build Warframe Collector browser data from a combined catalog snapshot."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.sources import sync_wfcd_snapshot as wfcd, equipment_images, public_export
from scripts.catalog.classify_equipment import discover, ARCANE, CATEGORIES, load
from scripts.validate_catalog import validate, verify_bundle, dump
from scripts.catalog.build_arcanes import build_arcanes, ARCANE_TYPE_MAP
from scripts.catalog.build_equipment import build_equipment
from scripts.catalog.build_mod_catalog import build_mods_data, MOD_TYPE_MAP
from scripts.catalog.build_riven_families import build_families

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "assets/data"
ARCHIVE = ROOT / "data/catalog.zip"

def write_and_verify(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.stem}.tmp.js")
    tmp.write_text(content, "utf-8")
    try:
        subprocess.run(["node", "--check", str(tmp)], check=True, capture_output=True, encoding="utf-8")
    except subprocess.CalledProcessError as exc:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"JS syntax check failed for {path.name}: {exc.stderr}") from exc
    tmp.replace(path)


def write_catalog(output: Path, filename: str, **sections) -> None:
    """Keep the browser API unchanged, but emit shared field names only once per table."""
    def compact(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    def encode(value):
        if isinstance(value, list) and value and isinstance(value[0], dict):
            keys = list(dict.fromkeys(k for row in value for k in row))
            rows = ",\n".join(compact([row.get(k) for k in keys]) for row in value)
            return f"table({compact(keys)},[\n{rows}\n])"
        return compact(value)

    lines = [
        "window.WF_DATA = window.WF_DATA || {};",
        "(() => {",
        "function table(keys, rows) { return rows.map(values => {",
        "  const row = {};",
        "  keys.forEach((key, i) => { if (values[i] !== null) row[key] = values[i]; });",
        "  return row;",
        "}); }",
    ]
    for key, value in sections.items():
        if key == "rivens":
            content = "{rules:" + compact(value["rules"]) + ",families:" + encode(value["families"]) + "}"
        else:
            content = encode(value)
        lines.append(f"window.WF_DATA.{key} = {content};")
    lines.append("})();\n")
    write_and_verify(output / filename, "\n".join(lines))


def build_core_data(archive: Path, output: Path) -> dict:
    items_en, items_zh, origins, manifest, plus, images = wfcd.read(archive)
    meta = dict(revision=manifest["wfcd"], exportRevision=manifest["publicExport"],
                gameVersion=manifest["gameVersion"], versionSource="README")
    modular_rules = load("rules/modular")
    arcane_packs = plus['arcane']
    entries = discover(items_en, origins, modular_rules)
    translations = load("overrides/zh-CN")
    overrides = translations["items"]
    for uid, raw in items_en.items():
        if origins[uid] != "Components" or (items_zh.get(uid, {}).get("name") or "").strip():
            continue
        fallback = translations["components"].get(raw.get("name"))
        if fallback:
            items_zh[uid] = {**items_zh.get(uid, {}), "name": fallback}
    redundant = [uid for uid, name in overrides.items() if items_zh.get(uid, {}).get("name") == name]
    for uid, name in overrides.items():
        items_zh[uid] = {**items_zh.get(uid, {}), "name": name}

    equipment_rows, arcane_rows = [], []
    for item_id, cat in entries.items():
        wf = items_en.get(item_id)
        if not wf:
            raise RuntimeError(f"Item uniqueName missing in WFCD: {item_id}")

        en_name = (wf.get("name") or "").strip()
        zh_entry = items_zh.get(item_id) if isinstance(items_zh.get(item_id), dict) else {}
        zh_name = (zh_entry.get("name") or "").strip()
        display_name = zh_name or en_name

        rows = arcane_rows if cat == ARCANE else equipment_rows
        rows.append((item_id, cat, wf, en_name, zh_entry, display_name))

    equipment, dependencies = build_equipment(equipment_rows, items_en, items_zh, origins, entries, modular_rules)
    arcanes = build_arcanes(arcane_rows, arcane_packs)
    summary = {
        "redundant": redundant,
        "untranslated": {x["id"]: x["en"] for x in equipment if not items_zh.get(x["id"], {}).get("name")},
    }

    if not equipment or not arcanes:
        raise RuntimeError("Generated data is empty")

    equipment_images.verify_and_prune(output / "equipment", equipment, images)

    mods = build_mods_data(items_en, items_zh, origins, translations["modTypes"])
    categories = list(dict.fromkeys(row["cat"] for row in mods))
    write_catalog(output, "core-data.js", meta=meta, equipmentCategories={str(c["id"]): c["label"] for c in CATEGORIES}, modCategories=categories, equipment=equipment, arcanes=arcanes)
    write_catalog(output, "mods.js", mods=mods)
    summary['unclassifiedArcanes'] = [r['id'] for r in arcanes if r['id'] not in arcane_packs]
    pending = {uid:raw.get('type') for uid,raw in items_en.items()
               if (origins[uid]=='Mods' and raw.get('type') not in MOD_TYPE_MAP and raw.get('type') not in translations['modTypes']
                   and raw.get('type')!='Focus Way' and 'Riven' not in (raw.get('type') or ''))
               or (origins[uid]=='Arcanes' and raw.get('type') not in ARCANE_TYPE_MAP)
               or (origins[uid] in wfcd.EQUIPMENT_GROUPS and raw.get('masterable') and uid not in entries)}
    if not os.environ.get("WF_SKIP_SIM"):
        dump(ROOT/'dist'/'review.json', dict(summary, pending=pending, dependencies=dependencies))
    rules = load("rules/riven")
    rules['stats'], compatible, blocked = public_export.build_profiles(plus)
    families = build_families(items_en, items_zh, origins, modular_rules, rules, blocked, compatible)
    rules['unconfirmedFamilies'] = [f['en'] for f in families if not any(v['id'] in compatible for v in f['variants'])]
    write_catalog(output, "rivens.js", rivens={"rules": rules, "families": families})
    print(f"Verified {len(dependencies)} prerequisite weapon recipes")
    return meta


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Warframe Collector data from WFCD and Public Export Plus.")
    parser.add_argument("--refresh", action="store_true", help="Refresh the catalog from WFCD and Public Export Plus before building.")
    parser.add_argument("--offline", action="store_true", help="Build offline from cached data/catalog.zip.")
    parser.add_argument("--check", action="store_true", help="Validate build without overwriting assets/data.")
    parser.add_argument("--archive", type=Path, help="Use a custom catalog snapshot instead of data/catalog.zip.")
    parser.add_argument("--check-upstream", action="store_true", help="Check WFCD and Public Export Plus for updates without building.")
    parser.add_argument("--write-baseline", type=Path, help="Optional path to write a compact deployment baseline JSON.")
    args = parser.parse_args()

    if args.check_upstream:
        changed, info = wfcd.has_upstream_update(args.archive or ARCHIVE)
        print(json.dumps(info, ensure_ascii=False))
        sys.exit(0 if changed else 2)

    if args.offline and args.refresh:
        parser.error("choose --offline or --refresh")
    if args.archive and args.refresh:
        parser.error("choose --archive or --refresh")

    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        stage = Path(tmp) / "data"
        shutil.copytree(DATA_DIR / "equipment", stage / "equipment")
        archive = args.archive.resolve() if args.archive else ARCHIVE
        if args.refresh:
            archive = Path(tmp) / ARCHIVE.name
            wfcd.snapshot(archive, image_dir=stage / "equipment", previous=ARCHIVE)
        build_core_data(archive, stage)
        validate(stage, DATA_DIR, baseline_out=args.write_baseline)
        if not args.check:
            publish(stage, archive if args.refresh else None)


def publish(stage: Path, archive: Path | None):
    """Keep the destination directories and their Windows ACLs intact."""
    from filecmp import cmp
    changes = {DATA_DIR / f.relative_to(stage): f for f in stage.rglob("*") if f.is_file()}
    for image in (DATA_DIR / "equipment").glob("*.webp"):
        if image not in changes:
            changes[image] = None
    if archive:
        changes[ARCHIVE] = archive
    backups = {}
    try:
        for dest, source in changes.items():
            if source and dest.exists() and cmp(source, dest, shallow=False):
                continue
            backup = stage.parent / "previous" / dest.relative_to(ROOT)
            if dest.exists():
                backup.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(dest, backup)
            backups[dest] = backup
            if source:
                shutil.copyfile(source, dest)
            else:
                dest.unlink()
    except BaseException:
        for dest, backup in reversed(backups.items()):
            if backup.exists():
                shutil.copyfile(backup, dest)
            else:
                dest.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    try:
        main()
    except Exception as err:
        print(f"Build failed: {err}", file=sys.stderr)
        sys.exit(1)
