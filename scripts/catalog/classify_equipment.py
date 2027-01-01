from __future__ import annotations
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]

def load(key):
    return json.loads((ROOT / "data" / (key + ".json")).read_text("utf8"))

CATEGORIES = load("rules/categories")
EQUIPMENT_GROUPS = {name: row["id"] for row in CATEGORIES for name in row["sources"]}
EQUIPMENT_GROUPS["Misc"] = None  # Selected modular parts only.
ARCANE = -1


def discover(items: dict, origins: dict, modular_rules: dict | None = None) -> dict[str, int]:
    """Automatically discover equipment and arcanes from native WFCD categories."""
    rules = (modular_rules or load("rules/modular")).get("discovery") or {}
    sirocco_id = rules.get("siroccoId", "")
    exclude_names = set(rules.get("excludeNames") or [])
    exclude_paths = tuple(rules.get("excludePathContains") or [])

    entries: dict[str, int] = {}
    for uid, raw in items.items():
        name, group = raw.get("name"), origins[uid]
        cat = ARCANE if group == "Arcanes" else EQUIPMENT_GROUPS.get(group)
        if not name or (raw.get("excludeFromCodex") and group != "SentinelWeapons"):
            continue
        if group == "Arcanes":
            if not raw.get("levelStats") or (
                raw.get("codexSecret") and not raw.get("wikiaUrl") and not raw.get("drops")
            ):
                continue
        elif group == "Misc":
            if "/OperatorAmplifiers/" in uid and (
                name.endswith(" Prism") or uid.endswith("SentAmpTrainingBarrel")
            ):
                cat = 9
            elif "/HoverboardParts/" in uid and uid.endswith("Deck"):
                cat = 6
            elif "/Barrel" in uid and (
                "/InfKitGun/" in uid or raw.get("type") == "Kitgun Component"
            ):
                cat = 2
            else:
                continue
        elif uid == sirocco_id:
            cat = 9
        elif cat is None or not raw.get("masterable"):
            continue
        elif name in exclude_names or any(p in uid for p in exclude_paths):
            continue
        elif raw.get("type") == "Necramech":
            cat = 6
        elif group == "Pets" and ("/MoaPetParts/" in uid or "/ZanukaPetParts/" in uid):
            cat = 4
        entries[uid] = cat
    return entries


def _matches_rule(x: dict, spec: dict) -> bool:
    if "cat" in spec and x["c"] != spec["cat"]:
        return False
    uid, n, en = x["id"], x["n"], x["en"]
    words = en.split()
    checks: list[bool] = []
    if "ids" in spec:
        checks.append(uid in spec["ids"])
    if "en" in spec:
        checks.append(en in spec["en"])
    if "enPrefix" in spec:
        checks.append(any(en.startswith(p) for p in spec["enPrefix"]))
    if "enSuffix" in spec:
        checks.append(any(en.endswith(s) for s in spec["enSuffix"]))
    if "enWord" in spec:
        checks.append(any(w in words for w in spec["enWord"]))
    if "enWord0" in spec:
        checks.append(bool(words) and words[0] in spec["enWord0"])
    if "zhPrefix" in spec:
        checks.append(any(n.startswith(p) for p in spec["zhPrefix"]))
    if "pathContains" in spec:
        checks.append(any(p in uid for p in spec["pathContains"]))
    return any(checks) if checks else ("cat" in spec)


def apply_modular_rules(equipment: list[dict], items_zh: dict, rules: dict, items: dict, origins: dict) -> None:
    """Apply unified modular / adversary equipment rules from data/rules/modular.json."""
    def options(choice: dict) -> list:
        slot = choice["slot"]
        paths = choice["paths"]
        suffix = choice.get("nameSuffix", "")
        ending = choice.get("idSuffix", "")
        choices = {}
        for uid, raw in items.items():
            if origins[uid] == 'Components' or not any(path in uid for path in paths):
                continue
            if not uid.endswith(ending) or not raw.get("name", "").endswith(suffix):
                continue
            name = items_zh.get(uid, {}).get("name") or raw["name"]
            choices.setdefault(name, uid)
        if not choices:
            raise ValueError(f"No choices for {slot}: {paths}")
        values = [[uid, name] for name, uid in sorted(choices.items())]
        return [choice["key"], 1, slot, values]

    systems = rules.get("systems") or []
    for x in equipment:
        for sys_rule in systems:
            if not _matches_rule(x, sys_rule["match"]):
                continue
            fixed_part = sys_rule.get("fixedPart")
            cats = sys_rule.get("cats")

            if sys_rule.get("wiki") and not x.get("wiki"):
                x["wiki"] = sys_rule["wiki"]
            if cats:
                x["cats"] = list(cats)

            if sys_rule.get("clearParts"):
                x["parts"] = []
            elif fixed_part or sys_rule.get("choiceParts"):
                parts = []
                if fixed_part:
                    parts.append([fixed_part["key"], 1, x["n"]])
                for choice in sys_rule.get("choiceParts") or []:
                    parts.append(options(choice))
                x["parts"] = parts
            break


    for row in equipment:
        if row["id"] in rules.get("prebuilt", []):
            row["parts"] = []
