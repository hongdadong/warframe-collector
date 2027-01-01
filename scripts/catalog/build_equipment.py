from scripts.catalog import resolve_recipe_parts
from scripts.catalog.catalog_text import slugify
from scripts.catalog.classify_equipment import apply_modular_rules


def derive_market_slug(wf: dict, cat: int, items_en: dict, origins: dict) -> str:
    """Derive warframe.market slug automatically from WFCD attributes."""
    name = (wf.get("name") or "").strip()
    if not name:
        return ""
    if cat == 0 and not name.endswith(" Prime"):
        return ""
    base = slugify(name)
    comps = [
        c
        for c in (wf.get("components") or [])
        if origins.get(c["uniqueName"]) == "Components"
    ]
    comp_tradable = any(
        items_en.get(c["uniqueName"], {}).get("tradable") for c in comps
    )
    if name.endswith(" Prime") and comps:
        return base + "_set"
    if comp_tradable and len(comps) > 1:
        return base + "_set"
    if wf.get("tradable"):
        return base + "_set" if len(comps) > 1 else base
    return ""


def build_equipment(rows, items_en, items_zh, origins, entries, modular_rules):
    equipment = []
    dependencies = {}
    for item_id, cat, wf, en_name, zh_entry, display_name in rows:
        parts, required = resolve_recipe_parts.extract(item_id, items_en, items_zh, origins, entries)
        if required:
            dependencies[item_id] = required

        equipment.append({
            "id": item_id,
            "c": cat,
            "n": display_name,
            "en": en_name,
            "s": derive_market_slug(wf, cat, items_en, origins),
            "img": wf.get("imageName") or "",
            "wiki": wf.get("wikiaUrl") or "",
            "parts": parts,
        })

    if not any(row["parts"] for row in equipment):
        raise ValueError("No equipment crafting recipes extracted")

    apply_modular_rules(equipment, items_zh, modular_rules, items_en, origins)
    # Bind prerequisite equipment display labels & verify none were lost
    by_id = {row["id"]: row for row in equipment}
    for uid, required in dependencies.items():
        row = by_id[uid]
        for key, count in required.items():
            part = next((p for p in row["parts"] if p[:2] == [key, count]), None)
            if part is None:
                raise ValueError(f"Lost weapon ingredient: {uid} {key}")
            part[2] = by_id[key]["n"]

    return equipment, dependencies
