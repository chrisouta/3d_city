"""Step 4. Canopy height map (Meta and World Resources Institute, about 1 m) -> one point per crown:
raw/atlas/trees_{city,binhai}.bin, records of uint16 x, uint16 z (0.4 m steps from x0, z0), uint8 height*4, uint8 evergreen 0..255"""
import cv2,time; from common import *; t0=time.time(); OUT=ATLAS+'/'
def run(n,ext):
    S=Scene(n); d=np.load(os.path.join(WORK,f'chm_{n}.npz')); a=d['a'].astype(np.float32)/4; t=d['t']; g=cv2.GaussianBlur(a,(0,0),1.1); T=tf('EPSG:3857','EPSG:4326'); P=[]
    for lo,hi,k in ((2.4,5.5,5),(5.5,10,7),(10,99,9)):          # wider crowns on taller trees
        mx=cv2.dilate(g,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k))); r,c=np.where((g>=mx)&(g>=lo)&(g<hi)); P.append(np.c_[c,r])
    P=np.vstack(P); X,Y=t[2]+(P[:,0]+.5)*t[0],t[5]+(P[:,1]+.5)*t[4]; lo,la=T.transform(X,Y); x,z=S.xz(lo,la); h=a[P[:,1],P[:,0]]; h=np.maximum(h,g[P[:,1],P[:,0]])
    # closed woods show few separate tops: fill the canopy between them on a loose grid
    m=t[0]*math.cos(math.radians(S.la)); st=7.2/m; H_,W_=g.shape; gc,gr=np.meshgrid(np.arange(st/2,W_,st),np.arange(st/2,H_,st)); rs=np.random.RandomState(3); gc=(gc+rs.uniform(-.38,.38,gc.shape)*st).ravel().clip(0,W_-1).astype(int); gr=(gr+rs.uniform(-.38,.38,gr.shape)*st).ravel().clip(0,H_-1).astype(int)
    near=np.zeros(g.shape,np.uint8); near[P[:,1],P[:,0]]=1; near=cv2.dilate(near,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(9/m)|1,)*2)); k=(g[gr,gc]>3)&(near[gr,gc]==0); gc,gr=gc[k],gr[k]; print(n,'tops',len(x),'filled in',len(gc)); lo2,la2=T.transform(t[2]+(gc+.5)*t[0],t[5]+(gr+.5)*t[4]); x2,z2=S.xz(lo2,la2); x,z,h=np.r_[x,x2],np.r_[z,z2],np.r_[h,g[gr,gc]]
    ok=(x>ext[0])&(x<ext[2])&(z>ext[1])&(z<ext[3]); x,z,h=x[ok],z[ok],h[ok]; cell=np.floor(x/2.4).astype(int)*100000+np.floor(z/2.4).astype(int); o=np.argsort(-h); _,u=np.unique(cell[o],return_index=True); o=o[u]; x,z,h=x[o],z[o],h[o]
    ev=np.zeros(len(x))
    if n=='city': N,R=(Raster(f,S).at(x,z).astype(float) for f in ('win_nir.npz','win_red.npz')); nd=(N-R)/np.maximum(1,N+R); ev=np.clip((nd-.18)/.35,0,1)*255; print('winter ndvi pct',np.percentile(nd,[5,25,50,75,95]).round(2))
    q=np.zeros(len(x),np.dtype([('x','<u2'),('z','<u2'),('h','u1'),('e','u1')])); q['x']=np.round((x-ext[0])/.4); q['z']=np.round((z-ext[1])/.4); q['h']=np.clip(h*4,0,255); q['e']=ev; q.tofile(OUT+f'trees_{n}.bin'); json.dump({'x0':ext[0],'z0':ext[1],'step':.4},open(OUT+f'trees_{n}.json','w')); print(n,len(q),'crowns',q.nbytes//1024,'KB heights',np.percentile(h,[5,25,50,75,95,99]).round(1),round(time.time()-t0),'s')
    # canopy cover on a 10 m grid, for street trees and lawns
    return x,z,h
run('city',(-9400,-9200,12100,7500)); run('binhai',(-4100,-4100,4100,3800))
