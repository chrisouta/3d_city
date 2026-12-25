"""Step 5, after build_city.py. Colour of the open land: Sentinel-2 of May 2026 without buildings, their shadows and roads -> data/city-land.jpg and data/binhai-land.jpg (10 m a pixel, north up)"""
import sys
import cv2; from common import *
D=os.path.join(ROOT,'data'); n=sys.argv[1] if len(sys.argv)>1 else 'city'; out=D+'/'+n+'-land.jpg'; date,(x0,z0,x1,z1)={'city':('2026-05-05',(-9400,-9200,12100,7500)),'binhai':('2026-05-30',(-3940,-4020,4050,3740))}[n]; S=Scene(n); m=10; s=np.clip(warp(Raster(f's2_{n}_{date}.npz',S),x0,z0,x1,z1,m),0,255).astype(np.float32); h,w=s.shape[:2]; k=4
M=np.zeros((h*k,w*k),np.uint8); P=lambda c:np.round((np.asarray(c,float)-[x0,z0])/m*k).astype(np.int32)
B=json.load(open(D+'/'+n+'-buildings.json'))+[b for b in json.load(open(D+'/'+n+'-atlas.json')) if isinstance(b[4],list)]; I=json.load(open(D+'/'+n+'-infill.json'))+[b for b in json.load(open(D+'/'+n+'-atlas.json')) if not isinstance(b[4],list)]
def shade(p,H): q=p+np.array([-.15,-.42])*H; return cv2.convexHull(np.vstack([p,q]).astype(np.float32))[:,0]          # sun about 66 degrees up, from the south-south-east
for b in B: p=np.array(b[4][0]).reshape(-1,2)/10; cv2.fillPoly(M,[P(p)],255); (b[1]>120) and cv2.fillPoly(M,[P(shade(p,b[1]/10))],255)
for b in I: c,q=math.cos(b[5]),math.sin(b[5]); u,v=b[3]/20+1,b[4]/20+1; p=np.array([[b[1]/10+a*c-e*q,b[2]/10+a*q+e*c] for a,e in ((-u,-v),(u,-v),(u,v),(-u,v))]); cv2.fillPoly(M,[P(shade(p,b[6]/10))],255)
for tx,tz,L in json.load(open(D+'/'+n+'-ground.json')):
    for l in L:
        if l[0] in (4,9,3): v=np.array(l[1]).reshape(-1,2)/10+[tx*1000,tz*1000]; t=np.array(l[2]).reshape(-1,3); [cv2.fillConvexPoly(M,q,255) for q in P(v)[t]]
f=cv2.resize(M,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255; f=cv2.blur(f,(2,2)); W=np.clip(1-f*2.2,0,1)**2+1e-5; o=np.zeros_like(s); left=np.ones((h,w,1),np.float32)
for sg in (0,.8,1.6,3,6,12,40):                       # each pixel from the nearest clean ground
    if sg==0: c,a=s,W[...,None]
    else: g=cv2.GaussianBlur(W,(0,0),sg); c=cv2.GaussianBlur(s*W[...,None],(0,0),sg)/g[...,None]; a=np.clip(g*(3+sg*2),0,1)[...,None]
    o+=c*a*left; left*=1-a
o+=cv2.GaussianBlur(s,(0,0),40)*left; r=o/255*.35                    # reflectance
def enc(l): l=np.clip(l,0,1); return np.where(l<.0031308,l*12.92,1.055*l**(1/2.4)-.055)
v=(enc(r*2.2)*255).astype(np.uint8); cv2.imwrite(out,v[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,86,cv2.IMWRITE_JPEG_OPTIMIZE,1]); print(v.shape,os.path.getsize(out)//1024,'KB','mean',v.mean((0,1)).round())
