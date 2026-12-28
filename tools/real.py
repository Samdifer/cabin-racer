"""Rebuild Whole Valley Realistic from local elevation, aerial, park and OpenStreetMap extracts.
Run from the game checkout with NumPy, SciPy, tifffile and Pillow. No network or live-file writes.
East and north in metres from the cabin. OSM data © OpenStreetMap contributors, ODbL.
"""
from pathlib import Path
import numpy as np, math, json, tifffile, gzip
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image
R=Path.home()/'.cabin-racer-valley'
LIVE=Path(__file__).resolve().parents[1]
LAT,LON=40.784977,-106.976053
KX,KY=111320*math.cos(math.radians(LAT)),111132
data={ (e['type'],e['id']):e for f in (R/'osm/valley.json',Path('shots/real-osm.json')) for e in json.loads(f.read_text())['elements'] }
node={i:((e['lon']-LON)*KX,(e['lat']-LAT)*KY) for (t,i),e in data.items() if t=='node'}
ways={i:e for (t,i),e in data.items() if t=='way'}
line=lambda i: np.array([node[n] for n in ways[i]['nodes'] if n in node])
trails=json.loads((R/'trails.json').read_text())

mountain=json.loads(Path("src/mountain.json").read_text())
CELL,COLS,ROWS,X0,Z0,STEP=2.4,3712,6880,-2750.4,-7200.,5.
CX,CN=X0+COLS*CELL/2,-Z0-ROWS*CELL/2
NX,NZ=int(COLS*CELL/STEP)+2,int(ROWS*CELL/STEP)+2
LAKE=2449.9
def join(*parts):
    p=np.concatenate(parts)
    return p[np.r_[True,np.linalg.norm(np.diff(p,axis=0),axis=1)>.1]]
def rounded(p):
    return np.round(p,1).tolist()
def smooth(p,amount):
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    s=np.linspace(0,d[-1],max(2,int(d[-1]/2.5)+1))
    v=np.column_stack([np.interp(s,d,a) for a in p.T])
    if len(s)>3:
        v=nd.gaussian_filter1d(v,amount/2.5,axis=0,mode="nearest")
        v[[0,-1]]=p[[0,-1]]
    return v
def reduce(p,error=.6):
    if len(p)<=2:return p
    v=p[-1]-p[0]
    t=(p-p[0])@v/max(.0001,v@v)
    distance=np.linalg.norm(p-p[0]-t.clip(0,1)[:,None]*v,axis=1)
    k=distance.argmax()
    if distance[k]<error:return p[[0,-1]]
    return np.concatenate([reduce(p[:k+1],error)[:-1],reduce(p[k:],error)])
def continuous(p,gap=2):
    length=np.linalg.norm(np.diff(p,axis=0),axis=1)
    assert length.max()<gap, (length.max(), p[length.argmax()])
# The drive, parking apron and last bend are estimates from overhead imagery.
drive=[[-19,5],[-18,-9],[-20,-19],[-19,-37],[-17,-54],[-16,-70],[-16,-85]]
quay=[[-461,-57],[-361,-64],[-315,-81],[-185,-96],[-85,-89],[-16,-85],[38,-83],[57,-83],[70,-89],[76,-104],[77,-156],[95,-172],[130,-179]]
west=join(drive[:-1],[[-19,-79],[-25,-85]],quay[4::-1])
c62=line(17140344)
start=np.argmin(np.linalg.norm(c62-west[-1],axis=1))
c129=join(*[line(i)[::-1] for i in (1575860912,963770586,963770587,963770585,256535878,17139267,17141250,256670581,256670585,273891626)])
out=np.argmin(np.linalg.norm(c129-[3432,1819],axis=1))
rh=np.argmin(np.linalg.norm(c129-[3080,2039],axis=1))
clockwise=join(west,c62[start:],line(273891625),line(864733989))
finish=join(c129[rh:out+1],line(963798527)[:3],[[3448,1861],[3441,1864]])
circuit=join(clockwise,c129,*[line(i) for i in (17140348,256670579,256670583)],c62[:start+1],west[::-1])
connection=[[-457,-56],[-440,12],[-425,116],[-413,238],[-410,315]]
single=join(connection,trails['SLs'],trails['SLe'],trails['RH'])
routes={}
for name,path in [('circuit',circuit),('road',join(clockwise,c129[:rh],finish)),('trail',join(west[:-1],[[-436,-59],[-445,-47]],single[1:],finish))]:
    assert np.max(np.linalg.norm(np.diff(path,axis=0),axis=1))<620
    p=smooth(path,6 if name=='trail' else 8)
    continuous(p,7)
    routes[name]=rounded(reduce(p,.32))
    print(name,'metres',round(np.linalg.norm(np.diff(p,axis=0),axis=1).sum()),'points',len(routes[name]))
