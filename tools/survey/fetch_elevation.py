"""Bare-earth DTM of the Sand Mountain area from USGS 3DEP 1 m lidar tiles (public domain)."""
import math, numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, transform_bounds, Resampling
from rasterio.windows import Window, from_bounds

LAT, LON = 40.784977, -106.976053
KX, KY = 111320*math.cos(math.radians(LAT)), 111132
X0, N0, RES, COLS, ROWS = -8000.0, 700.0, 2.5, 2141, 2561
T = Affine(RES/KX, 0, LON+(X0-RES/2)/KX, 0, -RES/KY, LAT+(N0+RES/2)/KY)
B = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
TILES = [  # priority order: the 2020 project holds the summit; the 2024 gap project only fills holes
    "CO_NorthwestCO_2020_D20/TIFF/USGS_1M_13_x32y452_CO_NorthwestCO_2020_D20.tif",
    "CO_NorthwestCO_2020_D20/TIFF/USGS_1M_13_x33y452_CO_NorthwestCO_2020_D20.tif",
    "CO_CONMGaps_D24/TIFF/USGS_1M_13_x33y452_CO_CONMGaps_D24.tif"]
bounds = (T.c, T.f+T.e*ROWS, T.c+T.a*COLS, T.f)
out = np.full((ROWS, COLS), np.nan, "f4")
source = np.zeros((ROWS, COLS), "u1")
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=4, GDAL_HTTP_RETRY_DELAY=2):
    for k, name in enumerate(TILES, 1):
        with rasterio.open("/vsicurl/"+B+name) as d:
            l, b, r, t = transform_bounds("EPSG:4269", d.crs, *bounds, densify_pts=21)
            w = from_bounds(l-5, b-5, r+5, t+5, d.transform).round_offsets().round_lengths()
            w = w.intersection(Window(0, 0, d.width, d.height))
            a = d.read(1, window=w)
            part = np.full_like(out, np.nan)
            reproject(a, part, src_transform=d.window_transform(w), src_crs=d.crs, src_nodata=d.nodata,
                      dst_transform=T, dst_crs="EPSG:4269", dst_nodata=np.nan, resampling=Resampling.average)
        fill = np.isnan(out) & np.isfinite(part)
        both = np.isfinite(out) & np.isfinite(part)
        if both.any():
            e = part[both]-out[both]
            print(f"overlap with earlier tiles: {both.sum()} px, median {np.median(e):.3f} m, p95 |diff| {np.percentile(abs(e),95):.3f} m")
        out[fill], source[fill] = part[fill], k
        print(name, a.shape, "filled", int(fill.sum()))
print("missing fraction", float(np.isnan(out).mean()), "range", np.nanmin(out), np.nanmax(out))
assert np.isfinite(out).all()
np.savez_compressed("sand-dtm-2p5m.npz", elevation=out, source=source,
                    x_centres=X0+RES*np.arange(COLS), n_centres=N0-RES*np.arange(ROWS))
