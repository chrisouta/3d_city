"""Shared by the satellite scripts: folders, projections, and rasters read in world metres."""
import os, sys, json, math
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = os.path.join(ROOT, 'raw', 'sat'); ATLAS = os.path.join(ROOT, 'raw', 'atlas')
import numpy as np
from pyproj import Transformer
os.makedirs(WORK, exist_ok=True); os.makedirs(ATLAS, exist_ok=True)
ORG={'city':(36.7075,119.125),'binhai':(37.108763,119.179351)}
class Scene:                                  # world metres (x east, z south) <-> lon/lat, as in tools/build_city.py
    def __init__(s,n): s.n=n; s.la,s.lo=ORG[n]; s.kx=111319.5*math.cos(math.radians(s.la)); s.kz=110977.0
    def ll(s,x,z): return s.lo+np.asarray(x)/s.kx, s.la-np.asarray(z)/s.kz
    def xz(s,lon,lat): return (np.asarray(lon)-s.lo)*s.kx, -(np.asarray(lat)-s.la)*s.kz
_t={}
def tf(a,b): return _t.setdefault((a,b),Transformer.from_crs(a,b,always_xy=True))
class Raster:
    def __init__(s,fn,scene):
        d=np.load(os.path.join(WORK,fn)); s.a=d['a']; s.t=d['t']; s.crs=str(d['crs']); s.sc=scene
    def px(s,x,z):
        lon,lat=s.sc.ll(x,z); X,Y=tf('EPSG:4326',s.crs).transform(lon,lat); t=s.t; return (X-t[2])/t[0],(Y-t[5])/t[4]
    def at(s,x,z,fill=0):
        c,r=s.px(x,z); c=np.floor(c).astype(int); r=np.floor(r).astype(int); a=s.a if s.a.ndim==2 else s.a.transpose(1,2,0); ok=(c>=0)&(r>=0)&(c<a.shape[1])&(r<a.shape[0]); o=np.full(np.shape(c)+a.shape[2:],fill,a.dtype); o[ok]=a[r[ok],c[ok]]; return o
def warp(r,x0,z0,x1,z1,m):                    # north-up picture of a world box, m metres a pixel
    import cv2
    w,h=int((x1-x0)/m),int((z1-z0)/m); X,Z=np.meshgrid(x0+(np.arange(w)+.5)*m,z0+(np.arange(h)+.5)*m); c,q=r.px(X,Z); a=r.a if r.a.ndim==2 else r.a.transpose(1,2,0); return cv2.remap(a.astype(np.float32),(c-.5).astype(np.float32),(q-.5).astype(np.float32),cv2.INTER_CUBIC)
def atlas(n):
    S=Scene(n); H=json.load(open(os.path.join(WORK,'heights.json'))); T=tf('EPSG:3857','EPSG:4326'); out=[]
    for l in open(os.path.join(WORK,'outlines.jsonl')):
        k,j=l.split('\t',1)
        if k!=n: continue
        f=json.loads(j); g=f['geometry']; parts=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']; h=H[f['properties']['id']]
        for rs in parts:
            o=[]
            for r in rs: r=np.array(r); lo,la=T.transform(r[:,0],r[:,1]); x,z=S.xz(lo,la); o.append(np.c_[x,z])
            out.append((f['properties']['id'],h[0],h[1],o))
    return out
