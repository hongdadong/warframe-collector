from scripts.catalog.catalog_text import clean_stats, slugify

ARCANE_TYPE_MAP = {
    "Warframe Arcane": "战甲赋能",
    "Primary Arcane": "主要武器赋能",
    "Bow Arcane": "主要武器赋能",
    "Shotgun Arcane": "主要武器赋能",
    "Secondary Arcane": "次要武器赋能",
    "Melee Arcane": "近战赋能",
    "Operator Arcane": "指挥官赋能",
    "Amp Arcane": "增幅器赋能",
    "Zaw Arcane": "Zaw 赋能",
    "Kitgun Arcane": "组合枪赋能",
}

ARCANE_TYPE_ORDER = list(dict.fromkeys(ARCANE_TYPE_MAP.values()))


def build_arcanes(rows, arcane_packs):
    arcanes = []
    for item_id, cat, wf, en_name, zh_entry, display_name in rows:
        levels = wf.get("levelStats") or []
        max_rank = len(levels) - 1
        if not 0 <= max_rank <= 10:
            raise ValueError(f"Review arcane rank: {item_id} {max_rank}")
        target_qty = (max_rank + 1) * (max_rank + 2) // 2
        slug = slugify(en_name)
        raw_type = (wf.get("type") or "").strip()
        slot_type = ARCANE_TYPE_MAP.get(raw_type, raw_type or "其他赋能")
        pack = arcane_packs.get(item_id, "")

        zh_levels = zh_entry.get("levelStats") or []
        max_stats = (
            (zh_levels[-1].get("stats") if zh_levels else None)
            or (levels[-1].get("stats") if levels else None)
            or []
        )
        fx = clean_stats(max_stats)

        arcanes.append({
            "id": item_id,
            "n": display_name,
            "en": en_name,
            "type": slot_type,
            "pack": pack,
            "rank": max_rank,
            "t": target_qty,
            "s": slug,
            "wiki": wf.get("wikiaUrl") or "",
            "fx": fx,
        })
    # Sort arcanes by native slot type order while keeping intra-group order deterministic
    type_rank = {p: i for i, p in enumerate(ARCANE_TYPE_ORDER)}
    arcanes.sort(key=lambda x: (type_rank.get(x["type"], len(type_rank)), x["type"], x["en"]))

    return arcanes
