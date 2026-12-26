// One physically based material that draws every wall and roof in the city.
// Windows, balconies, shop signs, tiles and lattices are computed in the shader from
// metres along the wall, so they stay sharp close up and average out far away.
import * as THREE from '../vendor/three.module.min.js';

export const U = { uNight: { value: 0 }, uTime: { value: 0 }, uLate: { value: 0 }, uTint: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 } };  // uTint: 0..1, colour buildings by data source

const HEAD = /* glsl */`
uniform float uNight, uTime, uLate, uTint, uWet, uSnow; uniform vec3 uSrc;
varying vec2 vUV_; flat varying vec3 vK_; varying vec3 vW; varying vec3 vNw;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float bx(float f,float a,float b,float w){ w=clamp(w,.001,.5); return clamp((f-a)/w+.5,0.,1.)*clamp((b-f)/w+.5,0.,1.); }
float ln(float x,float per,float wd){ float q=x/per,w=fwidth(q); float f=abs(fract(q-.5)-.5); float k=wd/per*.5; return mix(clamp((k-f)/max(w,1e-4)+.5,0.,1.),k*2.,smoothstep(.3,.9,w)); }
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); }
vec3 board(float h){ return h<.30?vec3(.55,.035,.03):h<.42?vec3(.68,.24,.04):h<.56?vec3(.035,.14,.40):h<.68?vec3(.03,.25,.12):h<.79?vec3(.028,.026,.026):h<.90?vec3(.66,.65,.62):vec3(.58,.38,.07); }   // shop sign boards
// what a pane mirrors besides the sky: the blocks across the street, up to their roofs, with rows of windows
vec3 mirrored(vec3 R,vec3 P){ float l=length(R.xz); if(l<.05) return vec3(1.); R/=l; vec3 k=vec3(1.); for(int i=0;i<2;i++){ float D=i==0?210.:70.; vec3 h=P+R*D; float u=abs(R.x)>abs(R.z)?h.z:h.x, c=floor(u/26.), H=(i==0?14.:5.)+(i==0?62.:20.)*pow(h1(vec2(c,float(i)*7.+(abs(R.x)>abs(R.z)?3.:11.))),1.6), w=fwidth(h.y)+.3; float a=clamp((H-h.y)/w+.5,0.,1.)*step(.12,fract(u/26.)); float g=h1(vec2(c,5.+float(i))); vec2 q=vec2(u/3.4,h.y/3.1); float f=max(fwidth(q.x),fwidth(q.y)); float win=mix(step(.3,fract(q.x))*step(.35,fract(q.y)),.45,smoothstep(.25,.8,f)); k=mix(k,mix(vec3(.60,.57,.53),vec3(.42,.42,.43),g)*(1.-.42*win),a*(i==0?.75:.9)); } return mix(vec3(1.),k,1.-.35*uNight); }
// what a ray sees through a window: a box room with a back wall, furniture or shelves, floor and ceiling
vec4 room(vec2 q, vec2 sz, float dep, vec3 d, float r, float r2, float kind){
  vec3 a=vec3(q,0.); vec3 k=1./max(abs(d),vec3(1e-4)); vec3 e=mix(vec3(0.),vec3(sz,dep),step(vec3(0.),d));
  vec3 t=abs(e-a)*k; float m=min(t.x,min(t.y,t.z)); vec3 h=a+d*m, c; bool back=t.z<=m;
  vec3 wall=mix(vec3(.72,.66,.56),mix(vec3(.62,.70,.72),vec3(.78,.60,.50),step(.6,r2)),step(.45,r));
  if(t.y<=m) c=d.y>0.?vec3(.86,.85,.82):mix(vec3(.34,.23,.15),vec3(.52,.50,.47),max(kind,step(.5,r2)));
  else { float along=back?h.x:h.z; c=wall;
    if(kind>.5&&r>.34){ float w=back?sz.x:dep;
      if(r<.56){ // clothes on rails, a mirror and a lit back wall
        float rail=step(abs(fract(h.y/1.05)-.88),.02), j=floor(along/.11), hang=step(fract(h.y/1.05),.86)*step(.86-.55*(.7+.3*h1(vec2(j,r*31.+floor(h.y/1.05)))),fract(h.y/1.05)); vec3 cl=mix(hue(h1(vec2(j,r*9.)))*.45+.12,vec3(.75,.72,.68),step(.6,h1(vec2(j,4.)))); c=vec3(.80,.78,.74); if(h.y<2.1){ c=mix(c,cl*(.6+.4*fract(along/.11)),hang); c=mix(c,vec3(.25),rail); } if(back&&abs(h.x-w*.8)<.35&&h.y<2.) c=vec3(.62,.68,.70); }
      else if(r<.80){ // tables, chairs and a menu board
        c=mix(vec3(.60,.42,.26),vec3(.78,.68,.52),step(1.,h.y)); float a=fract(along/1.9); if(h.y<.78&&h.y>.70&&a<.62) c=vec3(.42,.25,.13); else if(h.y<.95&&(a>.70&&a<.92)) c=mix(vec3(.55,.10,.06),vec3(.22,.14,.09),step(h.y,.48)); else if(h.y<.70&&abs(a-.31)<.03) c=vec3(.2); if(back&&h.y>1.75&&h.y<2.6&&abs(h.x-w*.5)<w*.36){ float l=step(.45,fract(h.y/.14))*step(.25,h1(vec2(floor(along/.09),floor(h.y/.14)+r*7.))); c=mix(vec3(.38,.04,.03),vec3(.95,.80,.40),l*.8); } }
      else { // counter, clerk's screens and posters
        c=vec3(.80,.82,.83); if(h.y<1.05) c=back?mix(vec3(.10,.24,.42),vec3(.70,.72,.72),step(.96,h.y)):c*.9; else if(back&&h.y<1.42&&fract(h.x/1.3)<.32) c=vec3(.05,.07,.09); else if(h.y>1.55&&h.y<2.45&&fract(along/1.15)<.72) c=mix(hue(h1(vec2(floor(along/1.15),r*3.)))*.5+.3,vec3(.92),step(.55,h1(floor(h.xy*vec2(6.,9.))+r))); } }
    else if(kind>.5){ float sh=fract(h.y/.46); vec2 g=floor(vec2(along/.17,h.y/.46)); float v=h1(g+r*57.); vec3 goods=mix(mix(vec3(.55),hue(v)*.75+.12,.55),vec3(.78,.76,.70),step(.55,h1(g+3.))); c=mix(goods*(.55+.45*step(.12,fract(along/.17))),vec3(.80),step(.78,sh)); if(h.y>2.3) c=wall; }
    else { float w=back?sz.x:dep; vec2 o=vec2(along-w*(.3+.4*r),h.y); if(o.y<.95&&abs(o.x)<.95) c=mix(vec3(.30,.18,.11),vec3(.36,.38,.42),r2); else if(abs(o.x)<.5&&abs(o.y-1.65)<.36) c=mix(hue(fract(r*7.))*.4+.2,vec3(.85),step(.42,abs(o.x))); if(back&&h.y<2.05&&abs(h.x-sz.x*(r<.5?.82:.16))<.42) c=vec3(.40,.27,.17); } }
  vec3 L=vec3(sz.x*.5,sz.y-.25,dep*.5); float li=1./(1.+.22*dot(h-L,h-L)); return vec4(c*(.42+1.15*li),h.z/dep); }
`;

