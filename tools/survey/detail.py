from pathlib import Path
import math
import numpy as np
from scipy.ndimage import map_coordinates

def grid(path):
    with np.load(path) as src:
        terrain = src['elevation']
        x, n = src['x_centres'], src['n_centres']
    assert terrain.shape == (len(n),len(x)) and np.isfinite(terrain).all()
    def sample(east, north):
        return map_coordinates(terrain, np.broadcast_arrays((north-n[0])/(n[1]-n[0]), (east-x[0])/(x[1]-x[0])), order=1, mode='nearest')
    return sample

def detail(path, land, x0, z0, cell, step, lake):
    west, east, south, north = -7980, -2680, -5660, 680
    col,row = math.ceil((west-x0)/cell),math.ceil((-north-z0)/cell)
    cols,rows = math.floor((east-x0)/cell)-col,math.floor((-south-z0)/cell)-row
    at=dict(col=col, row=row, cols=cols, rows=rows)
    x=x0+(col+np.arange(cols)+.5)*cell
    n=-z0-(row+np.arange(rows)+.5)*cell
    survey=grid(path)
    out=np.empty((rows,cols),'f4')
    for j in range(0,rows,128):
        y=n[j:j+128,None]
        coarse=map_coordinates(land,np.broadcast_arrays((-y-z0)/step,(x-x0)/step),order=1)
        target=survey(x,y)-lake
        edge=np.minimum(np.minimum(x-x[0],x[-1]-x),np.minimum(n[0]-y,y-n[-1]))
        t=(edge/100).clip(0,1)
        out[j:j+128]=coarse+(target-coarse)*t*t*(3-2*t)
    return at,out

def summit(path):
    lat,lon=40.751883,-107.040783
    k=111320*math.cos(math.radians(40.784977))
    scale=k/(111320*math.cos(math.radians(lat)))
    x0,n0=(lon+106.976053)*k,(lat-40.784977)*111132
    m=(np.arange(1024)-511.5)*2
    near=grid(path)(x0+m*scale,n0-m[:,None])
    return near,(x0-1024*scale,n0-1024,x0+1024*scale,n0+1024),scale
