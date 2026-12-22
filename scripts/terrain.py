# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "contourpy==1.3.3",
#   "numpy==2.3.5",
#   "pillow==12.0.0",
#   "pyflwdir==0.5.10",
#   "rasterio==1.4.3",
#   "scipy==1.16.3",
#   "shapely==2.1.2",
# ]
# ///
"""Builds the bundled terrain from public map data. Run it with `uv run scripts/terrain.py`.

Committed (USGS, public domain):
  apps/mobile/assets/map/relief.jpg        shaded relief, placed by the `detail` box in aerial-bounds.json
  apps/mobile/src/data/contours.json       10 ft contours
  apps/mobile/src/data/streams.json        mapped streams, and channels worked out from the lidar
  apps/mobile/assets/map/aerial-wide.jpg   summer photo out to the `wide` box, so a sideways screen never shows its edge
  data/elevation.json, data/elevation.bin  elevation grid that build-trails.mjs reads grades from

Not committed, because the state gives no clear terms for redistributing it:
  data/leafoff-2013.jpg                    spring 2013 photo, taken with no leaves on the trees

See docs/terrain.md for the sources. It never reads or sends any trail data.
"""

import json
import urllib.parse
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor
from functools import reduce
from pathlib import Path

import contourpy
import numpy as np
import pyflwdir
import rasterio
from affine import Affine
from PIL import Image
from rasterio.enums import Resampling
from rasterio.merge import merge
from rasterio.warp import reproject, transform_bounds
from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter, minimum_filter
from shapely import LineString, box
from shapely.ops import transform as transform_shape

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "apps/mobile/assets/map"
DATA = ROOT / "apps/mobile/src/data"
BOXES = json.loads((DATA / "aerial-bounds.json").read_text())
BOUNDS = BOXES["detail"]
AREA = (BOUNDS["west"], BOUNDS["south"], BOUNDS["east"], BOUNDS["north"])

LIDAR = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects"
# The first project covers all of the area but its northeast edge, which the second fills.
TILES = [
    f"{LIDAR}/{project}/TIFF/USGS_1M_19_{tile}_{project}.tif"
    for project in ("ME_SouthCentral_B22", "ME_MidCoast_2021_B21")
    for tile in ("x46y494", "x46y495")
]
HYDRO = "https://hydro.nationalmap.gov/arcgis/rest/services/3DHP_all/MapServer/50/query"
LEAF_OFF = "https://gis.maine.gov/image/rest/services/Regional/orthoRegional2013/ImageServer/exportImage"

SUMMER = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage"

UTM = "EPSG:26919"
NO_DATA = -9999
FEET = 3.28084
# Water that reaches the area from just outside it still counts.
MARGIN_M = 400
RELIEF_PX = 3072
# The most the USGS server allows.
PHOTO_PX = 4000
CONTOUR_FT = 10
INDEX_CONTOUR_FT = 50
# A channel needs this much land draining into it. Smaller ones are mostly noise.
CHANNEL_M2 = 40_000
# About 2 m each.
GRID_CELLS = 1500


def read_tile(url: str, window: tuple[float, ...]) -> tuple[np.ndarray, Affine]:
    with (
        rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"),
        rasterio.open(url) as source,
    ):
        ground, transform = merge([source], bounds=window, nodata=NO_DATA)
        return ground[0], transform


def read_lidar() -> tuple[np.ndarray, Affine]:
    """Reads only the needed part of each tile; a whole one is up to 290 MB."""
    west, south, east, north = transform_bounds("EPSG:4326", UTM, *AREA)
    window = (
        round(west) - MARGIN_M,
        round(south) - MARGIN_M,
        round(east) + MARGIN_M,
        round(north) + MARGIN_M,
    )
    with ThreadPoolExecutor() as pool:
        tiles = list(pool.map(lambda url: read_tile(url, window), TILES))
    ground = reduce(
        lambda known, more: np.where(known == NO_DATA, more, known),
        (tile for tile, _ in tiles),
    )
    if (ground == NO_DATA).any():
        raise SystemExit("The lidar does not cover the whole area")
    return ground.astype("float32"), tiles[0][1]


def shade(ground: np.ndarray, azimuth: float, altitude: float, exaggeration: float) -> np.ndarray:
    down, right = np.gradient(ground * exaggeration)
    light, height = np.radians(azimuth), np.radians(altitude)
    normal = np.sqrt(1 + right**2 + down**2)
    # Rows run south, so `down` is the slope toward the south.
    toward = -right * np.sin(light) + down * np.cos(light)
    return (np.sin(height) + np.cos(height) * toward) / normal


