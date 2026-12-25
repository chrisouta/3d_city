"""Step 4b, before build_city.py. Running tracks: red ovals round a greener field, searched in the Sentinel-2 picture of May 2026 (some minutes),
then fitted -> raw/atlas/tracks.json [x, z, angle, half straight, radius]. OK lists the candidates accepted by eye, FL those that lie east-west."""
import itertools
import cv2; from common import *
OUT=sys.argv[1] if len(sys.argv)>1 else ATLAS
ph=cv2.cvtColor(cv2.imread(os.path.join(ATLAS,'photo.jpg')),cv2.COLOR_BGR2RGB).astype(np.float32)+4; x0,z0=-9400,-9200; F=4; S=10/F
up=cv2.resize(ph,None,fx=F,fy=F,interpolation=cv2.INTER_CUBIC); red=np.clip(up[...,0]/np.maximum(up[...,1],1),.6,2); gb=np.clip(up[...,1]/np.maximum(up[...,2],1),.5,2.5)
def kern(a,s):          # inner oval: 84.4 m straights, 36.5 m bends; ring 10 m wide
    n=int(125*s/S)|1; h=n//2; Y,X=np.mgrid[-h:h+1,-h:h+1]*S; u=X*math.cos(a)+Y*math.sin(a); v=-X*math.sin(a)+Y*math.cos(a); d=np.hypot(np.maximum(np.abs(u)-42.2*s,0),v); ring=(d>36.5*s-1)&(d<36.5*s+10); inn=d<36.5*s-9; out=(d>36.5*s+17)&(d<36.5*s+27); return [k.astype(np.float32)/k.sum() for k in (ring,inn,out)]
best=np.full(red.shape,-9,np.float32); arg=np.zeros(red.shape+(2,),np.float32); r2=red*red
for s in (1.,.82,.62):
    for q in range(12):
        a=q*math.pi/12; k=kern(a,s); f=lambda im,c: cv2.filter2D(im,-1,c,borderType=cv2.BORDER_REFLECT); mr=f(red,k[0]); sd=np.sqrt(np.maximum(f(r2,k[0])-mr*mr,0)); mi=f(red,k[1]); mo=f(red,k[2]); g=f(gb,k[1])
        sc=np.minimum(mr-mi,1.2*(mr-mo))-.75*sd+.12*np.minimum(mr-1.05,.25)+.03*s; sc[mr<1.10]=-9; m=sc>best; best[m]=sc[m]; arg[m]=(a,s)
C=[]; b=best.copy()
for _ in range(260):
    j,i=np.unravel_index(np.argmax(b),b.shape); v=float(b[j,i])
    if v<.02: break
    a,s=arg[j,i]; C.append([round(x0+(i+.5)*S,1),round(z0+(j+.5)*S,1),round(float(a),3),round(float(s),2),round(v,3)]); r=int(110/S); b[max(0,j-r):j+r,max(0,i-r):i+r]=-9
red0=np.clip(ph[...,0]/ph[...,1],.6,1.8)
OK=[0,1,2,3,4,6,7,9,10,11,13,15,16,19,20,23,24,29,30,34,35,36,37,45,46,50,52,55,56,62,65,68,74,75,89,90,93,101,115,133,138,155,166,218]
FL={2,24,29,34,46}; out=[]
def oval(a,l,r,n):     # n points round an oval with half straight l and radius r
    w=(np.arange(n)+.5)/n*(4*l+2*math.pi*r); P=[]
    for t in w:
        if t<2*l: P.append((t-l,-r))
        elif t<2*l+math.pi*r: q=(t-2*l)/r-math.pi/2; P.append((l+r*math.cos(q),r*math.sin(q)))
        elif t<4*l+math.pi*r: P.append((l-(t-2*l-math.pi*r),r))
        else: q=(t-4*l-math.pi*r)/r+math.pi/2; P.append((-l+r*math.cos(q),r*math.sin(q)))
    P=np.array(P); c,s=math.cos(a),math.sin(a); return np.stack([P[:,0]*c-P[:,1]*s,P[:,0]*s+P[:,1]*c],1)
for i in OK:
    x,z=C[i][:2]; r=26; px,pz=(x+9400)/10,(z+9200)/10; x0,y0=max(0,int(px)-r),max(0,int(pz)-r); t=red0[y0:y0+2*r,x0:x0+2*r]; F=8; t=cv2.resize(t,None,fx=F,fy=F,interpolation=cv2.INTER_CUBIC); h,w=t.shape
    lim=9 if i==30 else 5; D=np.arange(-lim,lim+.01,.4)*10; DX,DZ=(v.ravel() for v in np.meshgrid(D,D)); best=(-9,)
    base=0 if i in FL else math.pi/2; A=[base+math.radians(d) for d in range(-16,17,4)]
    for a,rr,k in itertools.product(A,(18,22,26,30,34,37),(.75,1.,1.2)):
        l=rr*1.155*k; S=[]
        for P in (oval(a,l,rr+4.5,44),oval(a,l*.85,rr*.55,26),oval(a,l,rr+20,44)):
            X=((x+DX[:,None]+P[None,:,0]+9400)/10-x0)*F; Z=((z+DZ[:,None]+P[None,:,1]+9200)/10-y0)*F; S.append(t[np.clip(Z.astype(int),0,h-1),np.clip(X.astype(int),0,w-1)])
        m=S[0].mean(1); sc=m-S[1].mean(1)+np.minimum(.6*(m-S[2].mean(1)),.16)-.45*S[0].std(1)-.25*S[1].std(1)+.0012*rr-.12*abs(a-base); j=int(np.argmax(sc))
        if sc[j]>best[0]: best=(float(sc[j]),x+DX[j],z+DZ[j],a,l,rr)
    if any(math.hypot(best[1]-o[0],best[2]-o[1])<70 for o in out): print('double',i); continue
    inn=ph[int((best[2]+9200)/10),int((best[1]+9400)/10)]; out.append([round(float(v),3) for v in best[1:]]+[i,[int(v) for v in inn]])
json.dump([o[:5] for o in out],open(os.path.join(OUT,'tracks.json'),'w')); print(len(out),'tracks')
