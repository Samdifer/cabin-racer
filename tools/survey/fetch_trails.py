import json, math
from pathlib import Path

import requests

cache = Path('trail-source')
cache.mkdir(exist_ok=True)
osm = 'https://api.openstreetmap.org/api/0.6/map.json'
cpw = 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/ArcGIS/rest/services/CPWAdminData/FeatureServer/15/query'
forest = 'https://apps.fs.usda.gov/arcx/rest/services/EDW/'
bbox = '-107.074,40.699,-106.899,40.852'


def fetch(path, url, **params):
    if not path.is_file():
        r = requests.get(url, params=params, headers={'User-Agent':'CabinRacerTerrainBuild/1.0'}, timeout=120)
        r.raise_for_status()
        data = r.json()
        check(data)
        if 'features' in data:
            expected = query(url, **(params | dict(f='json', returnCountOnly='true', returnGeometry='false')))
            assert len(data['features']) == expected['count']
        path.write_bytes(r.content)


def check(data):
    if 'error' in data or data.get('exceededTransferLimit') or data.get('properties', {}).get('exceededTransferLimit'):
        raise RuntimeError(data.get('error', 'Partial response from geodata service'))


def query(url, **params):
    response = requests.post(url, data=params, timeout=120)
    response.raise_for_status()
    data = response.json()
    check(data)
    return data


def agency(name, service, layer, bounds):
    path = cache / (name + '.geojson')
    if path.exists():
        return
    url = f'{forest}{service}/MapServer/{layer}/query'
    area = dict(where='1=1', geometry=','.join(map(str, bounds)), geometryType='esriGeometryEnvelope',
                inSR=4326, spatialRel='esriSpatialRelIntersects')
    count = query(url, f='json', returnCountOnly='true', **area)['count']
    ids = sorted(query(url, f='json', returnIdsOnly='true', **area)['objectIds'] or [])
    assert len(ids) == len(set(ids)) == count
    features = []
    for i in range(0, len(ids), 200):
        data = query(url, f='geojson', objectIds=','.join(map(str, ids[i:i+200])), outFields='*',
                     outSR=4326, returnGeometry='true', geometryPrecision=7)
        features.extend(data['features'])
    assert len(features) == count
    path.write_text(json.dumps(dict(type='FeatureCollection', features=features)))


if __name__ == '__main__':
    fetch(cache / 'whole.json', osm, bbox=bbox)
    fetch(cache / 'cpw.geojson', cpw, f='geojson', where='1=1', geometry=bbox,
          geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, outFields='*', returnGeometry='true')
    lat, lon = 40.784977, -106.976053
    kx = 111320 * math.cos(math.radians(lat))
    bounds = [lon-8130.4/kx, lat-9412/111132, lon+6258.4/kx, lat+7300/111132]
    agency('trails', 'EDW_TrailNFSPublish_01', 0, bounds)
    agency('roads', 'EDW_RoadBasic_01', 0, bounds)
    agency('roads_closed_motorized', 'EDW_RoadBasic_01', 1, bounds)