def draw_relief(ground: np.ndarray) -> np.ndarray:
    """Soft light from several sides, plus anything that stands out from the ground right around it.

    One light hides whatever runs along it. The second part is what brings out ruts, ditches and old roads: they are
    only a few tenths of a meter deep, so plain shading loses them.
    """
    smooth = gaussian_filter(ground, 0.7)
    lights = [(315, 0.5), (270, 0.2), (0, 0.2), (225, 0.1)]
    light = sum(weight * shade(smooth, azimuth, 40, 2.5) for azimuth, weight in lights)
    detail = np.clip((smooth - gaussian_filter(ground, 7)) / 0.5, -1, 1)
    value = np.clip(0.5 + (light - np.sin(np.radians(40))) * 0.75 + detail * 0.22, 0, 1)
    low, high = np.percentile(ground, [1, 99])
    level = np.clip((ground - low) / (high - low), 0, 1)[..., None]
    tint = (1 - level) * np.array([0.80, 0.92, 0.90]) + level * np.array([1.0, 0.95, 0.84])
    return (value[..., None] * tint * 255).astype("uint8")


def to_map(image: np.ndarray, transform: Affine) -> np.ndarray:
    """Warps to the projection the app's map uses, filling exactly the `detail` box."""
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *AREA)
    target = np.zeros((3, RELIEF_PX, RELIEF_PX), "uint8")
    reproject(
        np.moveaxis(image, 2, 0),
        target,
        src_transform=transform,
        src_crs=UTM,
        dst_transform=rasterio.transform.from_bounds(west, south, east, north, RELIEF_PX, RELIEF_PX),
        dst_crs="EPSG:3857",
        resampling=Resampling.cubic,
    )
    return np.moveaxis(target, 0, 2)


def to_lng_lat(line: LineString) -> LineString:
    return transform_shape(
        lambda x, y: tuple(map(np.array, rasterio.warp.transform(UTM, "EPSG:4326", x, y))), line
    )


def features(lines: list[tuple[LineString, dict]]) -> dict:
    """Clips to the area and rounds to about 1 m."""
    area = box(*AREA)
    clipped = [
        (part, properties)
        for line, properties in lines
        for part in getattr(line.intersection(area), "geoms", [line.intersection(area)])
        if isinstance(part, LineString) and not part.is_empty
    ]
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": properties,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[round(x, 5), round(y, 5)] for x, y in part.coords],
                },
            }
            for part, properties in clipped
        ],
    }


def draw_contours(ground: np.ndarray, transform: Affine) -> dict:
    # Without smoothing, every boulder gets a ring of its own.
    feet = gaussian_filter(ground, 4) * FEET
    rows, columns = feet.shape
    generator = contourpy.contour_generator(
        x=transform.c + (np.arange(columns) + 0.5) * transform.a,
        y=transform.f + (np.arange(rows) + 0.5) * transform.e,
        z=feet,
    )
    first = int(np.ceil(feet.min() / CONTOUR_FT)) * CONTOUR_FT
    return features(
        [
            (
                to_lng_lat(LineString(line).simplify(1.5)),
                {"ft": level, "index": level % INDEX_CONTOUR_FT == 0},
            )
            for level in range(first, int(feet.max()) + 1, CONTOUR_FT)
            for line in generator.lines(level)
            if len(line) > 1 and LineString(line).length > 80
        ]
    )


def soften(line: list[list[float]]) -> np.ndarray:
    """Takes the stair steps out of a line that follows grid cells."""
    return gaussian_filter1d(np.array(line), 5, axis=0, mode="nearest")


def find_channels(ground: np.ndarray, transform: Affine) -> list[tuple[LineString, dict]]:
    """Where water collects, from the shape of the ground. Roads over culverts can throw it off."""
    flow = pyflwdir.from_dem(gaussian_filter(ground, 1), nodata=NO_DATA, transform=transform, latlon=False)
    area = flow.upstream_area(unit="m2")
    # The survey levels rivers and ponds, so perfectly flat ground is open water.
    water = maximum_filter(ground, 7) - minimum_filter(ground, 7) < 0.001
    return [
        (
            to_lng_lat(LineString(soften(feature["geometry"]["coordinates"])).simplify(1.5)),
            {"source": "lidar", "kind": "channel", "name": None},
        )
        for feature in flow.streams((area > CHANNEL_M2) & ~water)
        if len(feature["geometry"]["coordinates"]) > 1
    ]


