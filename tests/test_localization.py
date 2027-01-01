import unittest
from scripts.catalog.resolve_recipe_parts import extract


class Localization(unittest.TestCase):
    def test_component_names_are_native_even_when_identical(self):
        items = {
            "frame": {"name": "Example", "components": [{"uniqueName": k} for k in ("a", "b", "c")]},
            "a": {"name": "Chassis"}, "b": {"name": "Chassis"}, "c": {"name": "Blueprint"},
        }
        zh = {k: {"name": "机体"} for k in ("a", "b")}
        parts, _ = extract("frame", items, zh, dict.fromkeys("abc", "Components"), {})
        self.assertEqual([p[2] for p in parts], ["Blueprint", "机体", "机体"])
        self.assertEqual(len(set(p[0] for p in parts)), 3)
