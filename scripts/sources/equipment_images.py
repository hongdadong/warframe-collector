"""Select catalog artwork, verify upstream blobs and encode browser-ready WebP."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageOps

def webp_name(name):
    if not name or '/' in name or '\\' in name or '..' in name or Path(name).suffix.lower() not in {'.png','.jpg','.jpeg','.webp'}:
        raise ValueError(f'Invalid image name: {name}')
    return Path(name).with_suffix('.webp').name


def convert(raw):
    with Image.open(BytesIO(raw)) as image:
        image = ImageOps.exif_transpose(image).convert('RGBA')
        image.thumbnail((160,160), Image.Resampling.LANCZOS)
        output = BytesIO()
        image.save(output, 'WEBP', quality=86, method=4)
        return output.getvalue()


def prepare(names, hashes, fetch, old_images, old_hashes, old_digests):
    def one(name):
        out = webp_name(name)
        sha = hashes.get(name)
        cached = old_images.get(out)
        if (sha and sha == old_hashes.get(name) and cached and
                hashlib.sha256(cached).hexdigest() == old_digests.get(out)):
            return out, cached
        raw = fetch(name)
        actual = hashlib.sha1(b'blob '+str(len(raw)).encode()+bytes(1)+raw).hexdigest()
        if sha and actual != sha:
            raise ValueError(f'Image hash mismatch: {name}')
        return out, convert(raw)
    with ThreadPoolExecutor(max_workers=8) as pool:
        result = dict(pool.map(one, sorted(names)))
    if len(result)!=len(names):
        raise ValueError('Multiple image names map to one WebP')
    return result


def verify_and_prune(folder, equipment, digests):
    folder.mkdir(parents=True,exist_ok=True)
    used = set()
    def verify(name):
        if not name or name == 'GenericComponent.png':
            return ''
        dest = webp_name(name)
        if dest in used:
            return dest
        raw = (folder / dest).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digests.get(dest):
            raise ValueError(f'WebP digest mismatch: {dest}. Run --refresh.')
        with Image.open(BytesIO(raw)) as im:
            if im.format != 'WEBP':
                raise ValueError(dest)
            im.load()
        used.add(dest)
        return dest

    for row in equipment:
        row['img'] = verify(row.get('img'))
        for part in row['parts']:
            if len(part) > 4:
                part[4] = verify(part[4])
    for file in folder.iterdir():
        if file.suffix.lower() in {'.webp','.png','.jpg','.jpeg'} and file.name not in used:
            file.unlink()
