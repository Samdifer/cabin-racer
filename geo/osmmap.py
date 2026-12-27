import json, math
from pathlib import Path
from PIL import Image, ImageDraw
R=Path(__file__).parent/'raw'; s=json.loads((R/'site.json').read_text()); KX=111320*math.cos(math.radians(s['lat'])); KY=111132
P=lambda p:((p['lon']-s['lon'])*KX+1024,1024-(p['lat']-s['lat'])*KY)
a=Image.open(R/'aerial.png').convert('RGB'); d=ImageDraw.Draw(a); C={'highway':'#ff3','building':'#f0f','natural':'#3cf','waterway':'#08f'}
from collections import Counter
c=Counter()
def draw(g,k,t):
    pts=[P(p) for p in g]
    if len(pts)>1: d.line(pts,fill=C[k],width=3)
for e in json.loads((R/'osm.json').read_text())['elements']:
    t=e.get('tags',{}); k=next((k for k in C if k in t),None)
    if not k: continue
    c[(k,t[k],t.get('name'))]+=1
    if 'geometry' in e: draw(e['geometry'],k,t)
    for m in e.get('members',[]):
        if 'geometry' in m: draw(m['geometry'],k,t)
d.ellipse((1024-805,1024-805,1024+805,1024+805),outline='#f33',width=4)
for v in range(0,2048,256): d.line((v,0,v,2048),fill='#fff8',width=1); d.line((0,v,2048,v),fill='#fff',width=1); d.text((v+3,3),str(v-1024),fill='#fff'); d.text((3,v+3),str(1024-v),fill='#fff')
a.resize((1400,1400)).save(R/'map-check.jpg',quality=85)
for k,v in c.items(): print(v,*k)
for e in json.loads((R/'names.json').read_text())['elements']: x,y=P(e); print(e['tags'].get('name'),e['tags'].get('ele'),round(x-1024),round(1024-y))
