"""Select collectible MODs, classify and deduplicate native records."""
from scripts.catalog.catalog_text import clean_stats, slugify

MOD_CATEGORIES = [
    "战甲", "光环", "主要武器", "霰弹枪", "次要武器", "近战", "架势",
    "同伴", "曲翼", "曲翼枪械", "曲翼近战", "殁世机甲", "悬浮板", "灭骸之刃", "航道星舰",
]

MOD_TYPE_MAP = {
    "Warframe Mod": "战甲",
    "Primary Mod": "主要武器",
    "Shotgun Mod": "霰弹枪",
    "Secondary Mod": "次要武器",
    "Melee Mod": "近战",
    "Stance Mod": "架势",
    "Companion Mod": "同伴",
    "Posture Mod": "同伴",
    "Archwing Mod": "曲翼",
    "Arch-Gun Mod": "曲翼枪械",
    "Arch-Melee Mod": "曲翼近战",
    "Necramech Mod": "殁世机甲",
    "K-Drive Mod": "悬浮板",
    "Parazon Mod": "灭骸之刃",
    "Plexus Mod": "航道星舰",
    "Railjack Mod": "航道星舰",
    "Peculiar Mod": "战甲",
}

def build_mods_data(
    items: dict,
    items_zh: dict,
    origins: dict,
    type_names: dict,
) -> list:
    raw_mods = (x for k, x in items.items() if origins[k] == "Mods")
    best: dict[tuple[str, str], tuple[tuple[int, int, int], str, dict]] = {}
    for m in raw_mods:
        mtype = m.get("type") or ""
        # Allow new ranked MOD types without importing set metadata or transmutation cores.
        if "Riven" in mtype or (mtype not in MOD_TYPE_MAP and not (
            mtype.endswith(" Mod") and m.get("levelStats") and m.get("fusionLimit") is not None
        )):
            continue
        un = m.get("uniqueName") or ""
        en_name = (m.get("name") or "").strip()
        if (
            not un
            or not en_name
            or "/Beginner/" in un
            or "/PvPMods/" in un
            or "PvPAugment" in un
            or "Flawed" in en_name
            or m.get("excludeFromCodex")
        ):
            continue
        if not m.get("levelStats") and not m.get("description"):
            continue
        cat = (
            "光环"
            if (mtype == "Warframe Mod" and (m.get("baseDrain") or 0) < 0)
            else MOD_TYPE_MAP.get(mtype, type_names.get(mtype, mtype))
        )
        key = (cat, en_name.lower())
        score = (
            1 if m.get("tradable") else 0,
            int(m.get("fusionLimit") or 0),
            len(m.get("drops") or []),
        )
        prev = best.get(key)
        if not prev or score > prev[0]:
            best[key] = (score, cat, m)

    cat_rank = {c: i for i, c in enumerate(MOD_CATEGORIES)}
    out: list[dict] = []
    seen_ids: set[str] = set()

    for _, cat, m in sorted(
        best.values(), key=lambda item: (cat_rank.get(item[1], 99), item[1], item[2].get("name", ""))
    ):
        un = m["uniqueName"]
        if un in seen_ids:
            continue
        seen_ids.add(un)

        en_name = m["name"].strip()
        slug = slugify(en_name) if m.get("tradable") else ""
        zh_entry = items_zh.get(un) if isinstance(items_zh.get(un), dict) else {}
        zh_name = ((zh_entry.get("name") or "").strip() or en_name)

        zh_levels = zh_entry.get("levelStats") or []
        en_levels = m.get("levelStats") or []
        max_stats = (
            (zh_levels[-1].get("stats") if zh_levels else None)
            or (en_levels[-1].get("stats") if en_levels else None)
            or []
        )
        description = zh_entry.get("description") or m.get("description") or ""
        fx = clean_stats(max_stats) or clean_stats(description)

        out.append({
            "id": un,
            "cat": cat,
            "n": zh_name,
            "en": en_name,
            "pol": (m.get("polarity") or "").lower(),
            "rar": (m.get("rarity") or "common").lower(),
            "rank": int(m.get("fusionLimit") or 0),
            "s": slug,
            "wiki": m.get("wikiaUrl") or "",
            "fx": fx,
        })

    if not out:
        raise RuntimeError("Generated mods list is empty")

    return out
