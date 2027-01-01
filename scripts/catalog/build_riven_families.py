"""Group WFCD weapons and apply Riven-specific compatibility constraints."""
import re


def riven_class_for(fname: str, wtype: str | None) -> str:
    if fname == "Arch-Gun":
        return "archgun"
    if fname == "Melee":
        return "melee"
    if fname in ("Secondary", "Misc"):
        return "pistol"
    if wtype == "Shotgun":
        return "shotgun"
    return "rifle"


def build_families(items, items_zh, origins, modular_rules, rules, exclusions, compatible):
    discovery = modular_rules["discovery"]
    sirocco_id = discovery.get("siroccoId")
    prefixes = rules.get("variantPrefixes") or []
    suffixes = rules.get("variantSuffixes") or []
    pre_re = re.compile("^(?:" + "|".join(re.escape(p) for p in prefixes) + ")", re.IGNORECASE) if prefixes else None
    suf_re = re.compile(r"\s+(?:" + "|".join(re.escape(s) for s in suffixes) + ")$", re.IGNORECASE) if suffixes else None
    separate = {s.lower() for s in (rules.get("separateFamilies") or [])}
    aliases = {k.lower(): v for k, v in (rules.get("familyAliases") or {}).items()}

    def family_name(en_name: str) -> str:
        s = en_name.strip()
        low = s.lower()
        if low in aliases:
            return aliases[low]
        if low in separate:
            return s
        base = suf_re.sub("", s) if suf_re else s
        base = pre_re.sub("", base).strip() if pre_re else base.strip()
        return base or s

    candidates: list[tuple[str, dict, str, str, str]] = []
    for un, item in items.items():
        group = origins[un]
        if un == sirocco_id or not (item.get("omegaAttenuation") or 0) > 0:
            continue
        if group == "Misc":
            if not ("/Barrel" in un and ("/InfKitGun/" in un or item.get("type") == "Kitgun Component")):
                continue
        elif group in ("Primary", "Secondary", "Melee", "Arch-Gun"):
            if item.get("excludeFromCodex") or not item.get("masterable"):
                continue
        elif group != "SentinelWeapons":
            continue
        en_name = (item.get("name") or "").strip()
        if not en_name:
            continue
        if any(p in un for p in discovery.get("excludePathContains", [])):
            continue
        rclass = riven_class_for(group, item.get("type"))
        if un in compatible:
            rclass = compatible[un][0]
        candidates.append((un, item, rclass, en_name, family_name(en_name)))

    # The bayonet uses an independent melee Riven even if WFCD only lists the rifle.
    for base, sibling in rules["pairedWeapons"].items():
        if base in items and not any(c[0] == sibling for c in candidates):
            name = items[base]["name"]
            candidates.append((sibling, items[base], "melee", name, name))

    base_classes = {
        en_name.lower(): rclass
        for _, _, rclass, en_name, fam_en in candidates
        if en_name.lower() == fam_en.lower()
    }

    families: dict[tuple[str, str], dict] = {}
    for un, item, rclass, en_name, fam_en in candidates:
        if un not in compatible:
            rclass = base_classes.get(fam_en.lower(), rclass)
        bow = item.get("type") == "Bow" or "/Bow/" in un and rclass == "rifle"
        zh_entry = items_zh.get(un) if isinstance(items_zh.get(un), dict) else {}
        if un in rules["pairedWeapons"].values() and not zh_entry:
            zh_entry = items_zh.get(item["uniqueName"], {})
        zh_name = (zh_entry.get("name") or "").strip() or en_name

        fam_key = (rclass, fam_en.lower())
        if fam_key not in families:
            fam_slug = re.sub(r"[^a-z0-9]+", "_", fam_en.lower()).strip("_")
            families[fam_key] = {
                "id": f"{rclass}:{fam_slug}",
                "type": rclass,
                "en": fam_en,
                "n": zh_name,
                "variants": [],
            }
        if en_name.lower() == fam_en.lower():
            families[fam_key]["n"] = zh_name

        variant: dict = {
            "id": un,
            "n": zh_name,
            "en": en_name,
        }
        if un in compatible:
            families[fam_key]['profile'] = compatible[un][1]
        if origins.get(un) == "SentinelWeapons":
            variant["sentinel"] = True
        if item.get("type") == "Grimoire" or "Grimoire" in un:
            variant["grimoire"] = True
        if bow:
            variant["bow"] = 1
        if not any(v["id"] == un for v in families[fam_key]["variants"]):
            families[fam_key]["variants"].append(variant)

    fam_list = sorted(families.values(), key=lambda f: (f["type"], f["n"]))
    for fam in fam_list:
        fam["variants"].sort(key=lambda v: (v["en"].lower() != fam["en"].lower(), v["n"]))

    if not fam_list:
        raise RuntimeError("Generated riven families list is empty")

    for fam in fam_list:
        # Restrictions belong to the Riven family, not to the currently equipped skin.
        for variant in fam["variants"]:
            blocked = exclusions.get(variant["id"])
            if blocked:
                fam["blocked"] = blocked
                break
    return fam_list