Path('src/routes.json').write_text(json.dumps(routes,separators=(',',':'))+'\n')
roads=[]
def road(name,p,width,kind='road',turn=3):
    p=join(p)
    if len(p)<2:return
    p=reduce(smooth(p,turn),.45) if turn else p
    roads.append(dict(name=name,line=rounded(p),width=width,kind=kind))
highway={17140344,273891625,864733989,1575860912,963770586,963770587,963770585,256535878,17139267,17141250,256670581,256670585,273891626,17140348,256670579,256670583}
for i,e in ways.items():
    if i in highway:continue
    tags=e.get('tags',{}); h=tags.get('highway')
    if not h or i==17141191 or tags.get('area')=='yes' or h=='footway':continue
    name=tags.get('name','')
    if h=='path' and not name:continue
    path=line(i)
    if len(path)<2:continue
    width={'tertiary':8.8,'secondary':9.2,'residential':6,'track':4.4,'unclassified':6,'service':4.6,'path':2.9}.get(h,5)
    if h in ['secondary','tertiary']:width=9.2
    inner=(path[:,0]>X0+16)&(path[:,0]<X0+COLS*CELL-16)&(path[:,1]<-Z0-16)&(path[:,1]>-Z0-ROWS*CELL+16)
    for run in np.split(path,np.where(np.diff(inner))[0]+1):
        if len(run)<2 or not inner[np.where((path==run[0]).all(1))[0][0]]:continue
        road(name,run,width,'trail' if h=='path' else 'road',5 if width>7 else 2.5)
road("County roads 62 and 129",join(c62[start:],line(273891625),line(864733989),c129,*[line(i) for i in (17140348,256670579,256670583)],c62[:start+1]),9.2,'road',8)
road("The Quay",quay[4:],6.8)
road("Bob and Dody’s",west,7.5,'road',8)
road("Outpost pumps",join(c129[out-2:out],finish[-5:]),6.5,'road',7)
road("Lake single-track",join(west[-3:-1],[[-436,-59],[-445,-47]],single[1:],c129[rh:rh+2]),3.1,'trail',6)
road("West shore",trails['M'],3.1,'trail',8)
road("West connector",join(trails['SLw'],[[-1220,312],[-1394,287]]),3.1,'trail',6)
road("Quartz Creek",trails['Q'],3.1,'trail',9)
# A playable summit spur from Royal Flush Road. This is a game route.
road("Lookout switchbacks",[[4345,6396],[4340,6340],[4343,6280],[4305,6220],[4244,6170],[4224,6160],
    [4212,6174],[4227,6240],[4220,6300],[4128,6390],[4111,6460],[4120,6510],[4107,6530],
    [4093,6528],[4077,6515],[4012,6450],[3986,6400],[3980,6383],[3962,6383],[3943,6404],[3900,6432]],5.4,'summit',8)
for run in mountain['runs']:
    road(run['name'],run['line'],run['width'],'piste',12)