def fetch(url: str, **query: str) -> bytes:
    with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(query)}", timeout=120) as response:
        return response.read()


def mapped_streams() -> list[tuple[LineString, dict]]:
    found = json.loads(
        fetch(
            HYDRO,
            where="1=1",
            geometry=",".join(map(str, AREA)),
            geometryType="esriGeometryEnvelope",
            inSR="4326",
            outSR="4326",
            outFields="featuretypelabel,gnisidlabel",
            f="geojson",
        )
    )
    return [
        (
            LineString([point[:2] for point in feature["geometry"]["coordinates"]]),
            {
                "source": "usgs",
                "kind": "river"
                if feature["properties"]["featuretypelabel"] == "Waterbody Connector"
                else "stream",
                "name": feature["properties"].get("gnisidlabel"),
            },
        )
        for feature in found["features"]
        if feature["geometry"]["type"] == "LineString"
    ]


def write_elevation(ground: np.ndarray, transform: Affine) -> None:
    """Whole centimeters, each row stored as steps from the cell before, so it packs small."""
    west, south, east, north = AREA
    grid = np.zeros((GRID_CELLS, GRID_CELLS), "float32")
    reproject(
        gaussian_filter(ground, 1),
        grid,
        src_transform=transform,
        src_crs=UTM,
        dst_transform=rasterio.transform.from_bounds(west, south, east, north, GRID_CELLS, GRID_CELLS),
        dst_crs="EPSG:4326",
        resampling=Resampling.bilinear,
    )
    centimeters = np.round(grid * 100).astype("int32")
    steps = np.diff(centimeters, axis=1, prepend=0).astype("<i2")
    (ROOT / "data/elevation.bin").write_bytes(zlib.compress(steps.tobytes(), 9))
    header = {
        "source": "USGS 1 m lidar: ME_SouthCentral_B22 (2022), ME_MidCoast_2021_B21 at the northeast edge",
        **BOUNDS,
        "rows": GRID_CELLS,
        "columns": GRID_CELLS,
    }
    (ROOT / "data/elevation.json").write_text(json.dumps(header, indent=2) + "\n")


def save_photo(url: str, bounds: dict[str, float], file: Path) -> None:
    """Asks for the photo in the map's own projection, so its corners line up with the box."""
    west, south, east, north = transform_bounds(
        "EPSG:4326", "EPSG:3857", bounds["west"], bounds["south"], bounds["east"], bounds["north"]
    )
    height = round(PHOTO_PX * (north - south) / (east - west))
    photo = fetch(
        url,
        bbox=f"{west},{south},{east},{north}",
        bboxSR="3857",
        imageSR="3857",
        size=f"{PHOTO_PX},{height}",
        format="jpg",
        f="image",
    )
    if not photo.startswith(b"\xff\xd8"):
        raise SystemExit(f"No photo from {url}")
    file.write_bytes(photo)


def main() -> None:
    with ThreadPoolExecutor() as pool:
        wide = pool.submit(save_photo, SUMMER, BOXES["wide"], ASSETS / "aerial-wide.jpg")
        lidar, mapped, photo = (
            pool.submit(read_lidar),
            pool.submit(mapped_streams),
            pool.submit(save_photo, LEAF_OFF, BOUNDS, ROOT / "data/leafoff-2013.jpg"),
        )
        photo.result()
        wide.result()
        ground, transform = lidar.result()
        streams = features([*mapped.result(), *find_channels(ground, transform)])
    Image.fromarray(to_map(draw_relief(ground), transform)).save(
        ASSETS / "relief.jpg", quality=78, optimize=True, progressive=False
    )
    contours = draw_contours(ground, transform)
    (DATA / "contours.json").write_text(json.dumps(contours, separators=(",", ":")) + "\n")
    (DATA / "streams.json").write_text(json.dumps(streams, separators=(",", ":")) + "\n")
    write_elevation(ground, transform)
    print(
        f"Ground {ground.min() * FEET:.0f}-{ground.max() * FEET:.0f} ft, "
        f"{len(contours['features'])} contours, {len(streams['features'])} streams and channels"
    )


if __name__ == "__main__":
    main()