const BODY = /* glsl */`
float gGl=0., gRo=.88, gMe=0.; vec3 gEm=vec3(0.); vec2 gTl=vec2(0.);      // gTl: every pane sits a little differently in its frame, so its mirror image is shifted
{
  int st=int(vK_.x+.5); vec2 p=vUV_; float sd=vK_.y, vH=vK_.z; vec3 base=diffuseColor.rgb;
  if(st<12){
    float fl=3., bay=3.4, lit=.36, gr=.4, ov=0.; vec4 w4=vec4(.17,.83,.30,.82); vec3 gc=vec3(.045,.065,.085);
    if(st==0){ fl=2.9; bay=3.55; w4=vec4(.16,.84,.27,.8); }
    else if(st==1){ fl=2.95; bay=3.5; w4=vec4(.12,.88,.22,.86); }
    else if(st==2){ fl=3.6; bay=3.1; w4=sd>.42?vec4(.24,.76,.27,.8):vec4(.14,.86,.2,.84); lit=.26; gr=.55; gc=vec3(.04,.06,.075);
      // ordinary blocks come in four kinds: single windows, ribbons, stone piers with glass between them, windows with a glazed bay now and then
      ov=vH<190.&&abs(fract(sd*100.+.5)-.5)>.006?fract(sd*9.73):0.; if(ov>.78){ if(mod(floor(p.x/bay)+floor(sd*50.),6.)<1.5) w4=vec4(.03,.97,.04,.97); } else if(ov>.58){ bay=3.9; w4=vec4(.17,.83,.0,1.); } else if(ov>.36){ bay=1.8; w4=vec4(.015,.985,.34,.80); } }
    else if(st==3){ fl=3.8; bay=1.55; w4=vec4(.05,.95,.05,.95); lit=.24; gr=.9; gc=mix(vec3(.035,.065,.10),vec3(.05,.095,.10),step(.6,sd)); }
    else if(st==4){ float md=fract(sd*5.3); fl=5.2; bay=md<.35?1.6:md<.7?4.4:7.5; w4=md<.35?vec4(.03,.97,.34,.70):md<.7?vec4(.13,.87,.28,.74):vec4(.1,.9,.3,.72); lit=.45; gr=.5; }
    else if(st==5){ fl=max(4.,vH-1.); bay=6.; w4=vec4(.08,.92,.72,.84); lit=.3; }
    else if(st==6){ fl=3.7; bay=4.2; w4=vec4(.06,.94,.3,.82); lit=.2; }
    else if(st==7){ fl=3.4; bay=3.3; w4=vec4(.26,.74,.32,.74); lit=.35; }
    else if(st==8){ fl=max(3.8,vH); bay=3.2; w4=vec4(.14,.86,.1,.74); lit=.3; gc=sd>.79?vec3(.115,.034,.022):vec3(.070,.036,.026); gr=.05; }
    else if(st==9){ fl=3.3; bay=4.4; w4=vec4(.3,.7,.36,.76); lit=.25; }
    else if(st==10){ fl=2.95; bay=3.6; w4=vec4(.09,.91,.1,.9); lit=.0; gr=.0; gc=vec3(.03); }
    else { fl=3.1; bay=4.; w4=vec4(.24,.76,.3,.78); lit=.4; }
    vec2 c=vec2(p.x/bay,p.y/fl), w=fwidth(c), id=floor(c), f=fract(c); float lod=smoothstep(.3,.95,max(w.x,w.y));
    float m=bx(f.x,w4.x,w4.y,w.x)*bx(f.y,w4.z,w4.w,w.y), cov=(w4.y-w4.x)*(w4.w-w4.z);
    // the view ray in wall space (along, up, inwards): windows sit back in the wall and rooms lie behind them
    float cd=length(vW-cameraPosition); vec3 ey=(vW-cameraPosition)/cd, wn=normalize(vec3(vNw.x,0.,vNw.z)+1e-5); vec3 rd=vec3(dot(ey,vec3(-wn.z,0.,wn.x)),ey.y,max(.04,-dot(ey,wn)));
    float nk=(1.-smoothstep(110.,190.,cd))*step(.0,-dot(ey,wn))*step(abs(vNw.y),.2), rev=0.; vec2 par=rd.xy/rd.z;
    if(nk>0.&&st!=3&&st!=5){ vec2 f2=f+par*(st==10?.5:.17)*nk/vec2(bay,fl); float in2=bx(f2.x,w4.x,w4.y,w.x)*bx(f2.y,w4.z,w4.w,w.y); rev=m*(1.-in2); m*=in2; f=mix(f,f2,step(.5,in2)); }
    float r=h1(id+sd*91.7), r2=h1(id*1.7+sd*37.1);
    float top=smoothstep(vH-.7,vH-.6,p.y);
    // wall character
    base*=.95+.07*ns(p*.35+sd*50.);
    if(st==0){ float bal=step(.5,h1(vec2(id.x,sd*77.))); base=mix(base,base*1.13+.02,bal*.6*(1.-lod)); base*=1.-.16*ln(p.y,fl,.2);
      float ac=bx(f.x,.86,.97,w.x)*bx(f.y,.3,.5,w.y)*step(.45,r2)*(1.-lod)*smoothstep(150.,240.,cd); base=mix(base,vec3(.62),ac); }
    if(st==1){ // point blocks: brown or grey brick piers running the full height between pale window strips, a darker stone foot
      float ps=fract(sd*7.31), pw=ps<.26?1.:ps<.62?.6:0.; float pier=mix(step(.5,h1(vec2(floor(id.x/2.),sd*31.))),step(.5,fract((id.x+.5)/4.+ps)),step(.2,ps)); pier=mix(pier,.5,smoothstep(.35,.9,w.x*.5));
      float bq=fract(sd*3.7); vec3 bk=bq<.34?vec3(.24,.145,.11):bq<.56?vec3(.20,.18,.165):bq<.8?vec3(.40,.31,.235):vec3(.37,.255,.20); base=mix(base,mix(base,bk,.85),pier*pw); base=mix(base,base*vec3(.72,.64,.56),step(p.y,8.8)*.8); float sl=bx(f.y,.0,.12,w.y); base=mix(base,vec3(.66,.64,.6),mix(sl,.12,lod)*.75); }
    if(st==2){ if(ov<.36||ov>.78) base=mix(base,base*1.1,step(.5,fract(id.x*.5))); else if(ov>.58){ float sp=bx(f.y,.0,.30,w.y); gc=mix(gc,mix(vec3(.10,.115,.125),base*.42,step(.5,fract(sd*31.))),mix(sp,.3,lod)); } else base*=1.-.10*ln(p.y-.2,fl,.12); }
    if(st==3){ float sp=bx(f.y,.05,.26,w.y); gc=mix(gc,gc*1.9+.015,mix(sp,.2,lod)); }
    if(st==5){ base*=1.-.13*ln(p.x,.9,.35); base=mix(base,vec3(.32,.31,.29),step(p.y,1.1)); }
    if(st==6){ base=mix(base,vec3(.68,.66,.62),bx(f.y,.0,.16,w.y)*(1.-lod)*.6); }
    if(st==8){ float br=ln(p.y,.13,.02)*.35+.0; base*=1.-br; float cl=bx(f.x,-.05,.09,w.x)+bx(f.x,.91,1.05,w.x); base=mix(base,sd>.79?vec3(.24,.03,.018):vec3(.062,.034,.024),clamp(cl,0.,1.)*step(.3,sd)*(1.-lod)); m*=step(p.y,vH-.4); if(sd<=.79) m*=step(r,.66);      // painted red halls are few: most are grey brick with brown doors
     }
    if(st==10){ m*=step(r,.93); base=mix(base,vec3(.03,.22,.1),step(.55,sd)*step(vH*.55,p.y)*.8); }
    float tg=1.-top; m=mix(m,cov,lod)*tg;
    // street-level shops with coloured sign boards
    float shop=0.; vec3 shp=vec3(0.);
    float sf=vK_.x-float(st); if(sf>.2?false:sf>.06||(st==0&&sd<.42)||st==4||(st==2&&sd<.7)){ if(p.y<4.3){ shop=1.; float bw=st==4?6.:4.2; vec2 q=vec2(p.x/bw,p.y/4.3), wq=fwidth(q); float i=floor(q.x), fx=fract(q.x), l2=smoothstep(.3,.9,wq.x); float sg=bx(q.y,.72,.97,wq.y)*bx(fx,.02,.98,wq.x);
        float hh=h1(vec2(i,sd*13.)); vec3 sc=board(hh); base=mix(base,sc,sg*(1.-l2*.6)); gEm+=sc*sg*uNight*1.15*(1.-uLate*.6);
        m=bx(q.y,.02,.68,wq.y)*mix(bx(fx,.06,.94,wq.x),.88,l2); r=.0+.5*hh; lit=.72; rev=0.; shp=vec3(i,fx,bw); } }
    if(st==4&&p.y>4.3){ float md=fract(sd*5.3), kp=md<.7?1.:step(r,.22); m*=kp; rev*=kp; vec2 pn=vec2(p.x/1.5,p.y/1.05); base*=mix(1.,(.94+.10*h1(floor(pn)+sd))*(1.-.22*max(ln(p.x,1.5,.03),ln(p.y,1.05,.03))),1.-smoothstep(.3,.9,fwidth(pn.x)+fwidth(pn.y))); if(md>.7) base*=1.-.24*ln(p.x,2.4,.4); }      // stone or metal panels; ribbon glass, paired windows or mostly blank walls
    vec3 gcol=gc*(.75+.5*r2);
    if(st!=3&&lod<.95){ // sash bars, curtains and the shadow under the lintel, close up only
      vec2 g=(f-vec2(w4.x,w4.z))/vec2(w4.y-w4.x,w4.w-w4.z); float near=(1.-lod)*(1.-shop);
      float bar=max(ln(g.x-.5+(r2>.5?.0:.18),1.,.055),1.-bx(g.x,.035,.965,w.x*1.6)); bar=max(bar,1.-bx(g.y,.04,.965,w.y*1.6)); if(st==0||st==1||st==7) bar=max(bar,bx(g.y,.66,.71,w.y*1.6));
      vec3 fr=st==8?(sd>.79?vec3(.16,.03,.02):vec3(.05,.026,.018)):(st==2?vec3(.25,.27,.28):vec3(.55)); float cu=step(.62,r)*step(abs(g.x-.5),1.)*(step(g.x,.24+.2*r2)+step(.80-.15*r2,g.x)); gcol=mix(gcol,mix(vec3(.42,.36,.28),vec3(.5,.46,.42),r2)*.5,cu*.8*float(st<2||st==7)); gcol*=1.-.55*smoothstep(.80,1.,g.y); gcol=mix(gcol,fr,bar*near); gr*=1.-bar*near;
      if(st==8){ // door leaves: a diamond lattice above, a framed panel below
        float lf=fract(g.x*4.), px=max(p.x,0.); vec2 q=vec2(p.x+p.y,p.x-p.y)/.21; float wq=max(fwidth(q.x),fwidth(q.y)); vec2 a=abs(fract(q)-.5); float lat=mix(clamp((max(a.x,a.y)-.36)/max(wq,.02)+.5,0.,1.),.45,smoothstep(.35,.9,wq)); float up=step(.42,g.y); vec3 wd=sd>.79?vec3(.23,.032,.02):vec3(.085,.046,.032); float st1=1.-bx(lf,.07,.93,w.x*4.); float pn=bx(lf,.2,.8,w.x*4.)*bx(g.y,.10,.34,w.y*1.6); gcol=mix(mix(wd*.82,wd*1.12,pn),mix(vec3(.030,.020,.017),wd,lat),up); gcol=mix(gcol,wd*1.1,max(st1,1.-bx(g.y,.03,.97,w.y*1.6))); gcol=mix(gcol,wd,max(0.,bx(g.y,.40,.44,w.y*1.6))); } }
    // look inside: rooms and shops seen through the glass, dim by day and lit after dark
    vec3 inl=vec3(0.); float rk=nk*(1.-lod)*step(.5,m)*float(st!=5&&st!=8&&st!=10&&st!=3);
    if(rk>.01){ vec4 rm; if(shop>.5){ float dw=shp.z; rm=room(vec2(shp.y*dw,p.y),vec2(dw,3.05),6.5,rd,h1(vec2(shp.x,sd*19.)),r2,1.);
        float mu=max(ln(shp.y*dw-dw*.5,1.35,.07),1.-bx(p.y,.12,2.85,.02)); mu=max(mu,bx(p.y,2.16,2.24,.01)); gcol=mix(rm.rgb*.20,vec3(.42),mu); inl=rm.rgb*(1.-mu); gr*=mix(.45,.0,mu); }
      else { rm=room(f*vec2(bay,fl),vec2(bay,fl),4.6,rd,r,r2,0.); float open=step(dot(gcol,vec3(1.)),.55); gcol=mix(gcol,rm.rgb*.15*exp(-rm.w*1.1),open*rk*.8); inl=rm.rgb*mix(.55,1.,open); gr*=mix(1.,.62,open*rk); } }
    base=mix(base,gcol,m); gGl=m*gr; if(st==2||st==3||st==4||st==6) gTl=(vec2(r,r2)-.5)*vec2(.05,.035)*(1.-lod); base*=1.-.42*rev*(1.-lod);
    { float sill=bx(f.y,w4.z-.055,w4.z,w.y)*bx(f.x,w4.x-.02,w4.y+.02,w.x)*(1.-lod)*tg*(1.-shop)*float(st<3||st==6||st==7); base=mix(base,base*1.18+.03,sill); }
    // lit rooms
    if(st==3||(st==2&&ov>.36)){ float rw=h1(vec2(id.y*3.1+sd*17.,floor(id.x/(st==3?14.:7.)+sd*9.)+.5)); lit*=rw>.74?2.9:rw>.5?.9:.22; r2=mix(r2,fract(rw*13.7),.75); }   // offices light up by the floor, not by the pane
    float on=step(r,lit*(1.-uLate*.75)); on=mix(on,lit*(1.-uLate*.75),lod);
    vec3 warm=mix(vec3(1.,.66,.34),vec3(.86,.93,1.),step(.68,r2)*(st==2||st==3||st==6?1.:.45)); float dim=.35+.65*fract(r2*7.3);
    float blk=h1(floor(p/vec2(14.,11.))+sd*53.); vec3 glow=mix(vec3(1.),inl*1.5,rk*step(.01,dot(inl,vec3(1.)))); gEm+=warm*glow*on*m*uNight*mix(dim,.10+.42*blk*blk,lod)*(st==8?.7:1.)*(st==3?.42:1.0);
    gEm+=base*(1.-m*.8)*vec3(1.,.66,.36)*uNight*(.20*exp(-max(p.y,0.)/6.5)+.022)*(1.-uLate*.35);
    base*=mix(.78,1.,smoothstep(0.,6.,p.y));
  } else if(st==20){ base*=.86+.2*ns(vW.xz*.22)+.08*ns(vW.xz*1.7); base*=1.-.1*ln(vW.x,4.,.1); }
  else if(st==21){ float rb=.5+.5*cos(p.x*6.2832/.42); float wq=fwidth(p.x/.42); base*=mix(.62+.55*rb,.9,smoothstep(.25,.8,wq)); base*=1.-.22*ln(p.y,.38,.06); base*=.92+.26*ns(vW.xz*.8); gRo=.62; }
  else if(st==22){ base*=1.-.12*ln(p.x,1.05,.22); base*=.93+.1*ns(vW.xz*.08); gRo=.5; gMe=.12; }
  else if(st==30){ base*=.93+.1*ns(vW.xz*.6+vW.y*.5); }
  else if(st==31){ gGl=.92; gEm+=vec3(1.,.8,.5)*uNight*.18*step(.45,h1(floor(p/vec2(3.,3.6))+sd))*step(0.,sd); }
  else if(st==32){ gRo=.42; gMe=.08; gEm+=base*uNight*.13*(1.-uLate*.7); }
  else if(st==33){ gEm+=base*(.12+uNight*2.4); gRo=.5; }
  else if(st==51){ gEm+=base*uNight*2.7*(1.-uLate*.6); base=mix(vec3(.72),base,uNight); gRo=.5; }
  else if(st==52){ // one pane in its own frame; vH is not used
    float cu=step(.55,fract(sd*13.7))*smoothstep(.0,.04,abs(fract(p.x*.9+sd*3.)-.5)-.12); base=mix(base,vec3(.30,.31,.31),cu*.2*(1.-smoothstep(.2,.6,fwidth(p.x))))*(.88+.2*fract(sd*7.9)); gGl=.62-.12*cu; gTl=(vec2(fract(sd*31.7),fract(sd*57.3))-.5)*vec2(.06,.045); float on=step(fract(sd*3.77),.38*(1.-uLate*.75)); gEm+=mix(vec3(1.,.72,.42),vec3(.9,.95,1.),step(.6,fract(sd*17.)))*on*uNight*(.25+.35*fract(sd*5.1)); }
  else if(st==53){ // rafters under the eaves, seen from below: painted poles with dark board between
    float w=fwidth(p.x/.27), f=fract(p.x/.27), po=mix(bx(f,.18,.72,w),.54,smoothstep(.4,1.,w)); base=mix(base*vec3(.34,.26,.24)+vec3(.012,.004,.003),base*1.5+vec3(.004,.02,.016),po); base*=mix(1.,.62+.55*sin(clamp((f-.18)/.54,0.,1.)*3.14),po*(1.-smoothstep(.3,.8,w))); }
  else if(st==54){ // edge of the eave: round tile ends over the painted ends of the rafters
    float w=fwidth(p.x/.42), lo=smoothstep(.35,.9,w); vec2 q=vec2((fract(p.x/.42)-.5)*.42,p.y-.115); float d=length(q); float disc=1.-smoothstep(.066,.078,d); float up=step(.075,p.y); vec3 tl=mix(base*.45,base*1.25,disc*mix(1.,.55,step(d,.035))); float f=fract(p.x/.27); vec3 raf=mix(vec3(.02,.015,.014),vec3(.05,.17,.13),step(.18,f)*step(f,.72)); base=mix(mix(raf,tl,up),base*.62,lo); }
  else if(st==55){ // painted beam: blue and green fields with gold edges, brackets in shadow above; vH is the height of the band
    float y=p.y/vH, per=2.7, u=p.x/per, w=fwidth(u)*2.+fwidth(y), lo=smoothstep(.12,.5,w); float f=fract(u), k=floor(u); vec3 gr=vec3(.030,.135,.105), bl=vec3(.026,.075,.235), gd=vec3(.62,.44,.12); if(mod(k,2.)>.5){ vec3 t=gr; gr=bl; bl=t; }
    float e=abs(f-.5)*2., yb=clamp(y/.55,0.,1.); vec3 c=e>.74+.09*abs(yb-.5)*2.?gr:bl; float edge=1.-smoothstep(.0,.03,abs(e-.74-.09*abs(yb-.5)*2.)); edge=max(edge,1.-smoothstep(.0,.028,abs(e-.93))); edge=max(edge,1.-smoothstep(.03,.07,min(yb,1.-yb))); vec2 q=vec2((f-.5)*per,(yb-.5)*vH*.55); float fl=smoothstep(.55,.62,ns(q*vec2(7.,15.)+k*9.))*step(e,.55)*step(abs(yb-.5),.3); c=mix(c,gd,max(edge*.75,fl*.8));
    float b=fract(p.x/.62)-.5, yt=(y-.55)/.45; vec3 dg=vec3(.012,.018,.018); float arm=step(abs(b),.10+.34*yt)*step(.12,fract(yt*3.)); dg=mix(dg,mix(vec3(.05,.20,.16),vec3(.05,.12,.30),step(.5,fract(p.x/1.24))),arm); c=y>.55?dg:c; base=mix(c,mix(vec3(.035,.095,.105),vec3(.028,.075,.09),step(.55,y)),lo); }
  else if(st==34){ p*=sd>.9?vec2(2.5,4.):sd>.75?vec2(2.1,2.3):vec2(1.6,1.75); float row=floor(p.y/.32); float fz=smoothstep(.35,1.1,fwidth(p.y)/.32); float br=max(ln(p.y,.32,.035),ln(p.x+row*.31,.62,.035)); base*=1.-(sd>.75?.26:.42)*br; base*=mix(.82+.34*h1(vec2(floor((p.x+row*.31)/.62),row)),.99,fz); base*=.88+.2*ns(p*.15); }
  else if(st==35){ vec2 q=mat2(.7071,-.7071,.7071,.7071)*p/1.25; vec2 a=abs(fract(q)-.5); float wq=max(fwidth(q.x),fwidth(q.y)); if(max(a.x,a.y)<.40-wq*.0&&wq<.45) discard; gRo=.4; gEm+=base*uNight*.35; }
  else if(st==36&&sd>.85){ // street railing: thin bars, white at the top and green below; the far copy (.95) gives way to the detailed one close to the viewer
    float cd=length(vW-cameraPosition), q=p.x/.15, w=fwidth(q), k=smoothstep(.35,.9,w); if(sd>.93&&cd<70.) discard; bool bar=p.y>.93||(p.y>.84&&p.y<.88)||p.y<.07; bool gap=w<.6?fract(q)>.34:mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),5.)>2.5; if(!bar&&gap) discard; base=bar||p.y>.66?vec3(.78,.80,.78):vec3(.022,.19,.085); gRo=.6; }
  else if(st==36){ float q=p.x/1.6,wq=fwidth(q),f=fract(q); bool post=f<.13; bool bar=p.y>.86||p.y<.12; float fb=fract(p.x/.27); if(!post&&!bar&&(fb>.42)&&wq<.35) discard; gRo=.7; }
  else if(st==56){ // People's Square: slabs of .56 m in beige, pink and grey with long strips and patches in darker stone, laid along the axis of the square
    vec2 q=vec2(vW.x-2763.,vW.z-330.); q=vec2(q.x*.99912-q.y*.04198,q.x*.04198+q.y*.99912)/.56; vec2 t=floor(q); float w=max(fwidth(q.x),fwidth(q.y)), k1=1.-smoothstep(.45,1.3,w), k2=1.-.75*smoothstep(1.2,5.,w);
    vec3 A=vec3(.50,.375,.30), B=vec3(.56,.49,.395), c=mix(A,B,.35+.4*step(.55,h1(vec2(floor(q.x/5.),7.)))+.25*step(.6,h1(vec2(floor(q.y/8.),3.))));
    vec4 sz[6]; sz[0]=vec4(15.,3.,.15,1.); sz[1]=vec4(3.,18.,.16,2.); sz[2]=vec4(8.,5.,.10,3.); sz[3]=vec4(18.,1.,.11,4.); sz[4]=vec4(1.,22.,.13,5.); sz[5]=vec4(2.,4.,.12,6.);
    for(int i=0;i<6;i++){ vec4 s=sz[i]; float row=i==0||i==3?floor(q.y/s.y):0., col=i==1||i==4?floor(q.x/s.x):0.; vec2 g=floor((q+vec2(floor(h1(vec2(row,s.w))*s.x),floor(h1(vec2(col,s.w+9.))*s.y)))/s.xy); if(h1(g+s.w*13.7)<s.z){ float r=h1(g*1.7+s.w); c=mix(c,r<.34?vec3(.42,.30,.25):r<.48?vec3(.20,.15,.14):r<.64?vec3(.25,.26,.25):r<.67?vec3(.09,.12,.14):r<.86?vec3(.55,.53,.47):vec3(.47,.41,.33),1.-smoothstep(.25,.9,w/min(s.x,s.y))*.8); } }
    c=mix(vec3(.46,.375,.31),c,k2); c*=mix(1.,.86+.28*h1(t*.73+11.),k1); c*=1.-.42*max(ln(q.x,1.,.022),ln(q.y,1.,.022))*k1; c*=.93+.14*ns(vW.xz*.35); base*=c; gRo=.62; }
  else if(st==37){ base*=.9+.18*ns(vW.xz*3.)+.0; base=mix(base,vec3(.62),max(ln(p.y-1.9,3.6,.16)*step(.42,fract(p.x/15.)),0.)*.8); }
  else if(st==38){ // overlapping cloud scallops: carved for low seeds, painted for high seeds
    float s=.9, row=floor(p.y/(s*.5)); float e=0.; vec2 idk=vec2(0.); for(int k=0;k<2;k++){ float ro=row-float(k); vec2 q=vec2(p.x/s+.5*mod(ro,2.),0.); vec2 o=vec2((fract(q.x)-.5)*s,p.y-ro*s*.5); float d=length(o)/(s*.56); if(d<1.){ e=d; idk=vec2(floor(q.x),ro); break; } }
    float a=smoothstep(.3,.9,fwidth(p.x)/s*2.), rg=abs(fract(e*3.2)-.5)*2.; float ring=mix(smoothstep(.25,.75,rg),.5,a);
    vec3 pc=h1(floor(idk/3.)+sd*7.)<.45?vec3(.05,.25,.33):(h1(idk+sd)<.5?vec3(.55,.09,.05):vec3(.62,.38,.08)); base=sd>.55?mix(base,mix(base*.9,pc,ring),.72):base*mix(.78,1.08,ring); }
  else if(st==39){ gEm+=base*(.25+uNight*1.6); }
  else if(st==40){ vec2 q=vec2(p.x+p.y,p.x-p.y)/3.4,w=fwidth(q); vec2 a=abs(fract(q)-.5); float g=1.-clamp((.5-max(a.x,a.y)-.05)/max(max(w.x,w.y),1e-3)+.5,0.,1.); gGl=.8*(1.-g); base=mix(vec3(.04,.1,.13),base,g); gEm+=vec3(.5,.8,1.)*uNight*.16*(1.-g); }
  else if(st==41&&sd>.97){ vec2 q=p*1.5+1.2*vec2(ns(p*1.1+5.),ns(p*1.1+31.)); float v=ns(q*2.2+.8*sin(q.yx*3.)); base=mix(base,vec3(.74,.76,.78),smoothstep(.50,.56,v)*(1.-smoothstep(.3,1.,fwidth(p.x)*3.)*.6)); }      // blue and white porcelain
  else if(st==41&&sd>.9){ // carved relief: folds and figures cut a hand deep, lit from above left
    vec2 q=p*2.1+1.5*vec2(ns(p*1.3+3.),ns(p*1.3+19.)), d=vec2(-.07,.10); float fw=smoothstep(.25,1.,fwidth(p.x)*4.);
    float a0=ns(q*1.5+.55*sin(q.yx*2.6)), b0=ns((q+d)*1.5+.55*sin((q+d).yx*2.6)), a1=ns(q*5.+4.), b1=ns((q+d*.4)*5.+4.);
    base*=mix(clamp(1.+2.4*(a0-b0)+.8*(a1-b1),.5,1.22)*mix(.86,1.,smoothstep(.3,.5,a0)),.95,fw); }
  else if(st==41&&sd>.68&&sd<.7){ float fz=smoothstep(.4,1.2,fwidth(p.x)); base*=.94+.12*h1(floor(p/vec2(1.28,.98)))*(1.-fz); base*=1.-mix(.72,.1,fz)*max(ln(p.y,.98,.03),ln(p.x,1.28,.03)); base*=.9+.14*ns(p*vec2(.9,.25)); }      // thin stone panels with open dark joints
  else if(st==41){ if(sd>.7&&sd<.88) p*=vec2(1.9,2.1); base*=1.-.2*max(ln(p.y,.75,.04),ln(p.x+.6*floor(p.y/.75),1.3,.04)); base*=.9+.16*ns(p*.5); }
  else if(st==42){ if(sd>.9){ float k=floor(p.y/.145), f=smoothstep(.3,1.,fwidth(p.y)/.145); base*=mix((.8+.34*h1(vec2(k,floor(p.x/2.6+h1(vec2(k,7.))))))*(1.-.62*ln(p.y,.145,.02))*(.88+.2*ns(vec2(p.x*.7,p.y*22.))),.9,f); } else base*=.85+.25*ns(vec2(p.x*4.,p.y*.4)); }
  else if(st==43){ base=mix(vec3(dot(base,vec3(.3,.59,.11))),base,.62)*.86; vec2 c=p/vec2(1.5,3.6),w=fwidth(c),f=fract(c); float g=mix(bx(f.x,.05,.95,w.x)*bx(f.y,.08,.96,w.y),.8,smoothstep(.3,.9,max(w.x,w.y))); base=mix(sd>.9?base*1.35+.015:sd<.12?vec3(.55):sd<.62?vec3(.13,.15,.155):vec3(.26,.28,.29),base,g); gGl=g*.85; float on=step(h1(floor(c)+sd),.35); float bk=h1(floor(p/vec2(9.,14.))+sd*31.); gEm+=vec3(1.,.8,.5)*mix(on*.6,.03+.16*bk*bk,smoothstep(.3,.9,w.x))*g*uNight*(1.-uLate*.6); }
  else if(st==44){ // stacked balconies: slab edge, parapet, glazing with sashes; vH is the storey height
    float y=p.y/vH, wy=fwidth(y), fy=fract(y), fx=p.x/1.12, wx=fwidth(fx), lo=smoothstep(.25,.8,max(wy,wx*.5)); float par=1.-bx(fy,.40,.93,wy), slab=1.-bx(fy,.035,.985,wy); float gl=(1.-par)*mix(1.-ln(p.x,1.12,.06),.9,lo); gl=mix(gl,.5,lo);
    float r=h1(vec2(floor(y),sd*77.)); vec3 g=mix(vec3(.05,.07,.09),mix(vec3(.40,.35,.28),vec3(.30,.36,.42),h1(vec2(floor(y),sd*13.)))*.55,step(.55,r)*step(fract(fx+r),.62)); vec3 pc=sd>.5?mix(vec3(.05,.11,.15),vec3(.55),.25):base*1.08; base=mix(mix(base,pc,par),vec3(.60,.58,.54),slab*(1.-lo)); base=mix(base,g,gl); gGl=max(gl*.45,(sd>.5?par*.4:0.)*(1.-slab)); float on=step(r,.4*(1.-uLate*.75)); float cu=step(.40,h1(vec2(floor(y)+7.,sd*31.)))*step(fract(fx+r*3.),.58); vec3 room=mix(vec3(1.,.72,.42),vec3(1.,.86,.66),h1(vec2(floor(y),sd*51.)))*mix(.34+.62*fy*fy,.80+.10*sin(p.x*34.),cu);      // curtains drawn in places, elsewhere a look at the lit ceiling
    gEm+=gl*uNight*mix(on*.68*room,vec3(.10,.072,.042),lo); base*=mix(.8,1.,smoothstep(0.,6.,p.y)); }
  else if(st==45){ // air-conditioner fan grille
    vec2 q=vec2(p.x-.30,p.y-.28); float d=length(q); base*=.92; if(d<.215){ float rg=ln(d,.045,.016); base=mix(vec3(.05),vec3(.42),rg+step(d,.05)); } else base*=1.-.25*ln(p.y,.06,.02)*step(.62,p.x); }
  else if(st==46){ // roller shutters and louvres
    base*=1.-.30*ln(p.y,.12,.035); base=mix(base,vec3(.9),bx(p.y,vH*.42,vH*.42+.1,.02)*.4); gRo=.55; }
  else if(st==49){ float n1=ns(p*1.3+sd*9.),n2=ns(p*vec2(4.6,3.1)),n3=ns(p*13.); float k=1.-smoothstep(.25,.9,fwidth(p.x)*6.); base*=.62+.42*n1+(.34*(n2-.5)+.24*(n3-.5))*k; base*=1.-.55*smoothstep(.36,.22,n2)*k; vec2 q=vec2(vW.x+vW.z*.73,vW.y+vW.z*.41); float r1=ns(q*2.9+sd*31.),r3=ns(q*7.3+vW.y*2.),r4=ns(q*17.); float hol=smoothstep(.46,.18,r1)*.6+smoothstep(.40,.16,r3)*.55; base=mix(base,base*mix(vec3(1.),vec3(1.06,1.,.86),step(.5,r1))*(1.32-hol)*(.80+.42*r4),k); }
  else if(st==48){ // clipped hedge
    float a=ns(vW.xz*7.+vW.y*9.), b=ns(vec2(vW.x+vW.z,vW.y*1.3)*21.); base*=.45+.75*a*.6+.6*b*.6; base*=mix(.55,1.1,smoothstep(0.,.7,vW.y)); }
  else if(st==47){ // signal heads: east-west and north-south take turns, matched by the traffic in life.js
    float ew=step(abs(vNw.z),abs(vNw.x)); float ph=fract(uTime/44.+vK_.y); float gn=ew>.5?step(ph,.42):step(.5,ph)*step(ph,.92); float am=ew>.5?step(.42,ph)*step(ph,.5):step(.92,ph); int L=int(p.y*3.); float on=L==0?gn:(L==1?am:1.-gn-am); vec3 lc=L==0?vec3(.08,.9,.45):(L==1?vec3(1.,.62,.08):vec3(1.,.08,.05)); vec2 q=vec2(p.x-.5,fract(p.y*3.)-.5); float d=length(q); base=vec3(.02); if(d<.38){ base=lc*.10; gEm+=lc*lc*on*1.1; } }
  if(st==34) gEm+=base*vec3(1.,.64,.32)*uNight*(.05+(sd>.9?.2:.75)*exp(-max(p.y,0.)/5.5))*(1.-uLate*.7);
  else if(st==8) gEm+=base*vec3(1.,.7,.4)*uNight*.22*(1.-uLate*.7);
  else if(st==21) gEm+=base*vec3(1.,.74,.46)*uNight*.09*(1.-uLate*.7);
  else if(st>=53&&st<=55) gEm+=base*vec3(1.,.80,.55)*uNight*.9*(1.-uLate*.7);      // lamps under the eaves
  if(st>=20&&st!=33&&st!=39&&st!=47) gEm+=base*vec3(1.,.72,.45)*uNight*.022;
  if(vNw.y>.9&&vW.y<.32&&(st==22||st==30||st==31||st==32||st==41||st==56)) gEm+=base*vec3(1.,.66,.38)*uNight*(.16+.26*ns(vW.xz*.045))*(1.-uLate*.5);     // paving under the street lamps
  base=mix(base,uSrc*(.35+.65*dot(base,vec3(.33))),uTint*.86);
  if(uWet>0.){ base*=1.-.2*uWet; gRo*=1.-.4*uWet; }
  if(uSnow>0.&&st!=33){ float up=smoothstep(.5,.85,vNw.y)*uSnow*(.72+.28*ns(vW.xz*.6)); base=mix(base,vec3(.78,.82,.88),up); gGl*=1.-up; gRo=mix(gRo,.95,up); }
  diffuseColor.rgb=base;
}
`;