road("Village chair",[[2900,3040],[3038,3052],[3127,3067],[3225,3138],[3350,3200]],5.4)
# Rectangles follow the longest edge of each footprint. The lodge and two park buildings get their own meshes.
driveway_wings={
    461047837:{4566134072,4566134073,4566134079,4566134080,4566134083,4566134084},
    461138497:{4566831909,4566831910,4566831911,4566831912,4566831913,4566831914,4566831915,4566831916,4566831917},
    951326729:{8805598120,8805598125},
    459934481:{4556486672,4556486673},
}
buildings=[]
for i,e in ways.items():
    tags=e.get('tags',{})
    if not tags.get('building') or i in (256663621,842845921,963798526):continue
    if i in driveway_wings:
        wing=driveway_wings[i]
        if not wing.issubset(e['nodes']):raise ValueError(f"Recheck driveway clearance at OSM building {i}")
        p=np.array([node[n] for n in e['nodes'] if n not in wing])
    else:p=line(i)
    if len(p)<4:continue
    d=np.diff(p,axis=0);a,b=d[np.linalg.norm(d,axis=1).argmax()]
    yaw=math.atan2(b,a)
    rot=np.array([[math.cos(yaw),-math.sin(yaw)],[math.sin(yaw),math.cos(yaw)]])
    q=p@rot;size=np.ptp(q,axis=0)
    x,n=((q.max(0)+q.min(0))*.5)@rot.T
    if not (X0+40<x<X0+COLS*CELL-40 and Z0+40<-n<Z0+ROWS*CELL-40) or math.hypot(x,n)<34:continue
    if min(size)<2.6 or np.prod(size)<18:continue
    buildings.append([round(float(x),1),round(float(n),1),round(math.degrees(yaw),1),round(float(np.clip(size[0],4,38)),1),round(float(np.clip(size[1],3,25)),1),tags.get('name','')])
print(len(roads),'roads/trails',len(buildings),'additional buildings')

# Height data. Use the 4 m survey at the lake and the overlapping USGS tiles outside it.
def dem(f):
    with tifffile.TiffFile(f) as t:
        p=t.pages[0]; scale=p.tags['ModelPixelScaleTag'].value; tie=p.tags['ModelTiepointTag'].value
        a=p.asarray().astype('f4')
        a[a<1000]=np.nan
        return (a,(tie[3]-LON)*KX,(tie[4]-LAT)*KY,scale[0]*KX,scale[1]*KY)
def sample(d,x,n):
    a,x0,n0,dx,dn=d
    return nd.map_coordinates(a,np.broadcast_arrays((n0-n)/dn-.5,(x-x0)/dx-.5),order=1,mode="nearest")
lake=dem(R/'dem/rect.tif')
far=[dem(f) for f in (R/'dem').glob('far-*.tif')]
sand=dem(LIVE/'geo/raw/sand/dem-near.tif')
sky=dem(LIVE/'geo/raw/hahns/dem-far.tif')
def elevations(x,n):
    out=sample(sky,x,n[:,None])
    for d in far:
        a,left,top,dx,dn=d
        vx=(x>=left)&(x<left+dx*a.shape[1])
        vy=(n<=top)&(n>top-dn*a.shape[0])
        if vx.any() and vy.any():
            z=sample(d,x[vx],n[vy][:,None])
            out[np.ix_(vy,vx)]=np.where(np.isfinite(z),z,out[np.ix_(vy,vx)])
    blend(out,lake,x,n,65)
    blend(out,sand,x,n,85)
    assert np.isfinite(out).all()
    return out-LAKE
def blend(out,survey,x,n,feather):
    a,left,top,dx,dn=survey
    mx=np.minimum(x-left,left+dx*a.shape[1]-x)
    my=np.minimum(top-n,n-top+dn*a.shape[0])
    vx,vy=mx>0,my>0
    w=(np.minimum(mx[vx],my[vy,None])/feather).clip(0,1)
    out[np.ix_(vy,vx)]+=w*(sample(survey,x[vx],n[vy,None])-out[np.ix_(vy,vx)])
