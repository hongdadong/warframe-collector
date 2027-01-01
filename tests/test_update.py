import unittest
from scripts import build_data


class Discovery(unittest.TestCase):
    def test_discover(self):
        items = {"new": {"name": "new", "masterable": True}, "other": {"masterable": False}}
        entries = build_data.discover(items, dict.fromkeys(items, "Primary"))
        self.assertEqual(entries, {"new": 1})
