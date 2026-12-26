"""Step 3. Outlines, heights and photographs -> raw/atlas: {city,binhai}.json (outline, corrected height, roof colour),
and 10 m maps of the city: built.png (is something standing there), green.png (vegetation), shade.png (depth of winter
shadows), photo.jpg. Heights: the dataset reads low, so they go through CURVE, which was fitted to shadow lengths in the
picture of 15 January 2026 and agrees with the few documented heights; clear shadows then correct single buildings."""
import cv2,time; from common import *; import merge; from shapely import STRtree; from shapely.geometry import Polygon,LineString,Point
t0=time.time(); OUT=ATLAS+'/'; BLD=os.path.join(ROOT,'data','city-buildings.json')
CURVE=np.array([(0,3),(3,3.4),(5.4,6.5),(7.8,11.5),(10,16),(11.9,17.8),(13.9,19.3),(16.3,22),(19.7,36),(24.7,44),(31.9,51),(39.3,60),(47,69),(58,84),(90,118)]); cur=lambda h:np.interp(h,CURVE[:,0],CURVE[:,1])
def run(n):
    S,G,H,kn,GL,HL,s2=merge.run(n); G=G+GL; H=np.r_[H,HL]; C=np.array([[g.centroid.x,g.centroid.y] for g in G]); hc=cur(H); hs=np.full(len(G),-1.)
    if n=='city':
        W=Raster('win_nir.npz',S); el,az=math.radians(29.552),math.radians(159.407); sx,sz=-math.sin(az),math.cos(az); O=[Polygon(np.array(b[4][0]).reshape(-1,2)/10).buffer(0) for b in json.load(open(BLD))]; L=G+O; T=STRtree(L); D=np.arange(-30,170,2.5)
        for k,g in enumerate(G):
            if H[k]<7 or g.area<220: continue
            o=cv2.minAreaRect(np.asarray(g.exterior.coords,np.float32)); lo,hi=min(o[1]),max(o[1])
            if lo<9 or hi<22: continue
            c=C[k]; n0=g.exterior.intersection(LineString([c,(c[0]+sx*90,c[1]+sz*90)]))
            if n0.is_empty: continue
            e=n0.hausdorff_distance(Point(c)); r=e+hc[k]*1.25/math.tan(el)+14; ln=LineString([(c[0]+sx*(e+14),c[1]+sz*(e+14)),(c[0]+sx*r,c[1]+sz*r)]).buffer(7)
            if any(j!=k and L[j].intersects(ln) and (j>=len(G) or H[j]>4.5) for j in T.query(ln)): continue
            p=np.mean([W.at(c[0]+u+sx*(D+e),c[1]+sz*(D+e)).astype(float) for u in np.linspace(-.22,.22,5)*min(hi,60)],0); q=np.where((D>2)&(D<45),p,9e9); k0=int(np.argmin(q)); up=np.percentile(p[(D>D[k0])&(D<r-e+30)],80)
            if up<q[k0]*1.25: continue
            z=[j for j in range(k0,len(D)) if p[j]>(up+q[k0])/2]
            if z: hs[k]=D[z[0]]*math.tan(el)
        m=hs>0; print('shadow measured',m.sum(),'ratio to curve',np.percentile(hs[m]/hc[m],[10,25,50,75,90]).round(2))
        for lo,hi in ((7,9),(9,11),(11,13),(13,15),(15,18),(18,22),(22,28),(28,36),(36,46),(46,90)): q=m&(H>=lo)&(H<hi); print('  atlas',lo,hi,q.sum(),'shadow quartiles',np.percentile(hs[q],[25,50,75]).round(1) if q.sum() else '')
        # own shadow first, then the shadows of similar neighbours, then the curve
        ks=np.where(m)[0]; rt=np.clip(hs[ks]/hc[ks],.7,1.4); f=np.ones(len(G)); own=dict(zip(ks,rt)); TT=STRtree([Point(*C[k]) for k in ks])
        for k in range(len(G)):
            if k in own: f[k]=own[k] if H[k]>15 else 1+(own[k]-1)*.35; continue
            j=TT.query(Point(*C[k]).buffer(170)); j=[i for i in j if abs(H[ks[i]]-H[k])<.25*H[k]] if H[k]>7 else []
            if len(j)>1: f[k]=1+(np.median(rt[j])-1)*min(1,len(j)/5)*(.8 if H[k]>15 else .5)
        hh=hc*f
    else: hh=hc
    R=[]; ndv=None; a=s2.a.astype(np.float32)
    for k,g in enumerate(G):
        b=g.buffer(-4) if g.area>900 else g; b=g if b.is_empty else b; x0,z0,x1,z1=b.bounds; X,Z=np.meshgrid(np.arange(x0,x1+4,4),np.arange(z0,z1+4,4)); X,Z=X.ravel(),Z.ravel()
        if len(X)>400: q=np.random.RandomState(k).choice(len(X),400,False); X,Z=X[q],Z[q]
        import shapely; q=shapely.contains_xy(b,X,Z); X,Z=(X[q],Z[q]) if q.any() else ([C[k][0]],[C[k][1]]); p=s2.at(np.array(X),np.array(Z)).reshape(-1,3); R.append(np.median(p,0).astype(int).tolist())
    recs=[]
    for k,g in enumerate(G):
        g=g.simplify(.6); r=np.round(np.asarray(g.exterior.coords)[:-1]*10).astype(int); q=[np.round(np.asarray(i.coords)[:-1]*10).astype(int).ravel().tolist() for i in g.interiors if Polygon(i).area>40]; recs.append([round(float(hh[k]),1),int(hs[k]>0),*R[k],r.ravel().tolist()]+q)
    print(n,len(recs),round(time.time()-t0),'s','heights pct',np.percentile(hh,[5,25,50,75,90,95,99]).round(1),flush=True); return G,recs
