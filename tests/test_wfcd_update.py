"""Acceptance test (Section 7): simulate a full WFCD game update with zero code/config edits."""
from __future__ import annotations

import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
BASE_ARCHIVE = ROOT / "data/catalog.zip"


def make_tiny_png() -> bytes:
    """Create a valid minimal 1x1 PNG binary for simulated new equipment texture."""
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
    idat = zlib.compress(b"\x00\x20\x60\xa0")
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


from scripts.validate_catalog import load_bundle_js as load_bundle


@unittest.skipIf(os.environ.get("WF_SKIP_SIM") == "1", "Avoid nested simulation during build validation")
class SimulatedWfcdUpdate(unittest.TestCase):
    def test_zero_code_change_game_update(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            sim_zip = tmp / "wfcd-simulated.zip"
            new_rev = "abcdef0123456789abcdef0123456789abcdef01"

            # IDs for simulated new game update items
            new_frame_id = "/Lotus/Powersuits/SimFrame/SimFrame"
            new_frame_bp = "/Lotus/Types/Recipes/WarframeRecipes/SimFrameBlueprint"
            new_frame_ch = "/Lotus/Types/Recipes/WarframeRecipes/SimFrameChassis"
            new_frame_ne = "/Lotus/Types/Recipes/WarframeRecipes/SimFrameNeuroptics"
            new_frame_sy = "/Lotus/Types/Recipes/WarframeRecipes/SimFrameSystems"

            new_weapon_id = "/Lotus/Weapons/Tenno/Melee/SimDual/SimDualBlades"
            new_weapon_bp = "/Lotus/Types/Recipes/Weapons/SimDualBladesBlueprint"
            skana_id = "/Lotus/Weapons/Tenno/Melee/LongSword/LongSword"
            kunai_id = "/Lotus/Weapons/Tenno/ThrowingWeapons/Kunai"

            new_arcane_id = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/SimUntranslatedArcane"
            new_mod_id = "/Lotus/Upgrades/Mods/Warframe/SimPowerMod"

            # Existing items to modify (recipe + disposition + arcane effect)
            braton_prime_id = "/Lotus/Weapons/Tenno/Rifle/BratonPrime"
            acceltra_id = "/Lotus/Weapons/Tenno/LongGuns/SapientPrimary/SapientPrimaryWeapon"
            energize_id = "/Lotus/Upgrades/CosmeticEnhancers/Utility/GolemArcaneRadialEnergyOnEnergyPickup"

            import hashlib
            from scripts.sources.equipment_images import convert
            webp = convert(make_tiny_png())
            names = ['SimAurelia.webp', 'SimDualBlades.webp']
            # Clone real WFCD snapshot and apply simulated upstream update ONLY
            with ZipFile(BASE_ARCHIVE, "r") as zin, ZipFile(sim_zip, "w", ZIP_DEFLATED) as zout:
                for info in zin.infolist():
                    raw = zin.read(info.filename)
                    if info.filename == "manifest.json":
                        data = json.loads(raw)
                        data.update(gameVersion="99.0.0", wfcd=new_rev)
                        zout.writestr(info.filename, json.dumps(data))
                        continue
                    data = json.loads(raw)
                    if info.filename == "images/webp_sha256.json":
                        data.update({name:hashlib.sha256(webp).hexdigest() for name in names})

                    if info.filename == "wfcd/Warframes.json":
                        # 1. Add brand-new Warframe
                        data.append({
                            "uniqueName": new_frame_id,
                            "name": "Aurelia",
                            "type": "Warframe",
                            "category": "Warframes",
                            "masterable": True,
                            "imageName": "SimAurelia.png",
                            "wikiaUrl": "https://wiki.warframe.com/w/Aurelia",
                            "introduced": {"name": "Update 99: Echoes of Tau", "date": "2027-01-15"},
                            "releaseDate": "2027-01-15",
                            "components": [
                                {"uniqueName": new_frame_bp, "itemCount": 1},
                                {"uniqueName": new_frame_ch, "itemCount": 1},
                                {"uniqueName": new_frame_ne, "itemCount": 1},
                                {"uniqueName": new_frame_sy, "itemCount": 1},
                            ],
                        })

                    elif info.filename == "wfcd/Melee.json":
                        # 2. Add brand-new Weapon requiring TWO existing weapons (Skana + Kunai)
                        data.append({
                            "uniqueName": new_weapon_id,
                            "name": "Twin Simblades",
                            "type": "Dual Swords",
                            "category": "Melee",
                            "masterable": True,
                            "omegaAttenuation": 1.35,
                            "imageName": "SimDualBlades.png",
                            "wikiaUrl": "https://wiki.warframe.com/w/Twin_Simblades",
                            "components": [
                                {"uniqueName": new_weapon_bp, "itemCount": 1},
                                {"uniqueName": skana_id, "itemCount": 1},
                                {"uniqueName": kunai_id, "itemCount": 1},
                            ],
                        })

                    elif info.filename == "wfcd/Primary.json":
                        # 6a. Modify existing weapon crafting recipe (Braton Prime: Barrel x1 -> x2)
                        # 6b. Modify existing weapon riven disposition (Acceltra: 1.2 -> 1.45)
                        for row in data:
                            if row["uniqueName"] == braton_prime_id:
                                for comp in row.get("components") or []:
                                    if comp["uniqueName"].endswith("Barrel"):
                                        comp["itemCount"] = 2
                            elif row["uniqueName"] == acceltra_id:
                                row["omegaAttenuation"] = 1.45

                    elif info.filename == "wfcd/Components.json":
                        data.extend([
                            {"uniqueName": new_frame_bp, "name": "Blueprint", "category": "Components"},
                            {"uniqueName": new_frame_ch, "name": "Chassis", "category": "Components"},
                            {"uniqueName": new_frame_ne, "name": "Neuroptics", "category": "Components"},
                            {"uniqueName": new_frame_sy, "name": "Systems", "category": "Components"},
                            {"uniqueName": new_weapon_bp, "name": "Blueprint", "category": "Components"},
                        ])

                    elif info.filename == "wfcd/Arcanes.json":
                        # 3. Add brand-new Arcane WITHOUT Chinese translation
                        data.append({
                            "uniqueName": new_arcane_id,
                            "name": "Arcane Voidburst",
                            "type": "Warframe Arcane",
                            "category": "Arcanes",
                            "codexSecret": False,
                            "tradable": True,
                            "wikiaUrl": "https://wiki.warframe.com/w/Arcane_Voidburst",
                            "levelStats": [
                                {"stats": ["On Void Sling: +10% Ability Strength for 10s."]},
                                {"stats": ["On Void Sling: +20% Ability Strength for 10s."]},
                                {"stats": ["On Void Sling: +30% Ability Strength for 10s."]},
                                {"stats": ["On Void Sling: +40% Ability Strength for 10s."]},
                                {"stats": ["On Void Sling: +50% Ability Strength for 10s."]},
                                {"stats": ["On Void Sling: +60% Ability Strength for 10s."]},
                            ],
                        })
                        # 6c. Modify existing Arcane effect
                        for row in data:
                            if row["uniqueName"] == energize_id:
                                row["levelStats"][-1]["stats"] = ["UPDATED EFFECT: +200 Energy"]

                    elif info.filename == "wfcd/Mods.json":
                        # 4. Add brand-new Mod
                        data.append({
                            "uniqueName": new_mod_id,
                            "name": "Tau Intensify",
                            "type": "Warframe Mod",
                            "category": "Mods",
                            "polarity": "madurai",
                            "rarity": "Rare",
                            "baseDrain": 6,
                            "fusionLimit": 5,
                            "tradable": True,
                            "wikiaUrl": "https://wiki.warframe.com/w/Tau_Intensify",
                            "levelStats": [
                                {"stats": ["+10% Ability Strength"]},
                                {"stats": ["+20% Ability Strength"]},
                                {"stats": ["+30% Ability Strength"]},
                                {"stats": ["+40% Ability Strength"]},
                                {"stats": ["+50% Ability Strength"]},
                                {"stats": ["+60% Ability Strength"]},
                            ],
                        })

                        data.append({**data[-1], "uniqueName": new_mod_id + "Novel",
                                     "type": "Simulated Mod", "name": "Novel Mod"})

                    elif info.filename == "wfcd/i18n/zh.json":
                        # Chinese translations for new Warframe, components, weapon, and mod —
                        # intentionally OMITTING new_arcane_id to verify English fallback!
                        data[new_frame_id] = {"name": "奥瑞莉亚"}
                        data[new_frame_ch] = {"name": "机体"}
                        data[new_frame_ne] = {"name": "头部神经光元"}
                        data[new_frame_sy] = {"name": "系统"}
                        data[new_weapon_id] = {"name": "双子模拟刃"}
                        data[new_mod_id] = {
                            "name": "Tau 聚精会神",
                            "levelStats": [
                                {"stats": ["+10% 技能强度"]},
                                {"stats": ["+20% 技能强度"]},
                                {"stats": ["+30% 技能强度"]},
                                {"stats": ["+40% 技能强度"]},
                                {"stats": ["+50% 技能强度"]},
                                {"stats": ["+60% 技能强度"]},
                            ],
                        }
                        if energize_id in data:
                            data[energize_id]["levelStats"][-1]["stats"] = ["拾取能量球时有 60% 几率补充 200 能量（已更新）"]

                    zout.writestr(info.filename, json.dumps(data, ensure_ascii=False))

            # Run the real build pipeline into a staged copy without modifying repo files
            stage_root = tmp / "work"
            stage_data = stage_root / "assets/data"
            shutil.copytree(ROOT / "assets/data", stage_data)

            for name in names:
                (stage_data / 'equipment' / name).write_bytes(webp)
            # Invoke build_data functions via subprocess against sim_zip in --offline --check mode
            # AND also capture the staged JS output to assert every single simulated change!
            env = {**os.environ, "WF_SKIP_SIM": "1"}
            cmd = [
                sys.executable,
                "-c",
                (
                    "import pathlib, sys;"
                    "from scripts import build_data;"
                    ""
                    "output = pathlib.Path(sys.argv[1]);"
                    "meta = build_data.build_core_data(pathlib.Path(sys.argv[2]), output);"
                    "build_data.verify_bundle(output, build_data.ROOT / 'assets/data');"
                    "print('META_JSON:' + __import__('json').dumps(meta, ensure_ascii=False))"
                ),
                str(stage_data),
                str(sim_zip),
            ]
            res = subprocess.run(cmd, cwd=ROOT, env=env, check=True, capture_output=True, encoding="utf-8")

            # Also run ALL production JS validators on staged output!
            for test_cjs in sorted((ROOT / "tests").glob("*.cjs")):
                subprocess.run(
                    ["node", str(test_cjs)],
                    cwd=ROOT,
                    check=True,
                    env={**env, "WF_STAGE": str(stage_data)},
                )

            # Inspect generated bundles and assert EVERY Section 7 requirement!
            bundle = load_bundle(stage_data)
            eq_by_id = {x["id"]: x for x in bundle["equipment"]}
            arc_by_id = {x["id"]: x for x in bundle["arcanes"]}
            mod_by_id = {x["id"]: x for x in bundle["mods"]}

            # Verify automatic version/revision update
            self.assertEqual(bundle["meta"]["revision"], new_rev)
            self.assertEqual(bundle["meta"]["gameVersion"], "99.0.0")

            # 1. Brand-new Warframe
            self.assertIn(new_frame_id, eq_by_id)
            aurelia = eq_by_id[new_frame_id]
            self.assertEqual(aurelia["c"], 0)
            self.assertEqual(aurelia["n"], "奥瑞莉亚")
            self.assertEqual(aurelia["en"], "Aurelia")
            self.assertTrue((stage_data / "equipment" / aurelia["img"]).is_file())
            self.assertEqual([p[2] for p in aurelia["parts"]], ["蓝图", "机体", "头部神经光元", "系统"])
            self.assertNotIn("sources", aurelia)
            # 2. Brand-new Weapon requiring TWO existing weapons (Skana + Kunai)
            self.assertIn(new_weapon_id, eq_by_id)
            simblades = eq_by_id[new_weapon_id]
            self.assertEqual(simblades["c"], 3)
            self.assertEqual(simblades["n"], "双子模拟刃")
            self.assertNotIn("disp", simblades)
            self.assertTrue((stage_data / "equipment" / simblades["img"]).is_file())
            part_map = {p[0]: p for p in simblades["parts"]}
            self.assertEqual(part_map[skana_id][1], 1)
            self.assertEqual(part_map[kunai_id][1], 1)
            self.assertEqual(part_map[skana_id][2], eq_by_id[skana_id]["n"])
            self.assertEqual(part_map[kunai_id][2], eq_by_id[kunai_id]["n"])
            # Additional upstream recipes must not break this check.
            prereq_weapons = {
                row["id"]: {p[0]: p[1] for p in row["parts"] if p[0] in eq_by_id}
                for row in bundle["equipment"]
                if any(p[0] in eq_by_id for p in row["parts"])
            }
            self.assertGreaterEqual(len(prereq_weapons), 47)
            self.assertEqual(prereq_weapons[new_weapon_id], {skana_id: 1, kunai_id: 1})

            # 3. Brand-new Arcane WITHOUT Chinese translation -> falls back to English
            self.assertIn(new_arcane_id, arc_by_id)
            voidburst = arc_by_id[new_arcane_id]
            self.assertEqual(voidburst["n"], "Arcane Voidburst")
            self.assertEqual(voidburst["en"], "Arcane Voidburst")
            self.assertEqual(voidburst["type"], "战甲赋能")
            self.assertEqual(voidburst["pack"], "")
            self.assertEqual(voidburst["rank"], 5)
            self.assertEqual(voidburst["t"], 21)
            self.assertIn("+60% Ability Strength", voidburst["fx"])

            # 4. Brand-new Mod
            self.assertIn(new_mod_id, mod_by_id)
            self.assertEqual(mod_by_id[new_mod_id + "Novel"]["cat"], "Simulated Mod")
            self.assertIn("Simulated Mod", bundle["modCategories"])
            tau_mod = mod_by_id[new_mod_id]
            self.assertEqual(tau_mod["cat"], "战甲")
            self.assertEqual(tau_mod["n"], "Tau 聚精会神")
            self.assertEqual(tau_mod["en"], "Tau Intensify")
            self.assertEqual(tau_mod["fx"], "+60% 技能强度")
            self.assertEqual(tau_mod["s"], "tau_intensify")

            # 6a. Modified existing weapon recipe (Braton Prime Barrel x2)
            braton_parts = {p[2]: p[1] for p in eq_by_id[braton_prime_id]["parts"]}
            self.assertEqual(braton_parts["枪管"], 2)

            # 6b. Modified existing weapon Riven disposition (Acceltra 1.2 -> 1.45) + new weapon in rivens
            riven_variants = {
                v["id"]: v
                for fam in bundle["rivens"]["families"]
                for v in fam["variants"]
            }
            self.assertNotIn("disp", riven_variants[acceltra_id])
            self.assertNotIn("disp", riven_variants[new_weapon_id])

            # 6c. Modified existing Arcane effect
            self.assertIn("200 能量（已更新）", arc_by_id[energize_id]["fx"])
            self.assertIn("META_JSON:", res.stdout)


if __name__ == "__main__":
    unittest.main()
