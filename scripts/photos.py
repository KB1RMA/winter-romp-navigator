# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy==2.3.5",
#   "pillow==12.0.0",
#   "pmtiles==3.5.0",
#   "rasterio==1.4.3",
# ]
# ///
"""Builds the bundled aerial photos, one per year. Run it with `uv run scripts/photos.py`.

They are NAIP photos (USDA, public domain), read from Microsoft's public copy. It asks only for the `detail` box in
aerial-bounds.json, and never reads or sends any trail data. See docs/terrain.md.
"""

import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import reduce
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "apps/mobile/assets/map"
BOUNDS = json.loads((ROOT / "apps/mobile/src/data/aerial-bounds.json").read_text())["detail"]
AREA = (BOUNDS["west"], BOUNDS["south"], BOUNDS["east"], BOUNDS["north"])
API = "https://planetarycomputer.microsoft.com/api"

# Pixels along each side of the whole-area picture. The box is 3 km wide, so 3000 is 1 m each.
# 2021 is already bundled as aerial.jpg.
PICTURES = {"2023": 4096, "2018": 4096, "2015": 3000, "2011": 3000}
# The sharpest year also gets tiles at its full 0.3 m. A tile at this zoom is 218 m wide.
TILED = "2023"
TILE_ZOOM = 17
TILE_PX = 728
WORLD = 20037508.342789244


def ask(path: str, body: dict | None = None) -> dict:
    request = urllib.request.Request(
        f"{API}/{path}",
        data=json.dumps(body).encode() if body else None,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def read(urls: list[str], box: tuple[float, ...], size: int) -> Image.Image:
    """The box, in the map's own projection. Neighboring photos fill whatever the first one does not cover."""

    def one(url: str) -> np.ndarray:
        with rasterio.open(url) as source, WarpedVRT(source, crs="EPSG:3857", resampling=Resampling.cubic) as photo:
            window = from_bounds(*box, photo.transform)
            return photo.read(
                [1, 2, 3], window=window, out_shape=(3, size, size), boundless=False, resampling=Resampling.average
            ) if (
                window.col_off >= 0
                and window.row_off >= 0
                and window.col_off + window.width <= photo.width
                and window.row_off + window.height <= photo.height
            ) else np.zeros((3, size, size), "uint8")

    pixels = reduce(lambda known, more: np.where(known.any(axis=0), known, more), map(one, urls))
    if not pixels.any(axis=0).mean() > 0.999:
        raise SystemExit(f"The photos do not cover {box}")
    return Image.fromarray(np.moveaxis(pixels, 0, 2))


def jpeg(image: Image.Image, quality: int) -> bytes:
    data = io.BytesIO()
    image.save(data, "JPEG", quality=quality, optimize=True)
    return data.getvalue()


def write_tiles(urls: list[str], file: Path) -> None:
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *AREA)
    side = 2 * WORLD / 2**TILE_ZOOM
    tiles = [
        (x, y)
        for x in range(int((west + WORLD) // side), int((east + WORLD) // side) + 1)
        for y in range(int((WORLD - north) // side), int((WORLD - south) // side) + 1)
    ]

    def draw(tile: tuple[int, int]) -> tuple[int, bytes]:
        x, y = tile
        box = (x * side - WORLD, WORLD - (y + 1) * side, (x + 1) * side - WORLD, WORLD - y * side)
        return zxy_to_tileid(TILE_ZOOM, x, y), jpeg(read(urls, box, TILE_PX), 72)

    with ThreadPoolExecutor(12) as pool:
        drawn = sorted(pool.map(draw, tiles))
    with file.open("wb") as out:
        writer = Writer(out)
        for tile_id, data in drawn:
            writer.write_tile(tile_id, data)
        west, south, east, north = (round(value * 1e7) for value in AREA)
        writer.finalize(
            {
                "tile_type": TileType.JPEG,
                "tile_compression": Compression.NONE,
                "min_zoom": TILE_ZOOM,
                "max_zoom": TILE_ZOOM,
                "min_lon_e7": west,
                "min_lat_e7": south,
                "max_lon_e7": east,
                "max_lat_e7": north,
                "center_zoom": TILE_ZOOM,
                "center_lon_e7": (west + east) // 2,
                "center_lat_e7": (south + north) // 2,
            },
            {"attribution": "USDA NAIP"},
        )
    print(f"{file.name}: {len(drawn)} tiles, {file.stat().st_size / 1e6:.1f} MB")


def main() -> None:
    found = ask("stac/v1/search", {"collections": ["naip"], "bbox": AREA, "limit": 100})["features"]
    token = ask("sas/v1/token/naip")["token"]

    def urls(year: str) -> list[str]:
        photos = [photo for photo in found if photo["properties"]["datetime"].startswith(year)]
        # The one reaching furthest south covers nearly everything.
        return [f"{p['assets']['image']['href']}?{token}" for p in sorted(photos, key=lambda p: p["bbox"][1])]

    def picture(year: str) -> None:
        box = transform_bounds("EPSG:4326", "EPSG:3857", *AREA)
        file = ASSETS / f"aerial-{year}.jpg"
        file.write_bytes(jpeg(read(urls(year), box, PICTURES[year]), 68))
        print(f"{file.name}: {file.stat().st_size / 1e6:.1f} MB")

    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), ThreadPoolExecutor(4) as pool:
        list(pool.map(picture, PICTURES))
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        write_tiles(urls(TILED), ASSETS / f"aerial-{TILED}.pmtiles")


if __name__ == "__main__":
    main()
