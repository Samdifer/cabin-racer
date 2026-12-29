from pathlib import Path
import csv, math, numpy as np, rasterio, requests
from pyproj import Transformer

HERE = Path.cwd()
RAW = HERE / 'raw'
LAT, LON = 40.784977, -106.976053
KX, KY = 111320 * math.cos(math.radians(LAT)), 111132
W, S, E, N = -8030.4, -9312.0, 6158.4, 7200.0
ORIGIN = -2362425, 221265  # corner of the LANDFIRE CONUS grid, EPSG:5070
TABLE = 'https://landfire.gov/sites/default/files/CSV/2024/LF2024_EVT.csv'
SERVICE = 'https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2024/LF2024_{}_CONUS/ImageServer/exportImage'
to_albers = Transformer.from_crs(4326, 5070, always_xy=True)


def albers(x, n):
    return to_albers.transform(LON + np.asarray(x) / KX, LAT + np.asarray(n) / KY)


def download(name, url, magic, **params):
    path = RAW / name
    if not path.exists():
        r = requests.get(url, params=params, timeout=180)
        r.raise_for_status()
        if not r.content.startswith(magic):
            raise RuntimeError(f'unexpected reply for {name}: {r.content[:200]!r}')
        path.write_bytes(r.content)
    return path


def window():
    t = np.linspace(0, 1, 101)
    x = np.r_[W + (E-W)*t, W + (E-W)*t, np.full(101, W), np.full(101, E)]
    n = np.r_[np.full(101, S), np.full(101, N), S + (N-S)*t, S + (N-S)*t]
    a = np.column_stack(albers(x, n))
    lo = np.floor((a.min(0) - ORIGIN) / 30 - 3) * 30 + ORIGIN
    hi = np.ceil((a.max(0) - ORIGIN) / 30 + 3) * 30 + ORIGIN
    return [int(v) for v in (*lo, *hi)]


def layer(product, box):
    size = (box[2]-box[0])//30, (box[3]-box[1])//30
    path = download(f'LF2024_{product}.tif', SERVICE.format(product), (b'II', b'MM'),
        bbox=','.join(map(str, box)), bboxSR=5070, imageSR=5070, size='%d,%d' % size,
        format='tiff', pixelType='S16', interpolation='RSP_NearestNeighbor', f='image')
    with rasterio.open(path) as d:
        assert (d.crs.to_epsg(), d.res, d.bounds[:], (d.width, d.height)) == (5070, (30, 30), tuple(box), size)
        return d.read(1)


def stands(table, evt, treed):
    from scipy.ndimage import distance_transform_edt
    with open(table, encoding='utf-8-sig') as f:
        rows = {int(r['VALUE']): r for r in csv.DictReader(f)}
    out = np.zeros(evt.shape, 'u1')
    for code in np.unique(evt[treed]):
        name, sub = rows[int(code)]['EVT_NAME'], rows[int(code)]['EVT_SBCLS']
        if 'tree canopy' not in sub: continue
        if 'Aspen-Mixed Conifer' in name or sub.startswith('Mixed') and 'Riparian' not in name: stand = 6
        elif 'Foothill Riparian Woodland' in name: stand = 7
        elif sub.startswith('Deciduous'): stand = 5
        elif 'Lodgepole' in name: stand = 2
        elif any(k in name for k in ('Ponderosa', 'Limber', 'Juniper')): stand = 4
        elif 'Spruce-Fir' in name or 'Riparian Woodland' in name: stand = 1
        else: stand = 3
        out[evt == code] = stand
        print(f'{code} {name}: {np.count_nonzero(treed & (evt == code))} treed cells, stand {stand}')
    i, j = distance_transform_edt(out == 0, return_distances=False, return_indices=True)
    print(np.count_nonzero(treed & (out == 0)), 'treed cells took the type of their nearest forest')
    return np.where(treed, out[i, j], 0)


def main():
    RAW.mkdir(exist_ok=True)
    box = window()
    cover, height, evt = (layer(p, box) for p in ('CC', 'CH', 'EVT'))
    assert min(cover.min(), height.min(), evt.min()) >= 0 and ((cover > 0) == (height > 0)).all()
    from forest import basis
    j, i = (v.ravel() for v in np.meshgrid(np.linspace(0, cover.shape[1], 80), np.linspace(0, cover.shape[0], 80)))
    lon, lat = to_albers.transform(box[0] + 30*j, box[3] - 30*i, direction='INVERSE')
    valley = np.column_stack([(lon-LON)*KX, (lat-LAT)*KY])
    fit = np.linalg.lstsq(basis(j, i), valley, rcond=None)[0]
    error = np.hypot(*(basis(j, i) @ fit - valley).T).max()
    print(f'reprojection error at most {error*1000:.1f} mm')
    assert error < .05
    np.savez_compressed(HERE / 'forest.npz', cover_pct=cover.astype('u1'), height_dm=height.astype('u2'),
        stand=stands(download('LF2024_EVT.csv', TABLE, b'VALUE,'), evt, cover > 0), to_valley=fit,
        source='LANDFIRE LF2024 CC, CH, EVT. USGS, USDA Forest Service, DOI. Public domain.')
    print('forest.npz', (HERE / 'forest.npz').stat().st_size, 'bytes, cells', cover.shape)


if __name__ == '__main__':
    main()
