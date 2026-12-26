# water surfaces of the city from Sentinel-2 (5 May 2026): whatever is dark in the near infrared and joined to a mapped river, stream or lake -> raw/atlas/water.json
import os,cv2,numpy as np,json,shapely; from geo import *; from shapely.geometry import Polygon,LineString,MultiPolygon; from shapely.ops import unary_union; from shapely import STRtree
S=Scene('city'); m=5; x0,z0,x1,z1=-9400,-9200,12100,7500; K=89245.6
r=lambda f:warp(Raster(f,S),x0,z0,x1,z1,m).astype(np.float32)
s=r('s2_city_2026-05-05.npz'); n=r('s2nir_city_2026-05-05.npz')/1e4; rd=s[...,0]/255*.35; g=s[...,1]/255*.35; b=s[...,2]/255*.35
nv=(n-rd)/np.maximum(.03,n+rd); vis=(rd+g+b)/3
P=lambda gg:np.round([(((p['lon']-119.125)*K-x0)/m,(-(p['lat']-36.7075)*110977-z0)/m) for p in gg]).astype(np.int32)
A=json.load(open('../../raw/city/areas.json'))['elements']; RD=json.load(open('../../raw/city/roads.json'))['elements']
L=np.zeros(n.shape,np.uint8); M=L.copy(); near=L.copy()
for e in A:
    t=e.get('tags') or {}
    if t.get('natural')=='water':
        G=[(e['geometry'],0)] if e.get('geometry') else [(q['geometry'],q.get('role')=='inner') for q in e.get('members',[]) if q.get('geometry')]
        for q,i in sorted(G,key=lambda a:a[1]): cv2.fillPoly(M,[P(q)],0 if i else 255)
    if t.get('waterway') in ('river','stream','canal','drain','ditch') and not t.get('tunnel') and e.get('geometry'): w=t['waterway']; cv2.polylines(L,[P(e['geometry'])],False,255,5 if w=='river' else 3); cv2.polylines(near,[P(e['geometry'])],False,255,90 if w=='river' else 36)
near=cv2.dilate(near|M,np.ones((9,9)))
core=cv2.erode(M,np.ones((5,5)))>0; print('mapped water: nir',np.percentile(n[core],[25,50,75,90]).round(3),'ndvi',np.percentile(nv[core],[25,50,75,90]).round(2),'vis',np.percentile(vis[core],[5,25,50,75,90]).round(3))
sc=np.minimum((.135-n)/.05,(.34-nv)/.16); sc=np.minimum(sc,(.115-vis)/.03); sc=np.clip(sc,-2,2)      # > 0: water
sc=cv2.GaussianBlur(sc,(0,0),.7); k=((sc>0)&(near>0)).astype(np.uint8); k=cv2.morphologyEx(k,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3)))
c,lab,st,_=cv2.connectedComponentsWithStats(k,connectivity=8); hit=np.bincount(lab[(L>0)|(M>0)],minlength=c); ok=np.zeros(c,bool); ok[1:]=(hit[1:]>12)&(st[1:,4]*25>900); q=ok[lab]
F=np.where(cv2.dilate(q.astype(np.uint8),np.ones((3,3)))>0,sc,-1.5).astype(np.float32); up=4; F=cv2.resize(F,None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC); F=cv2.GaussianBlur(F,(0,0),2.2); H=(F>0).astype(np.uint8); cs,hy=cv2.findContours(H,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); u=m/up; PS=[]
T=lambda c_:np.stack([x0+(c_[:,0,0]+.5)*u,z0+(c_[:,0,1]+.5)*u],1)
for i,c_ in enumerate(cs):
    if hy[0][i][3]>=0 or len(c_)<12: continue
    hs=[]; j=hy[0][i][2]
    while j>=0:
        if len(cs[j])>12: hs.append(T(cs[j]))
        j=hy[0][j][0]
    p=Polygon(T(c_),hs).buffer(0)
    if p.area>700: PS.append(p)
W=unary_union(PS); print('seen',len(PS),round(W.area/1e6,2),'km2')
# lanes that are not bridges and houses stay dry
RW=dict(motorway=17,trunk=26,primary=24,secondary=19,tertiary=14,residential=9,unclassified=9,service=6); dry=[]
for e in RD:
    t=e['tags']; h=t.get('highway')
    if not e.get('geometry') or len(e['geometry'])<2 or t.get('bridge') not in (None,'no') or t.get('tunnel') or not h: continue
    dry.append(LineString([((p['lon']-119.125)*K,-(p['lat']-36.7075)*110977) for p in e['geometry']]).buffer(RW.get(h,3.4)/2+1.5,quad_segs=1))
for r_ in json.load(open('../../raw/atlas/city.json')): 
    p=Polygon(np.array(r_[5]).reshape(-1,2)/10); dry.append(p.buffer(0).buffer(2,quad_segs=1))
t=STRtree(dry); out=[]
MP=unary_union([Polygon([((p['lon']-119.125)*K,-(p['lat']-36.7075)*110977) for p in e['geometry']]).buffer(0) for e in A if (e.get('tags') or {}).get('natural')=='water' and len(e.get('geometry') or [])>3])
for p in (W.geoms if W.geom_type!='Polygon' else [W]):
    j=t.query(p); d=p.difference(unary_union([dry[i] for i in j])) if len(j) else p; d=d.buffer(-1.5).buffer(3).buffer(-1.5).simplify(1.1)
    for g_ in (d.geoms if hasattr(d,'geoms') else [d]):
        if g_.geom_type!='Polygon' or g_.area<500: continue
        g_=Polygon(g_.exterior,[h for h in g_.interiors if Polygon(h).area>60]); out.append([[round(v*10) for c in g_.exterior.coords[:-1] for v in c]]+[[round(v*10) for c in h.coords[:-1] for v in c] for h in g_.interiors])
json.dump(out,open('../../raw/atlas/water.json','w'),separators=(',',':')); print(len(out),'surfaces',sum(len(a) for r_ in out for a in r_)//2,'points',os.path.getsize('../../raw/atlas/water.json')//1024,'KB')
v=np.clip(s*1.35,0,255).astype(np.uint8)
def pan(X0,Z0,w,h,f):
    a=v[int((Z0-z0)/m):int((Z0+h-z0)/m),int((X0-x0)/m):int((X0+w-x0)/m)][...,::-1]; a=cv2.resize(a,None,fx=f,fy=f,interpolation=cv2.INTER_CUBIC); c=a.copy()
    for r_ in out:
        for q_ in r_: cv2.polylines(c,[np.round((np.array(q_).reshape(-1,2)/10-[X0,Z0])/m*f).astype(np.int32)],True,(0,90,255),2)
    return np.hstack([a,c])
cv2.imwrite('water2.jpg',np.vstack([pan(8300,-2900,1500,1500,3),pan(-3600,3300,1500,1500,3)]),[1,86])
c=v[...,::-1].copy()
for r_ in out: cv2.fillPoly(c,[np.round((np.array(q_).reshape(-1,2)/10-[x0,z0])/m).astype(np.int32) for q_ in r_],(255,80,0))
cv2.imwrite('water.jpg',cv2.resize(c,None,fx=.42,fy=.42,interpolation=cv2.INTER_AREA),[1,88])