def save(n,recs):
    with open(OUT+n+'.json','w') as f: f.write('[\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in recs)+'\n]\n')
    print(n,len(recs),os.path.getsize(OUT+n+'.json')//1024,'KB')
G,RC=run('city'); save('binhai',run('binhai')[1])
# where is something built today? learn it from the buildings we know, look at the photos of 2026
from sklearn.ensemble import RandomForestClassifier
S=Scene('city'); m=10; x0,z0,x1,z1=-9400,-9200,12100,7500; r=lambda f:warp(Raster(f,S),x0,z0,x1,z1,m); s=r('s2_city_2026-05-05.npz'); nm=r('s2nir_city_2026-05-05.npz'); nw=r('win_nir.npz'); w,h=s.shape[1],s.shape[0]
K=np.zeros((h*5,w*5),np.uint8); P=lambda c:np.round((np.asarray(c)-[x0,z0])/m*5).astype(np.int32)
for g in G: cv2.fillPoly(K,[P(g.exterior.coords)],255)
for b in json.load(open(BLD)): cv2.fillPoly(K,[P(np.array(b[4][0]).reshape(-1,2)/10)],255)
cov=cv2.resize(K,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255; loc=cv2.GaussianBlur(cov,(0,0),4)
br=s.mean(2); F=[s[...,0],s[...,1],s[...,2],nm,nw,(nm/3000.-s[...,0]/255.)]
for b,sg in ((br,1.5),(br,4),(nw,1.5),(nw,4),(nm,2)): u=cv2.GaussianBlur(b,(0,0),sg); F+=[u,np.sqrt(np.maximum(0,cv2.GaussianBlur(b*b,(0,0),sg)-u*u))]
F=np.stack(F,-1).reshape(-1,len(F)); y=(loc.ravel()>.16); far=(cv2.GaussianBlur(cov,(0,0),7).ravel()<.004); q=np.random.RandomState(1); a=q.choice(np.where(y)[0],60000,False); b=q.choice(np.where(far)[0],60000,False); clf=RandomForestClassifier(120,min_samples_leaf=8,n_jobs=16,random_state=1,oob_score=True).fit(np.r_[F[a],F[b]],np.r_[np.ones(60000),np.zeros(60000)]); print('built/open accuracy (out of bag)',round(clf.oob_score_,3))
p=clf.predict_proba(F)[:,1].reshape(h,w).astype(np.float32); p=cv2.GaussianBlur(p,(0,0),1.2); cv2.imwrite(OUT+'built.png',(p*15).round().astype(np.uint8)*17); json.dump({'x0':x0,'z0':z0,'m':m,'w':w,'h':h},open(OUT+'built.json','w')); print('built share',(p>.6).mean().round(3),os.path.getsize(OUT+'built.png')//1024,'KB',round(time.time()-t0),'s')
R_=s[...,0]/255*.35; N_=nm/1e4; nd=np.clip((N_-R_)/np.maximum(.02,N_+R_),0,1); cv2.imwrite(OUT+'green.png',(nd*15).round().astype(np.uint8)*17); print('ndvi pct',np.percentile(nd,[5,25,50,75,95]).round(2),os.path.getsize(OUT+'green.png')//1024,'KB')
er=cv2.erode(cv2.GaussianBlur(nw,(0,0),.7),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))); sh=np.clip((1700-er)/1000,0,1); cv2.imwrite(OUT+'shade.png',(sh*15).round().astype(np.uint8)*17); print('shade.png',os.path.getsize(OUT+'shade.png')//1024,'KB')          # depth of the darkest winter shadow within 40 m: 0.45 walk-ups, 0.8 towers
cv2.imwrite(OUT+'photo.jpg',s[...,::-1].clip(0,255).astype(np.uint8),[1,93]); print('photo.jpg',os.path.getsize(OUT+'photo.jpg')//1024,'KB')
# what the picture of 2026 shows as open ground is gone
v=np.array([p[min(max(int((g.centroid.y-z0)/m),0),h-1),min(max(int((g.centroid.x-x0)/m),0),w-1)] for g in G]); ar=np.array([g.area for g in G]); ok=(v>.3)|((v>.18)&(ar<150)); print('gone since the outlines were drawn',(~ok).sum(),'buildings',round(ar[~ok].sum()/1e6,2),'km2'); save('city',[r for r,k in zip(RC,ok) if k])
