from __future__ import annotations
import json
import os
from scripts.catalog.classify_equipment import CATEGORIES

CATEGORY_IDS = {row["id"] for row in CATEGORIES}
import subprocess
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]


def dump(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", "utf8")


def load_bundle_js(folder: Path) -> dict:
    script = (
        "const fs=require('fs'),vm=require('vm'),path=require('path');"
        "const s={window:{}};s.window=s;"
        "for(const f of ['core-data.js','mods.js','rivens.js'])"
        "  vm.runInNewContext(fs.readFileSync(path.join(process.argv[1],f),'utf8'),s);"
        "console.log(JSON.stringify(s.window.WF_DATA));"
    )
    out = subprocess.check_output(["node", "-e", script, str(folder)], encoding="utf-8")
    return json.loads(out)


def bundle_baseline(data: dict) -> dict:
    return {
        "equipment": [x["id"] for x in data["equipment"]],
        "arcanes": [x["id"] for x in data["arcanes"]],
        "mods": [x["id"] for x in data["mods"]],
        "rivens": [x["id"] for x in data["rivens"]["families"]],
    }


def verify_bundle(folder: Path, previous: Path, baseline_out: Path | None = None) -> dict:
    current = load_bundle_js(folder)
    cur = bundle_baseline(current)

    baseline_path = os.environ.get("CATALOG_BASELINE")
    if baseline_path and Path(baseline_path).is_file():
        prev = json.loads(Path(baseline_path).read_text("utf8"))
    elif all((previous / name).is_file() for name in ("core-data.js", "mods.js", "rivens.js")):
        prev = bundle_baseline(load_bundle_js(previous))
    else:
        print("First build: no previous catalog to compare.")
        prev = {key: [] for key in cur}

    for key in ("equipment", "arcanes", "mods", "rivens"):
        cur_ids = cur[key]
        prev_ids = prev[key]
        if not cur_ids or len(cur_ids) != len(set(cur_ids)) or any(not i for i in cur_ids):
            raise ValueError(f"Invalid or duplicate IDs in {key}")
        prev_set, cur_set = set(prev_ids), set(cur_ids)
        added = cur_set - prev_set
        removed = sorted(prev_set - cur_set)
        print(f"{key}: {len(cur_ids)} (+{len(added)} / -{len(removed)})")
        if key in ("equipment", "arcanes", "mods") and removed:
            raise ValueError(f"Missing IDs in {key}: {removed[:5]}")

    for x in current["equipment"]:
        if x.get("img") and not (folder / "equipment" / x["img"]).is_file():
            raise ValueError(f"Missing equipment image: {x['n']} ({x['img']})")
        if not x.get("n") or not isinstance(x.get("c"), int) or not (x["c"] in CATEGORY_IDS):
            raise ValueError(f"Invalid equipment record: {x.get('id')}")
        if "cats" in x and (
            not isinstance(x["cats"], list)
            or not x["cats"]
            or any(not isinstance(c, int) or not (c in CATEGORY_IDS) for c in x["cats"])
        ):
            raise ValueError(f"Invalid equipment categories: {x.get('id')}")
        slots = set()
        for p in x["parts"]:
            if (
                not isinstance(p, list)
                or len(p) < 3
                or not isinstance(p[0], str)
                or not p[0]
                or p[0] in slots
                or not isinstance(p[1], int)
                or p[1] <= 0
                or (len(p) > 3 and p[3] is not None and not isinstance(p[3], list))
            ):
                raise ValueError(f"Invalid part record on {x['n']}: {p}")

            slots.add(p[0])

    if baseline_out is not None:
        dump(baseline_out, cur)
    return cur


def validate(folder: Path, previous: Path, baseline_out: Path | None = None) -> None:
    env = {**os.environ, "WF_SKIP_SIM": "1"}
    subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests"], cwd=ROOT, env=env, check=True)
    for test in sorted((ROOT / "tests").glob("*.cjs")):
        subprocess.run(
            ["node", str(test)],
            check=True,
            cwd=ROOT,
            env={**env, "WF_STAGE": str(folder)},
        )
    verify_bundle(folder, previous, baseline_out=baseline_out)