x,n=X0+np.arange(NX)*STEP,-Z0-np.arange(NZ)*STEP
land=elevations(x,n)
level=nd.binary_opening((land<.14)&(land>-.62),iterations=2)
labels,count=nd.label(level)
wet=np.isin(labels,np.where(np.bincount(labels.ravel())>6000)[0][1:])
assert wet.sum()>90000
land[wet]=0
print('elevation span',land.min(),land.max(),'ice km2',wet.sum()*STEP**2/1e6)
i,j=np.unravel_index(land.argmax(),land.shape)
print("high point",x[j],n[i],land[i,j]+LAKE)
assert math.hypot(x[j]-3916,n[i]-6415)<50
fx=(np.arange(512)-255.5)*48.05
ix=np.rint((np.arange(COLS)+.5)*CELL/STEP).astype(int)
iz=np.rint((np.arange(ROWS)+.5)*CELL/STEP).astype(int)
mask=wet[np.ix_(iz,ix)]
# Read crown centres from the aerial. Beyond its edge, use seeded stands and leave the summit bare.
rng=np.random.default_rng(62)
def canopy(rgb,west,north):
    r,g,b=[nd.gaussian_filter(rgb[:,:,c],1.4) for c in range(3)]
    lum=.3*r+.59*g+.11*b
    dark=np.clip((58-lum)/30,0,1)
    leaf=np.clip((g-r-6)/16,0,1)*np.clip((lum-52)/20,0,1)*np.clip((92-lum)/20,0,1)
    score=np.maximum(dark,leaf*.55)+rng.random(lum.shape,dtype='f4')*.12
    y0,x0=np.nonzero((score==nd.maximum_filter(score,10))&(score>.42))
    return np.column_stack([west+x0+.5,north-y0-.5,(leaf[y0,x0]*.55>dark[y0,x0]).astype(int),np.minimum(255,score[y0,x0]*200)])
aerial=Image.open(R/'aerial/rect.png').convert('RGB')
aw,ah=aerial.size
trees=[]
for top in range(0,ah,512):
    bottom=min(ah,top+512);pad=max(0,top-24)
    rgb=np.asarray(aerial.crop((0,pad,aw,min(ah,bottom+24))),dtype='f4')
    crowns=canopy(rgb,-3320,5140.8-pad)
    off=5140.8-crowns[:,1]
    trees.append(crowns[(off>=top)&(off<bottom)])