export function facadeMaterial(source = '#d9c79a', o = {}) {
  const src = new THREE.Color(source || '#ffffff');   // null: never tinted by source
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1, ...o });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uSrc: { value: src } }, source ? {} : { uTint: { value: 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF; attribute float aH; varying vec2 vUV_; flat varying vec3 vK_; varying vec3 vW; varying vec3 vNw;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#if defined(USE_INSTANCING_COLOR) && !defined(GAIT)\n if(min(color.r,min(color.g,color.b))<.99) vColor.rgb=color.rgb;      // only white parts take the colour of the copy\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vUV_=aF.xy; vK_=vec3(aF.zw,aH); vec4 wp_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_;
        #endif
        vNw=mat3(modelMatrix)*objectNormal; vW=(modelMatrix*wp_).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(gRo,.09,gGl);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(gMe,.72,gGl); diffuseColor.rgb=mix(diffuseColor.rgb,(diffuseColor.rgb*2.6+.12)*mix(vec3(.72,.94,1.19),vec3(1.),uNight),gGl);')
      .replace('#include <normal_fragment_maps>', 'vec3 gUp=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; if(gGl>.2) normal=normalize(normal+cross(gUp,normal)*gTl.x+gUp*gTl.y);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if(gGl>.2&&abs(vNw.y)<.6) reflectedLight.indirectSpecular*=mix(vec3(1.),mirrored(inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix),vW),gGl);');
  };
  m.customProgramCacheKey = () => 'facade';
  return m;
}
