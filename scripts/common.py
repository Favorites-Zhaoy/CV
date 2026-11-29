"""Shared helpers for the asset pipeline.

Every script in this folder turns *real* course material or *real* public dataset
files into small web assets under public/assets/.  Nothing here synthesises data:
downloads are cached verbatim in scripts/_cache, and every exported JSON records
where each sample came from.
"""
from __future__ import annotations

import io
import json
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]          # cv-visual-atlas/
COURSE = ROOT.parent                                # 计算机视觉/
PUBLIC = ROOT / "public" / "assets"
CACHE = ROOT / "scripts" / "_cache"
CACHE.mkdir(parents=True, exist_ok=True)

UA = {"User-Agent": "cv-visual-atlas-asset-builder/1.0"}


def out_dir(*parts: str) -> Path:
    p = PUBLIC.joinpath(*parts)
    p.mkdir(parents=True, exist_ok=True)
    return p


# ----------------------------------------------------------------------------
# downloads
# ----------------------------------------------------------------------------
def download(url: str, rel: str, *, timeout: int = 120) -> Path:
    """Download url into _cache/rel once; later calls reuse the cached copy."""
    dst = CACHE / rel
    if dst.exists() and dst.stat().st_size > 0:
        return dst
    dst.parent.mkdir(parents=True, exist_ok=True)
    last = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
            break
        except urllib.error.HTTPError as e:
            if e.code in (404, 401, 403):
                raise
            last = e
        except Exception as e:  # transient TLS / connection resets
            last = e
        time.sleep(1.5 * (attempt + 1))
    else:
        raise RuntimeError(f"download failed: {url}: {last}")
    tmp = dst.with_suffix(dst.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(dst)
    return dst


class HttpRangeFile(io.RawIOBase):
    """Seekable read-only file over HTTP Range requests (lets zipfile read one
    member out of a multi-hundred-MB remote archive)."""

    def __init__(self, url: str):
        self.url = url
        for attempt in range(6):
            try:
                req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-0"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    cr = r.headers["Content-Range"]
                    self.size = int(cr.split("/")[-1])
                    self.url = r.geturl()  # follow redirects once (e.g. HF -> CDN)
                break
            except Exception:
                if attempt == 5:
                    raise
                time.sleep(2 * (attempt + 1))
        self.pos = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        if whence == 0:
            self.pos = off
        elif whence == 1:
            self.pos += off
        else:
            self.pos = self.size + off
        return self.pos

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        if n == 0 or self.pos >= self.size:
            return b""
        end = min(self.size, self.pos + n) - 1
        last = None
        for attempt in range(6):
            try:
                req = urllib.request.Request(self.url, headers={**UA, "Range": f"bytes={self.pos}-{end}"})
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                break
            except Exception as e:  # 502s / resets happen on large archives
                last = e
                time.sleep(2 * (attempt + 1))
        else:
            raise RuntimeError(f"range read failed {self.url} @{self.pos}: {last}")
        self.pos += len(data)
        return data

    def readinto(self, b):
        data = self.read(len(b))
        b[: len(data)] = data
        return len(data)


def remote_zip(url: str) -> zipfile.ZipFile:
    return zipfile.ZipFile(io.BufferedReader(HttpRangeFile(url), buffer_size=1 << 20))


def zip_member_cached(zf: zipfile.ZipFile, member: str, rel: str) -> Path:
    dst = CACHE / rel
    if dst.exists() and dst.stat().st_size > 0:
        return dst
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(zf.read(member))
    return dst


# ----------------------------------------------------------------------------
# image io
# ----------------------------------------------------------------------------
def save_jpg(img: Image.Image, path: Path, q: int = 86) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(path, "JPEG", quality=q, optimize=True, progressive=True)
    return path


def save_png(img: Image.Image, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG", optimize=True)
    return path


def fit(img: Image.Image, max_side: int) -> Image.Image:
    w, h = img.size
    s = max_side / max(w, h)
    if s >= 1:
        return img
    return img.resize((round(w * s), round(h * s)), Image.LANCZOS)


def write_json(obj, path: Path, *, digits: int | None = None) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)

    def rnd(o):
        if isinstance(o, float):
            return round(o, digits) if digits is not None else o
        if isinstance(o, dict):
            return {k: rnd(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [rnd(v) for v in o]
        if isinstance(o, np.generic):
            return rnd(o.item())
        if isinstance(o, np.ndarray):
            return rnd(o.tolist())
        return o

    path.write_text(json.dumps(rnd(obj), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return path


def rel_public(p: Path) -> str:
    """Path as referenced from the web app (relative to public/)."""
    return p.relative_to(ROOT / "public").as_posix()


def kb(p: Path) -> str:
    return f"{p.stat().st_size / 1024:.1f} KB"
