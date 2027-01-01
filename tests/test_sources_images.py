import hashlib
from io import BytesIO
from unittest import TestCase
from PIL import Image
from scripts.sources import equipment_images, sync_wfcd_snapshot as wfcd


class CatalogTests(TestCase):
    def test_image_cache(self):
        buf=BytesIO()
        Image.new('RGBA',(32,32)).save(buf,'PNG')
        raw=buf.getvalue()
        sha=hashlib.sha1(b'blob '+str(len(raw)).encode()+bytes(1)+raw).hexdigest()
        calls=[]
        def build(old, hashes, digests):
            return equipment_images.prepare(['item.png'],{'item.png':sha},
                lambda name:calls.append(name) or raw,old,hashes,digests)
        webp=build({}, {}, {})
        hashes={'item.png':sha}
        digests={'item.webp':hashlib.sha256(webp['item.webp']).hexdigest()}
        build(webp,hashes,digests)
        self.assertEqual(len(calls),1)
        build(webp,{},digests)
        build(webp,{'item.png':'changed'},digests)
        build({'item.webp':b'bad'},hashes,digests)
        self.assertEqual(len(calls),4)
        with self.assertRaises(ValueError):
            equipment_images.prepare(['item.png'],{'item.png':'invalid'},lambda name:raw,{},{},{})

    def test_readme_version_required(self):
        self.assertEqual(wfcd.game_info('badge/warframe_update-45.0.5-blue.svg?')['version'],'45.0.5')
        with self.assertRaises(ValueError):
            wfcd.game_info('')
