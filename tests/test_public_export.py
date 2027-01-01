import json
from pathlib import Path
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
from scripts.sources import public_export
from scripts.sources import sync_wfcd_snapshot as sync


class PublicExportTests(unittest.TestCase):
    def test_snapshot_round_trip(self):
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as tmp, ZipFile(self.archive) as original:
            def fetch(url):
                if url.endswith('/README.md'):
                    return b'badge/warframe_update-99.1.2-blue.svg'
                return original.read('wfcd/' + url.split('/data/json/')[1])

            path = Path(tmp) / 'catalog.zip'
            with (patch.object(sync, 'fetch_image_shas', return_value={}),
                  patch.object(sync.equipment_images, 'prepare', return_value={}),
                  patch.object(public_export, 'latest_revision', return_value='next'),
                  patch.object(public_export, 'snapshot', return_value=dict(self.source, revision='next'))):
                sync.pack(path, self.rev, fetch, image_dir=Path(tmp) / 'equipment')
            _, _, _, manifest, plus, _ = sync.read(path)
            self.assertEqual(manifest, dict(wfcd=self.rev, publicExport='next', gameVersion='99.1.2'))
            self.assertEqual(plus, self.source)

    def setUp(self):
        self.archive = ROOT / 'data/catalog.zip'
        with ZipFile(self.archive) as z:
            manifest = json.loads(z.read('manifest.json'))
            self.rev = manifest['wfcd']
            self.export_rev = manifest['publicExport']
            self.source = json.loads(z.read('public-export/catalog.json'))

    def test_export_only_update(self):
        with patch.object(sync, 'latest_revision', return_value=self.rev), \
             patch.object(public_export, 'latest_revision', side_effect=[self.export_rev, 'next']):
            self.assertFalse(sync.has_upstream_update(self.archive)[0])
            self.assertTrue(sync.has_upstream_update(self.archive)[0])

    def test_change_stat_and_add_fusion(self):
        rifle = self.source['profiles']['LotusRifle']
        next(x for x in rifle['entries'] if x['tag'] == "WeaponCritChanceMod")['value'] = .042
        template = next(x for x in rifle['entries'] if x['advanced'])
        rifle['entries'].append(dict(template, tag='Future', name='Future'))
        rifle['recipes'].append(dict(rifle['recipes'][0], resultTag='Future'))
        profiles, _, _ = public_export.build_profiles(self.source)
        stats = {s['key']: s for s in profiles['rifle']}
        self.assertEqual(stats['cc']['b'], .042)
        self.assertEqual(len(stats['sp_Future']['pairs']), 1)