aerial.close()
tx=rng.uniform(X0,X0+COLS*CELL,490000);tn=rng.uniform(-Z0-ROWS*CELL,-Z0,490000)
cover=nd.gaussian_filter(rng.random((NZ//20+1,NX//20+1)),1)
inside=((tx>aw-3320)|(tn>5140)|(tn<5141-ah))&(cover[((-Z0-tn)/100).astype(int),((tx-X0)/100).astype(int)]>.457)
trees.append(np.column_stack([tx[inside],tn[inside],rng.random(inside.sum())<.15,rng.uniform(40,236,inside.sum())]))
T=np.concatenate(trees); del trees
margin=T[(T[:,0]<=X0+15)&(T[:,1]<=5140.8)&(T[:,1]>=5140.8-ah)]
tx,tn=T[:,:2].T; keep=(tx>X0+15)&(tx<X0+COLS*CELL-15)&(tn<-Z0-15)&(tn>-Z0-ROWS*CELL+15)&((np.abs(tx)>108)|(np.abs(tn)>90))
T=T[keep]; tx,tn=T[:,:2].T
ci=np.rint((tx-X0)/STEP).astype(int);cj=np.rint((-tn-Z0)/STEP).astype(int)
T=T[(land[cj,ci]<595)&~nd.binary_dilation(wet,iterations=1)[cj,ci]]
samples=[smooth(np.array(r['line']),1) for r in roads]
width=np.concatenate([np.full(len(v),r['width']*.5+2.6) for r,v in zip(roads,samples)])
dist,k=cKDTree(np.concatenate(samples)).query(T[:,:2])
keep=(dist>width[k])&(rng.random(len(T))<np.interp(dist,[0,32,110,380,2800],[.77,.7,.32,.135,.055]))
for x0,n0 in mountain['stations']:
    keep &= np.hypot(T[:,0]-x0,T[:,1]-n0)>22
T=T[keep]
T=T[np.lexsort((T[:,0],T[:,1]//64))]

west_columns=1600
west_m=west_columns*CELL
extra=round(west_m/STEP)
assert extra*STEP==west_m
new_x=X0+np.arange(-extra,0)*STEP
land=np.column_stack((elevations(new_x,n),land))
mask=np.pad(mask,((0,0),(west_columns,0)))
lake_grid_west=X0
lake_grid_center=CX
X0-=west_m
CX-=west_m/2
COLS+=west_columns
NX+=extra
skyline=elevations(CX+fx,CN-fx)

road("Mill Creek",[
    [-2716.1,-145.3],[-2736,-153],[-2870,-202],[-2944,-240],[-3020,-309],[-3072,-358],
    [-3150,-364],[-3296,-359],[-3446,-367],[-3553,-327],[-3658,-298],[-3772,-291],
    [-3866,-264],[-3929,-229],
],6.8,'trail',10)
road("Sand Mountain",[
    [-3929,-229],[-4074,-99],[-4123,-72],[-4224,-54],[-4420,-132],
    [-4501,-139],[-4640,-117],[-4725,-92],[-4812,-5],[-4848,114],[-4946,170],
    [-5081,213],[-5367,298],[-5431,334],[-5593,303],[-5751,256],[-5846,248],
    [-5874,231],[-5875,217],[-5858,188],[-5798,155],[-5756,153],[-5740,141],
    [-5745,125],[-5868,119],[-5998,69],[-6138,9],
    [-6192,-27],[-6276,-115],[-6327,-205],[-6348,-291],[-6333,-358],
    [-6288,-393],[-6232,-420],[-6198,-460],[-6211,-530],[-6328,-648],[-6370,-736],
    [-6363,-808],[-6268,-911],[-6184,-993],[-6180,-1124],[-6249,-1261],[-6285,-1360],
    [-6250,-1486],[-6140,-1630],[-6110,-1740],[-6045,-1889],[-6015,-2032],[-6088,-2121],
    [-6218,-2213],[-6277,-2302],[-6256,-2371],[-6250,-2490],[-6238,-2605],[-6220,-2709],
    [-6210,-2760],[-6240,-2810],[-6230,-2840],[-6275,-2890],[-6300,-2930],[-6280,-2990],
    [-6240,-3090],[-6220,-3140],[-6200,-3190],[-6160,-3250],[-6110,-3290],[-6090,-3320],
    [-6020,-3370],[-5990,-3380],[-5950,-3358],
],6.8,'trail',13)
road("Aspen Bowl",[
    [-3929,-229],[-3961,-218],[-3988,-223],[-4003,-237],[-4049,-357],
    [-4206,-456],[-4375,-552],[-4600,-721],[-4656,-813],
    [-4640,-955],[-4705,-1170],[-4830,-1220],[-4930,-1268],[-5031,-1400],[-5078,-1588],
    [-5173,-1622],[-5332,-1611],[-5533,-1690],[-5755,-1765],[-5942,-1792],
    [-5992,-1815],[-6024,-1846],[-6046,-1889],
],5.8,'trail',13)

rng=np.random.default_rng(42)
tx=rng.uniform(X0+15,lake_grid_west+15,230000)
tn=rng.uniform(-Z0-ROWS*CELL+15,-Z0-15,len(tx))
site=json.loads((LIVE/'geo/raw/sand/site.json').read_text())
sx,sn=(site['lon']-LON)*KX,(site['lat']-LAT)*KY
cover=nd.gaussian_filter(rng.random((NZ//20+1,extra//20+2)),1)
stands=nd.map_coordinates(cover,[(-Z0-tn)/100,(tx-X0)/100],order=1,mode='nearest')>.452
stands&=(np.abs(tx-sx)>1024)|(np.abs(tn-sn)>1024)
stands&=(tx < -3320)|(tn>5140)|(tn<5141-ah)
fill=np.column_stack([tx[stands],tn[stands],rng.random(stands.sum())<.2,rng.uniform(40,230,stands.sum())])

with Image.open(LIVE/'geo/raw/sand/aerial.png') as aerial:
    woods=canopy(np.asarray(aerial.convert('RGB'),dtype='f4'),sx-1024,sn+1024)
W=np.vstack((margin,woods,fill))
W=W[(W[:,0]>X0+15)&(W[:,0]<lake_grid_west+15)&(W[:,1]<-Z0-15)&(W[:,1]>-Z0-ROWS*CELL+15)]
elev=nd.map_coordinates(land,[(-Z0-W[:,1])/STEP,(W[:,0]-X0)/STEP],order=1)
trails_west=[smooth(np.array(r['line']),1) for r in roads if min(p[0] for p in r['line'])<lake_grid_west+35]
dist,_=cKDTree(np.concatenate(trails_west)).query(W[:,:2])
keep=(dist>7.3)&(elev<750)&(rng.random(len(W))<np.interp(dist,[0,30,120,380,2400],[.92,.87,.55,.28,.10]))
W=W[keep]
T=np.vstack((T,W[np.lexsort((W[:,0],W[:,1]//64))]))
print(len(T),'trees, including',len(W),'in the west')
i,j=np.unravel_index(land.argmax(),land.shape)
print('Sand Mountain',new_x[j],n[i],land[i,j]+LAKE)
assert math.hypot(new_x[j]+5945,n[i]+3355)<25

assert np.max(np.abs(T[:,:2]-[CX,CN]))*3<32767
def packed(a,delta2=False):
    q=np.round((a+520)*16).astype('i4')
    assert q.min()>=0 and q.max()<65536
    d=np.diff(q,axis=1,prepend=0)
    if delta2:
        d=np.diff(d,axis=0,prepend=0)
        assert np.max(np.abs(d))<32768
        d=(d<<1)^(d>>31)
    else:
        d[1:,0]=np.diff(q[:,0])
    return np.concatenate([(d&255).astype('u1').ravel(),((d>>8)&255).astype('u1').ravel()])
pos=np.round((T[:,:2]-[lake_grid_center,CN])*3)
pos[:,0]+=round((lake_grid_center-CX)*3)
parts={'near':packed(land,True),'far':packed(skyline),'lake':np.packbits(mask),
    'treePos':pos.astype('<i2'),'treeKind':T[:,2].astype('u1'),'treeSize':T[:,3].astype('u1')}
head=dict(site='Whole Valley Realistic',lake=0,iceAt=0,base=-520,nearScale=16,farScale=16,
    grid=dict(cols=COLS,rows=ROWS,x0=X0,z0=Z0,step=STEP,nx=NX,nz=NZ,cell=CELL,treeScale=3,delta2=True),
    roads=roads,buildings=buildings,creek=[],parts={})
blob=bytearray()
for k,a in parts.items():
    blob.extend(b'\0'*(-len(blob)%4))
    head['parts'][k]=[len(blob),a.size,a.dtype.str]
    blob.extend(a.tobytes())
header=json.dumps(head,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
binary=gzip.compress(len(header).to_bytes(4,'little')+header+blob,7,mtime=0)
Path('src/real.bin').write_bytes(binary)
print(len(binary),'compressed bytes')
