"""Resolve equipment, components and mech modules across WFCD categories."""
from collections import Counter

MECH_LABELS = {
    "外壳", "引擎", "武器舱", "机舱", "枪管", "枪机", "枪托",
    "Casing", "Engine", "Pod", "Capsule", "Barrel", "Receiver", "Stock",
}

PART_ORDER = {
    "总图": 0,
    "Blueprint": 0,
    "机体": 1,
    "头部神经光元": 2,
    "系统": 3,
    "机舱": 1,
    "外壳": 2,
    "引擎": 3,
    "武器舱": 4,
}


def extract(uid: str, items: dict, zh: dict, groups: dict, entries: dict):
    """Extract crafting parts & prerequisite equipment directly from native WFCD components."""
    counts = Counter()
    for ref in items[uid].get("components") or []:
        qty = ref.get("itemCount", 1)
        if type(qty) is not int or qty < 1:
            raise ValueError(f"Invalid ingredient count: {ref}")
        counts[ref["uniqueName"]] += qty

    parts: list = []
    required: dict[str, int] = {}
    order = {}
    seen = set()

    for key, qty in counts.items():
        if key in entries:
            required[key] = qty
            parts.append([key, qty, ""])
        elif groups.get(key) == "Components":
            short = (items[key].get("name") or "").strip()
            zh_name = (zh.get(key, {}).get("name") or "").strip()
            slot = "总图" if short == "Blueprint" else (zh_name or short)
            order[key] = PART_ORDER.get(slot, 5) if slot not in seen else 5
            seen.add(slot)
            parts.append([key, qty, zh_name or short, None, items[key].get("imageName") or ""])
        elif "/Resources/Mechs/" in key:
            zh_comp = (zh.get(key, {}).get("name") or "").strip()
            en_comp = (items[key].get("name") or "").strip()
            label = (zh_comp.split(" ")[-1] if zh_comp else en_comp.split(" ")[-1])
            if label in MECH_LABELS:
                order[key] = PART_ORDER.get(label, 5)
                image = items[key].get('imageName') or ''
                parts.append([key, qty, zh_comp or en_comp, None, image if image.startswith("Repaired") else ""])

    parts.sort(key=lambda p: order.get(p[0], 5))
    return parts, required
