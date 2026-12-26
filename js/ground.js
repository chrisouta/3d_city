// Ground, water, embankments, lane markings, raised roads and rail tracks.
//
// The land is flat, so ground layers are painted back to front in one draw order with
// depth test set to "always". That gives exact edges with no z-fighting at any zoom.
// Water sits 2.6 m lower and is painted first; it shows through holes in the ground.
import * as THREE from 'three';
import { U } from './facade.js';
import { Mesher, S, lin } from './mesher.js';

export const WATER_Y = -2.6, POND_Y = -.42;
const PAL = ['#8f9a5a', '#a19d95', '#617b40', '#a9a299', '#5d5c59', '#baa79a', '#a08a66', '#56803f', '#a4483a', '#77716a', '#6d6e70', '#a3a29c', '#a39d93', '#3f6f86', '#8b8c8a', '#c9d3d4', '#b3a084', '#64883f'].map(c => new THREE.Color(c));

// real colours of the open land, from a Sentinel-2 picture with the buildings and roads taken out (tools/land.py)
export const LAND = { uLand: { value: null }, uLandOn: { value: 0 }, uLandBox: { value: new THREE.Vector4(-9400, -9200, 12100, 7500) } }, SHORE = { uLand: { value: null }, uLandOn: { value: 0 }, uLandBox: { value: new THREE.Vector4(-3940, -4020, 4050, 3740) } };
export function loadLand(url, to = LAND) { new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; to.uLand.value = t; to.uLandOn.value = 1; }); }

export function groundMaterial(coast, mask = false) {      // mask: write ground colour and grass cover for grass.js
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0, envMapIntensity: .55 });
  m.depthFunc = THREE.AlwaysDepth;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, coast ? SHORE : LAND, { uCoast: { value: coast ? 1 : 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; varying float vK; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK; vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vK; varying vec3 vW; uniform float uNight, uCoast, uWet, uSnow, uLandOn; uniform sampler2D uLand; uniform vec4 uLandBox; float gWet=0., gPud=0., gGrass=0., gPol=0.;
      float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.); }
      float hb(vec2 i){ uvec2 q=uvec2(ivec2(i)+32768); uint n=q.x*1597334677u^q.y*3812015801u; n=(n^(n>>15))*1597334677u; n^=n>>13; return float(n&65535u)/65536.; }      // exact on whole numbers: tools/build_parking.py has to find the same lawns
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return ns(p)*.55+ns(p*2.13+7.)*.3+ns(p*4.7+3.)*.15; }
      float ln(float x,float per,float wd){ float q=x/per,w=fwidth(q); float f=abs(fract(q-.5)-.5); float k=wd/per*.5; return mix(clamp((k-f)/max(w,1e-4)+.5,0.,1.),k*2.,smoothstep(.3,.9,w)); }
      float green(vec2 w){ vec2 q=(w-uLandBox.xy)/(uLandBox.zw-uLandBox.xy); if(uLandOn<.5||q.x<.01||q.y<.01||q.x>.99||q.y>.99) return .5; vec3 L=textureLod(uLand,vec2(q.x,1.-q.y),1.).rgb; return smoothstep(.88,1.12,L.g/max(L.r,.01)); }      // how green the photograph is here
      vec3 slab(vec3 b, vec2 p, float d){ float k=1.-smoothstep(16.,62.,d); if(k<=0.) return b; float r=mod(floor(p.y/.3),2.); vec2 q=vec2(p.x/.6+.5*r,p.y/.3); float j=h1(floor(q)); float g=max(ln(p.x+.3*r-.3,.6,.016),ln(p.y-.15,.3,.016)); return b*mix(vec3(1.),mix(vec3(1.),vec3(1.05,.95,.90),step(.7,h1(floor(q)+9.)))*(.80+.36*j)*(1.-.42*g)*(.93+.14*ns(p*13.)),k); }
      // granite paving as in photographs of the squares: one warm tone, slabs that differ only a little, now and then a replaced one
      vec3 gran(vec3 b, vec2 p, vec2 sz, float run, float mixd){ vec2 q=p/sz; q.x+=run*mod(floor(q.y),2.); vec2 id=floor(q); float k=1.-smoothstep(.35,1.,max(fwidth(p.x)/sz.x,fwidth(p.y)/sz.y)), h=h1(id), g=h1(id+57.); vec3 t=h<.46?vec3(1.0,.97,.94):h<.72?vec3(.95,.89,.84):h<.93?vec3(1.06,1.03,.99):h<.992?vec3(.88,.84,.82):vec3(.70,.68,.68); t=mix(vec3(.96),t,mixd)*(.92+.16*g)*(.94+.12*ns(p*23.)); float j=max(ln(p.x+run*sz.x*mod(floor(p.y/sz.y),2.),sz.x,.018),ln(p.y,sz.y,.018)); gPol=k*(.55+.45*g); return b*mix(vec3(.96,.92,.89),t*(1.-.4*j),k); }
      vec3 blades(vec3 b, vec2 p, float d){ float k=1.-smoothstep(12.,75.,d); return k>0.?b*mix(1.,.55+.55*ns(p*vec2(9.,13.))+.35*ns(p*vec2(31.,27.)),k):b; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { int k=int(vK+.5); vec2 p=vW.xz; vec3 b=diffuseColor.rgb; float d=length(cameraPosition-vW), near=1.-smoothstep(120.,520.,d);
        if(k==0){ gGrass=.5; vec2 c=vec2(p.x/165.,p.y/74.); c.x+=.37*floor(c.y); vec2 id=floor(c); float h=h1(id), g=h1(id+9.); vec3 a=mix(vec3(.165,.20,.095),vec3(.32,.295,.185),h); a=mix(a,vec3(.27,.225,.155),step(.8,g)); a=mix(a,vec3(.105,.155,.062),step(g,.24));       // tones from the rim of the satellite picture
          b=a*(.82+.3*fb(p*.02)); b*=1.-.14*ln(p.y+h*3.,2.4,1.)*near; vec2 f=abs(fract(c)-.5); float e=smoothstep(.485,.5,max(f.x,f.y)); b=mix(b,vec3(.16,.17,.08),e*.7);
          if(uCoast>.5){ float n1=fb(p*.006), n2=fb(p*.03+9.); vec3 s=mix(vec3(.38,.33,.24),vec3(.30,.27,.17),n2); s=mix(s,vec3(.23,.25,.11),smoothstep(.45,.62,n1+.25*(n2-.5))); s=mix(s,vec3(.36,.16,.13),smoothstep(.63,.72,fb(p*.011+30.))*.35); b=s*(.85+.3*ns(p*.4)*near+.1*(1.-near)); } }
        else if(k==2||k==17){ gGrass=k==2?1.:.8; float n=fb(p*.045); b*=vec3(.80,.60,.46)*(.72+.55*n); b*=.9+.2*ns(p*1.4)*near+.1*(1.-near); b=blades(b,p,d); }
        else if(k==12){      // yards: rectangular beds with kerbs, round seats cut into some, paving between; straight in some places, winding in others
          vec2 o=p+(vec2(fb(p*.016),fb(p*.016+9.))-.5)*52.*smoothstep(.44,.6,fb(p*.0023+3.)); vec2 C=vec2(46.,34.), c=o/C; c.x+=.43*floor(c.y); vec2 id=floor(c), q=(fract(c)-.5)*C, H=C*.5; float ga=green(vec2(id.x+.5-.43*id.y,id.y+.5)*C), g=hb(id+17.), h=hb(id+3.);
          if(g<.62-.42*ga){ H.x*=.5; h=fract(h+.37*step(0.,q.x)); q.x=abs(q.x)-H.x; } if(g>.34+.40*ga){ H.y*=.5; h=fract(h+.59*step(0.,q.y)); q.y=abs(q.y)-H.y; }
          H-=1.2+1.3*step(.6,hb(id+31.)); vec2 e=abs(q)-H+1.6; float s=length(max(e,0.))+min(max(e.x,e.y),0.)-1.6; if(h>.74) s=max(s,min(H.x,H.y)*.62-length(q)); float gn=green(p); s=mix(9.,s,step(hb(id+vec2(floor(h*97.),51.)),mix(.10,.98,ga)))+1.6*(.5-gn)*step(s,3.);
          float aa=max(.03,length(fwidth(p))*.45), lawn=1.-smoothstep(-aa,aa,s), curb=(1.-smoothstep(-aa,aa,s-.2))*(1.-lawn); lawn=mix(lawn,.55,smoothstep(1200.,3600.,d)*.7); gGrass=step(.6,lawn);
          // worn concrete in 5 m bays, patched asphalt or small slabs, changing from yard to yard
          float ty=ns(p*.0105+70.)+.10*(ns(p*.06)-.5), st=fb(p*.33+11.), edge=.004+.0004*d; vec3 con=b*(.74+.34*fb(p*.08))*(1.-.24*max(ln(p.x+.6*ns(p*.05),5.,.045),ln(p.y,5.,.045))*near)*(1.-.20*smoothstep(.55,.72,st)*near)*(.95+.1*ns(p*5.)*near);
          vec3 asp=vec3(.150,.148,.146)*(.78+.42*fb(p*.10+5.))*(.93+.14*ns(p*7.)*near); asp=mix(asp,asp*.72,smoothstep(.60,.62,ns(p*.16+31.))*.8*near); vec3 pav=slab(b*(.94+.12*fb(p*.06))*(1.-.13*max(ln(p.x,2.4,.08),ln(p.y,2.4,.08))*near),p,d);
          pav=mix(pav,con,smoothstep(.30-edge,.30+edge,ty)); pav=mix(pav,asp,smoothstep(.60-edge,.60+edge,ty));  b=mix(pav,vec3(.42,.40,.36),curb*near*.6); b=mix(b,blades(vec3(.100,.135,.038)*(.84+.3*h)*(.72+.45*ns(p*.3)+.25*ns(p*2.3)*near),p,d),lawn); }
        else if(k==1||k==11){ b*=.88+.2*fb(p*.05); b*=1.-.12*max(ln(p.x,5.,.09),ln(p.y,5.,.09)); }
        else if(k==16){ b*=.7+.55*fb(p*.09); b=mix(b,vec3(.15,.2,.08),smoothstep(.62,.72,fb(p*.06+40.))*.7); }
        else if(k==3){ b*=.92+.12*ns(p*.4); b*=1.-.16*max(ln(p.x,1.8,.07),ln(p.y,1.8,.07))*near; b=slab(b,p,d); }
        else if(k==4||k==14){ b*=vec3(1.0,.965,.95)*(k==14?1.22:1.)*(.72+.56*smoothstep(.25,.75,ns(p*.0023+5.)))*(.82+.36*fb(p*.11)); b*=.9+.2*ns(p*7.)*near;      // tones measured in street photos; repairs, cracks, manholes and grit show close by
          float nr=1.-smoothstep(30.,160.,d); if(nr>0.){ vec2 c=vec2(p.x/27.,p.y/19.), id=floor(c), f=(c-id)*vec2(27.,19.); float h=h1(id+3.), h2=h1(id+17.); vec2 z=h2>.5?vec2(3.+6.*h2,1.3+h):vec2(1.2+h,2.5+7.*h2), o=vec2(4.+12.*h1(id+5.),4.+8.*h1(id+8.)), e=abs(f-o)-z*.5;
            float in1=step(.45,h)*(1.-smoothstep(-.03,.03,max(e.x,e.y))), rim=step(.45,h)*(1.-smoothstep(.02,.07,abs(max(e.x,e.y)))); b*=mix(1.,h2>.3?.76:1.12,in1*nr); b*=1.-.42*rim*nr;
            vec2 jg=(vec2(ns(p*1.7+3.),ns(p*1.7+29.))-.5)*.5+(vec2(ns(p*7.),ns(p*7.+13.))-.5)*.14, cq=abs(fract((p+jg)/vec2(23.,14.))-.5)*vec2(23.,14.); vec2 cs=step(.52,vec2(h1(floor(p/vec2(23.,9.)+vec2(.0,.3))+41.),h1(floor(p/vec2(7.,14.)+vec2(.3,.0))+53.))); float fw=max(.012,fwidth(p.x)+fwidth(p.y)); vec2 cl=(1.-smoothstep(fw*.4,fw*1.1,cq))*cs; b*=1.-.38*max(cl.x,cl.y)*nr*(1.-smoothstep(14.,48.,d));
            vec2 mc=p/vec2(31.,23.), mi=floor(mc), mo=(mc-mi-.2-.6*vec2(h1(mi+1.),h1(mi+2.)))*vec2(31.,23.); float mr=length(mo); if(mr<.6){ float hole=1.-smoothstep(.36,.38,mr); float pat=.75+.35*step(.5,fract(mo.x*9.))*step(.5,fract(mo.y*9.)); b=mix(b*(1.-.35*smoothstep(.55,.4,mr)),vec3(.075,.07,.066)*pat,hole*step(.35,h1(mi+6.))); }
            b*=1.+.16*(h1(floor(p*85.))-.5)*(1.-smoothstep(4.,16.,d)); } }
        else if(k==5){ float kite=1.-smoothstep(150.,151.,length(p-vec2(-1455.,222.))); vec2 o=p-vec2(-1451.8,244.8), c=floor(p/18.), f=fract(p/18.)*18.; float R=length(o), h=h1(c+3.), fw=max(.03,(fwidth(p.x)+fwidth(p.y))*.5), fade=1.-smoothstep(250.,900.,d); b*=.93+.14*fb(p*.03);
          b*=mix(mix(vec3(.94,.80,.71),vec3(.93,.90,.86),step(.62,h)),vec3(.70,.585,.53),kite); vec2 e=min(f,18.-f); float m=min(e.x,e.y);      // elsewhere bays of 18 m framed by a grey margin and a dark polished band
          float ang=atan(o.y,o.x), st=abs(fract(ang/.5236-.03)-.5)*.5236*R, ring=abs(R-33.)-.42, ri2=abs(R-54.)-.42; ring=min(ring,ri2); float spoke=mix(9.,.2618*R-st-.62,step(33.,R)); if(kite>.5) m=min(max(ring,0.),max(spoke,0.))+.45*step(0.,min(ring,spoke));
          float dark=(1.-smoothstep(.45,.45+fw,m))*fade, edge=(1.-smoothstep(1.35,1.35+fw,kite>.5?max(spoke,0.)+.3:m))*(1.-dark)*fade;
          b=gran(b,h1(c+11.)<.5&&kite<.5?p.yx:p,kite>.5?vec2(.6,.3):vec2(.6,.3),.5,.8); b=mix(b,vec3(dot(b,vec3(.33)))*vec3(.92,.94,.95),edge*.8); b=mix(b,vec3(.10,.115,.14)*(.85+.3*ns(p*.8)),dark*.86); gPol=max(gPol*.6,dark*fade); }
        else if(k==6){ b*=.7+.55*fb(p*.035); b=mix(b,vec3(.1,.2,.09),smoothstep(.6,.66,fb(p*.018+20.))*.75); }
        else if(k==7){ b*=.9+.16*step(.5,fract(p.x/11.)); }
        else if(k==9){ b*=.72+.45*ns(p*2.6)*near+.22*(1.-near); }
        else if(k==10){ b=mix(b,vec3(.55),ln(p.x,2.6,.12)*step(.22,fract(p.y/16.))*.8); }
        else if(k==15){ vec2 c=floor(p/vec2(90.,60.)); b=mix(vec3(.45,.55,.57),vec3(.62,.6,.55),h1(c)); b*=1.-.4*max(ln(p.x,90.,3.),ln(p.y,60.,3.)); }
        if((k==1||k==3||k==11||k==12)&&uCoast<.5){ float fun=1.-smoothstep(150.,170.,length((p-vec2(2648.,-775.))*vec2(1.,.92))); if(fun>0.){ float lu=dot(b,vec3(.3,.59,.11)), gr=smoothstep(1.02,1.25,b.g/max(b.r,.01)); vec3 br=vec3(.262,.118,.096), so=mix(vec3(.175,.135,.095),vec3(.135,.128,.12),smoothstep(.45,.55,fb(p*.021+7.))); b=mix(b,(k==3?br:mix(so,br,step(.62,ns(p*.03+3.))))*(.8+.4*fb(p*.3))*clamp(lu/.30,.55,1.25),fun*(1.-gr)*.9); } }
        if(uLandOn>.5&&(k==0||k==1||k==2||k==6||k==11||k==12||k==15||k==16||k==17)){ vec2 q=(p-uLandBox.xy)/(uLandBox.zw-uLandBox.xy); vec2 e=min(q,1.-q); float in_=smoothstep(0.,.02,min(e.x,e.y));
          vec2 j=(vec2(ns(p*.11),ns(p*.11+31.))-.5)*9.+(vec2(ns(p*.7),ns(p*.7+17.))-.5)*4.*near; j*=1.-smoothstep(500.,1500.,d); vec2 lu_=1./(uLandBox.zw-uLandBox.xy), uv=vec2(q.x+j.x*lu_.x,1.-q.y-j.y*lu_.y);      // break up the 10 m pixels near the camera
          vec2 px=(p+j-uLandBox.xy)/10.-.5, ip=floor(px), fp=px-ip; fp=mix(smoothstep(.25,.75,fp),fp,smoothstep(300.,900.,d)); uv=(ip+fp+.5)*10.*lu_; uv.y=1.-uv.y; vec3 L=texture2D(uLand,uv).rgb; L=max(vec3(.004),mix(vec3(dot(L,vec3(.3,.59,.11))),L,1.25))*.84+.004; float lu=dot(L,vec3(.3,.59,.11)); L*=min(1.,mix(k==15?.62:.40,.22,float(k==12||k==16||k==11||k==1))/lu); float far=smoothstep(350.,2200.,d), gn=smoothstep(1.0,1.35,L.g/max(L.r,.01));
          float w=k==0?.96:k==15?.94:(k==2||k==17)?mix(.25,.62,far):k==6?.8:k==16?mix(.35,.6,far):k==12?mix(.12,.6,far):mix(.2,.6,far);
          float det=k==0?(.72+.5*fb(p*.055)+.12*(ns(p*1.3)-.5)*near)*(1.-.17*ln(p.y+h1(floor(p/170.))*3.,mix(1.1,2.4,gn),.8)*near):clamp(dot(b,vec3(.3,.59,.11))/max(.02,dot(diffuseColor.rgb,vec3(.3,.59,.11))),.45,1.6);
          vec3 s=L*det; if(k==0){ s=blades(s,p,d*(1.+3.*(1.-gn))); gGrass=mix(gGrass,.55*gn,in_); } b=mix(b,s,w*in_);
          if(k==0||k==6||k==16){ float bare=1.-gn, wd=smoothstep(.53,.68,fb(p*.21+50.)+.24*(ns(p*2.3)-.5)+.16*(ns(p*6.1)-.5))*bare, nb=1.-smoothstep(25.,170.,d);      // bare soil: clods, pebbles, wheel tracks and patches of weeds near the camera
            if(nb>0.){ float t=ln(p.x*.8+p.y*.6+9.*ns(p*.02),21.,.55)+ln(p.x*.8+p.y*.6+9.*ns(p*.02)+1.7,21.,.55); b*=mix(1.,.70+.38*ns(p*2.7)+.26*ns(p*8.9)+.14*ns(p*31.)-.16*t*step(.5,float(k)),nb*bare); b=mix(b,vec3(.60,.55,.46)*lu*2.2,step(.965,h1(floor(p*vec2(6.3,5.7))))*nb*bare*.5*(1.-smoothstep(8.,30.,d))); b=mix(b,vec3(.128,.150,.058)*(.65+.7*ns(p*7.3)),wd*nb*.72); }
            gGrass=max(gGrass,.62*wd*in_); } }
        if(uWet>0.||uSnow>0.){ float hard=(k==4||k==14||k==3||k==5||k==1||k==11||k==12||k==10)?1.:0.; gWet=uWet*mix(.5,1.,hard); gPud=smoothstep(.55,.64,fb(p*.12+3.))*hard*uWet*(1.-smoothstep(200.,900.,d)); b*=mix(1.,.6,gWet);
          float lie=k==4||k==14?.10+.75*smoothstep(.5,.68,fb(p*vec2(.21,.23)+5.)):hard>.5?.55+.45*smoothstep(.35,.6,fb(p*.2)):.93; b=mix(b,vec3(.76,.80,.86)*(.9+.14*fb(p*.4)),lie*uSnow); }
        diffuseColor.rgb=b; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(mix(roughnessFactor,.42,gPol),.45,gWet),.05,gPud);')
      .replace('#include <emissivemap_fragment>', '{ int k=int(vK+.5); float pv=(k==3||k==5||k==1||k==11||k==12)?.10:(k==4||k==14)?.034:.03; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.46)*uNight*pv*(1.-uCoast*.7); }');
  };
  if (mask) { const f = m.onBeforeCompile; m.blending = THREE.NoBlending; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(diffuseColor.rgb,gGrass);').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); }; }
  m.customProgramCacheKey = () => mask ? 'groundmask' : 'ground'; return m;
}

export function waterMaterial(coast, pond) {
  const m = new THREE.MeshStandardMaterial({ color: pond ? '#3b4a2e' : '#2c403c', roughness: .06, metalness: .0, envMapIntensity: 1.15 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uCity: { value: coast ? .18 : 1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uTime,uNight,uCity;
      float h1(vec2 p){ uvec2 q=uvec2(ivec2(floor(p+.5)))*uvec2(1597334673U,3812015801U); return float(((q.x^q.y)*1597334673U)>>8)/16777216.; }      // whole numbers: a hash on fract() rounds differently on two sides of a cell and leaves a straight seam
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
      vec3 waves(vec2 p, float px){      // slope of fourteen crossing wave trains, 9 m down to 20 cm long, plus the slope that is too small to draw
        vec2 g=vec2(0.), w=p+2.2*(vec2(ns(p*.06+uTime*.02),ns(p*.06+21.-uTime*.02))-.5); float L=9., lost=0., gust=.45+1.1*ns(p*.017+uTime*.03);
        for(int i=0;i<14;i++){ float n=float(i), a=.7+1.35*sin(n*2.41+.8), k=6.2832/L, s=(i<4?.026:.062)*gust, see=1.-smoothstep(.22,.55,px/L); vec2 D=vec2(cos(a),sin(a)); g+=D*cos(dot(D,w)*k+uTime*sqrt(9.8*k)*.8+n*1.9)*s*see; lost+=s*s*(1.-see*see); w+=D.yx*vec2(-1.,1.)*sin(dot(D,w)*k*.37+n)*L*.10; L*=.745; }
        return vec3(g,lost); }`)
      .replace('#include <normal_fragment_maps>', `vec3 wR; { vec2 p=vW.xz; vec3 q=waves(p,max(length(dFdx(p)),length(dFdy(p)))); vec3 n=normalize(vec3(-q.x,1.,-q.y)); roughnessFactor=sqrt(roughnessFactor*roughnessFactor+q.z*3.2); wR=reflect(normalize(vW-cameraPosition),n); normal=normalize((viewMatrix*vec4(n,0.)).xyz); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n reflectedLight.indirectSpecular*=mix(mix(.68,.50,uCity),1.,smoothstep(.03,.26,wR.y))*mix(vec3(.80,.97,1.20),vec3(1.),uNight); // banks, trees and houses stand in front of the pale horizon`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=.75+.5*ns(vW.xz*.012);')
      // long wavering reflections of lit windows and lamps, radiating towards the viewer
      .replace('#include <emissivemap_fragment>', `if(uNight>.02){ vec3 v=vW-cameraPosition; float D=length(v); float a=atan(v.z,v.x)*95.+(ns(vW.xz*.35+uTime*.5)-.5)*1.1; float i=floor(a), f=fract(a)-.5, r=h1(vec2(i,3.)), q=h1(vec2(i,11.)); float g=pow(1.-abs(v.y)/D,2.5), w=smoothstep(.38,.8,ns(vW.xz*vec2(.55)+vec2(uTime*.5,uTime*.3))); vec3 c=q>.95?vec3(1.,.2,.12):q>.78?vec3(.6,.72,1.):vec3(1.,.62,.30); totalEmissiveRadiance+=c*exp(-f*f*16.)*step(.5,r)*(.15+.85*w)*g*uNight*uCity*(.05+.22*r*q)*smoothstep(4000.,300.,D); }`);
  };
  m.customProgramCacheKey = () => 'water'; return m;
}

function markMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 }); m.depthFunc = THREE.AlwaysDepth;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aM; varying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;').replace('#include <color_fragment>', `#include <color_fragment>
      { int t=int(vM.z+.5); if(t==1&&fract(vM.x/15.)>.42) discard; if(t==3&&fract(vM.x/1.15)>.5) discard;
        if(t==5){ float f=fract(vM.x/.62); if(vM.y>.12&&vM.y<.88) { if(f>.34) discard; diffuseColor.rgb=vec3(.22,.19,.16); } else diffuseColor.rgb=vec3(.3,.29,.29); }
        else diffuseColor.rgb=t==2?vec3(.72,.42,.05):t==7?vec3(.62,.40,.05)*(1.-.45*step(.86,fract(vM.x/.3)))*(1.-.30*step(.55,fract(vM.y*4.))):t==6?vec3(.40,.385,.36)*(1.-.35*step(.97,fract(vM.x/.99))):vec3(.66); }`);
  };
  m.customProgramCacheKey = () => 'marks'; return m;
}

// thin ribbons painted on the road surface; aM = (metres along, 0..1 across, type)
class Ribbons {
  constructor() { this.t = new Map(); }
  bin(x, z) { const k = Math.floor(x / 1000) + ',' + Math.floor(z / 1000); let b = this.t.get(k); if (!b) this.t.set(k, b = { p: [], m: [], i: [] }); return b; }
  strip(P, off, w, type) {      // P: [[x,z],...], off: metres to the right of travel
    let u = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[i + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < .01) continue;
      const nx = -dz / L, nz = dx / L, a = off - w / 2, b = off + w / 2, B = this.bin(x0, z0), k = B.p.length / 3;
      B.p.push(x0 + nx * a, .02, z0 + nz * a, x1 + nx * a, .02, z1 + nz * a, x1 + nx * b, .02, z1 + nz * b, x0 + nx * b, .02, z0 + nz * b);
      B.m.push(u, 0, type, u + L, 0, type, u + L, 1, type, u, 1, type); B.i.push(k, k + 2, k + 1, k, k + 3, k + 2); u += L;
    }
  }
  tri(a, b, c, type) { const B = this.bin(a[0], a[1]), k = B.p.length / 3, up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; for (const p of [a, b, c]) { B.p.push(p[0], .02, p[1]); B.m.push(0, .5, type); } up ? B.i.push(k, k + 2, k + 1) : B.i.push(k, k + 1, k + 2); }
  build(group, mat, order) {
    const out = [];
    for (const [k, b] of this.t) {
      const g = new THREE.BufferGeometry(), n = b.p.length / 3, nor = new Int8Array(n * 4); for (let i = 0; i < n; i++) nor[i * 4 + 1] = 127;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(b.m), 3)); g.setIndex(b.i);
      const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.receiveShadow = true; const [x, z] = k.split(',').map(Number); m.userData = { cx: x * 1000 + 500, cz: z * 1000 + 500 }; group.add(m); out.push(m);
    }
    return out;
  }
}

export function buildGround(group, tiles, net, facade, far, sea = null, wide = null) {
  const mat = groundMaterial(!!sea), land = [];
  for (const [tx, tz, L, lift = 0] of tiles) {
    let n = 0, ni = 0; for (const l of L) { n += l[1].length / 2; ni += l[2].length; }
    const p = new Float32Array(n * 3), c = new Uint8Array(n * 4), k = new Uint8Array(n), nor = new Int8Array(n * 4), ix = new Uint32Array(ni); let a = 0, b = 0;
    for (const [kind, v, idx] of L) {
      const s = a, col = PAL[kind];
      for (let i = 0; i < v.length; i += 2) { p[a * 3] = v[i] / 10; p[a * 3 + 2] = v[i + 1] / 10; c[a * 4] = col.r * 255; c[a * 4 + 1] = col.g * 255; c[a * 4 + 2] = col.b * 255; c[a * 4 + 3] = 255; nor[a * 4 + 1] = 127; k[a++] = kind; }
      for (let i = 0; i < idx.length; i += 3) {
        const [i0, i1, i2] = [idx[i] + s, idx[i + 1] + s, idx[i + 2] + s], cr = (p[i1 * 3] - p[i0 * 3]) * (p[i2 * 3 + 2] - p[i0 * 3 + 2]) - (p[i1 * 3 + 2] - p[i0 * 3 + 2]) * (p[i2 * 3] - p[i0 * 3]);
        ix[b++] = i0; if (cr > 0) { ix[b++] = i2; ix[b++] = i1; } else { ix[b++] = i1; ix[b++] = i2; }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(k, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    const m = new THREE.Mesh(g, mat); m.position.set(tx * 1000, 0, tz * 1000); m.receiveShadow = true; m.renderOrder = -5 + lift; group.add(m); land.push(m);
  }
  const ext = net.find(r => r[0] === 'ext').slice(1).map(v => v / 10), [x0, z0, x1, z1] = ext;
  // fields out to the horizon
  {
    const F = far, [X0, Z0, X1, Z1] = wide || ext, q = [...(sea ? [] : [[-F, -F, F, Z0]]), [-F, Z1, F, F], [-F, wide ? -19000 : Z0, X0, Z1], [X1, wide ? -2200 : Z0, F, Z1]], p = [], k = [], nor = [], c = [], ix = [];
    for (const [a, b, d, e] of q) { const i = p.length / 3; p.push(a, 0, b, d, 0, b, d, 0, e, a, 0, e); for (let j = 0; j < 4; j++) { k.push(0); nor.push(0, 1, 0); c.push(1, 1, 1); } ix.push(i, i + 2, i + 1, i, i + 3, i + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix);
    const m = new THREE.Mesh(g, mat); m.renderOrder = -6; group.add(m); land.push(m);
  }
  // water
  {
   for (const pond of [0, 1]) {
    const p = [], ix = [], nor = [], Y = pond ? POND_Y : WATER_Y;
    if (sea && !pond) { const F = far, b = wide ? wide[3] : z0; p.push(-F, WATER_Y, -F, F, WATER_Y, -F, F, WATER_Y, b, -F, WATER_Y, b); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); ix.push(0, 2, 1, 0, 3, 2); }
    for (const [, v, idx] of wide ? [] : net.filter(r => r[0] === 'water' && (r[3] || 0) === pond)) {
      const s = p.length / 3; for (let i = 0; i < v.length; i += 2) { p.push(v[i] / 10, Y, v[i + 1] / 10); nor.push(0, 1, 0); }
      for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] + s, idx[i + 1] + s, idx[i + 2] + s], cr = (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]); cr > 0 ? ix.push(a, c, b) : ix.push(a, b, c); }
    }
    if (!ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, waterMaterial(!!sea, pond)); m.receiveShadow = true; m.renderOrder = -10; group.add(m);
   }
  }
  // embankments below ground level, balustrades above it
  const low = new Mesher(20000), up = new Mesher(20000), stone = lin('#9c968a'), marble = lin('#dcd8cf'), edge = (x, z) => x < x0 + 1 || x > x1 - 1 || z < z0 + 1 || z > z1 - 1;
  const core = (x, z) => Math.hypot(x + 700, z) < 4300;
  const rb = net.filter(r => r[0] === 'rbridge').map(r => ({ w: r[1] / 10, major: r[2], one: r[3], P: pairs(r, 4) })), plank = b => Math.hypot(b.P[0][0] + 1810.7, b.P[0][1] - 845.3) < 4;      // the boarded footbridge is drawn in js/spots.js
  const OPEN = [[-1811, 845, 15], [-1736.5, 914, 15], [-1620.2, 764.3, 13], [-1578, 709.8, 5]];      // balustrade left out where the boarded decks meet the bank
  const nearBridge = (x, z) => OPEN.some(o => Math.hypot(x - o[0], z - o[1]) < o[2]) || rb.some(b => b.P.some((p, i) => i && segDist(x, z, b.P[i - 1], p) < b.w / 2 + 1.2));
  // where railway tracks cross water: pieces between two bank lines whose middle lies in the water
  const shores = net.filter(r => r[0] === 'bank').map(r => { const P = pairs(r, 2); return { P, b: P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]) }; }), spans = [];
  const wet = (x, z) => { let o = false; for (const { P, b } of shores) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) o = !o; } return o; };
  for (const r of net) if (r[0] === 'rail') { const P = pairs(r, 3); for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), T = [0, 1]; if (L < .5) continue;
    for (const { P: Q, b } of shores) { if (Math.max(ax, bx) < b[0] || Math.min(ax, bx) > b[2] || Math.max(az, bz) < b[1] || Math.min(az, bz) > b[3]) continue; for (let k = 0; k + 1 < Q.length; k++) { const ex = Q[k + 1][0] - Q[k][0], ez = Q[k + 1][1] - Q[k][1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-6) continue; const t = ((Q[k][0] - ax) * ez - (Q[k][1] - az) * ex) / D, u = ((Q[k][0] - ax) * dz - (Q[k][1] - az) * dx) / D; if (t > 0 && t < 1 && u >= 0 && u <= 1) T.push(t); } }
    T.sort((a, b) => a - b); for (let k = 0; k + 1 < T.length; k++) { const t = (T[k] + T[k + 1]) / 2; if ((T[k + 1] - T[k]) * L > .4 && wet(ax + dx * t, az + dz * t)) spans.push({ a: [ax + dx * T[k], az + dz * T[k]], b: [ax + dx * T[k + 1], az + dz * T[k + 1]], L: (T[k + 1] - T[k]) * L, u: [dx / L, dz / L] }); }
  } }
  const nearRail = (x, z, d) => spans.some(q => segDist(x, z, q.a, q.b) < d);
  const sand = lin('#b9a88e'), lowKerb = (x, z) => x > -1965 && x < -1640 && z > -505 && z < 112;      // photographs show a low kerb here, no balustrade
  // ponds: an earth and stone slope from the lawn into the water; boulders and reeds come with the street detail
  const mud = lin('#7c7259');
  for (const r of net) if (r[0] === 'pond') {
    const P = pairs(r, 1); P.pop(); const n = P.length, N = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, [ax, az] = P[i], [bx, bz] = P[j], k = 1.5, L = Math.hypot(bx - ax, bz - az); if (L < .05) continue; const c = [ax + N[i][0] * k, POND_Y - .35, az + N[i][1] * k], d = [bx + N[j][0] * k, POND_Y - .35, bz + N[j][1] * k], o = [-N[i][0] * .5, -N[i][1] * .5], o2 = [-N[j][0] * .5, -N[j][1] * .5]; low.quad([bx + o2[0], .06, bz + o2[1]], [ax + o[0], .06, az + o[1]], c, d, mud, S.rock, .4, [0, 0, L, 0, L, 2, 0, 2]); }
  }
  // rivers outside the centre lie between sloping banks: scrub above, earth at the waterline
  const scrub = lin('#5f7038');
  const slope = (P, S0) => {
    const n = P.length - 1, N = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
    for (let i = 0; i < n; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], j = i + 1, L = Math.hypot(bx - ax, bz - az); if (L < .05 || core(ax, az) || edge(ax, az) && edge(bx, bz)) continue; const at = (p, m, k, y) => [p[0] + m[0] * k, y, p[1] + m[1] * k]; const rows = [[-.5, .06], [S0 * .42, -1.25], [S0, WATER_Y - .55]]; for (let q = 0; q < 2; q++) { const [k0, y0] = rows[q], [k1, y1] = rows[q + 1], w = Math.hypot(k1 - k0, y1 - y0); low.quad(at(P[j], N[j], k0, y0), at(P[i], N[i], k0, y0), at(P[i], N[i], k1, y1), at(P[j], N[j], k1, y1), q ? mud : scrub, q ? S.rock : S.hedge, .4, [0, 0, L, 0, L, w, 0, w]); } }
  };
  for (const r of net) if (r[0] === 'bank') {
    const P = pairs(r, 2); let u = 0; slope(P, r[1] / 10);
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1]; if (edge(ax, az) && edge(bx, bz)) continue; const L = Math.hypot(bx - ax, bz - az);
      if (core(ax, az)) low.wall(ax, az, bx, bz, WATER_Y - .5, 0, u, S.stone, stone);
      if (core(ax, az) && L > .5) { const n = Math.ceil(L / (spans.some(q => segDist((q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, [ax, az], [bx, bz]) < q.L / 2 + 6) ? 2 : 24)); for (let j = 0; j < n; j++) { const f = j / n, g = (j + 1) / n, X = ax + (bx - ax) * f, Z = az + (bz - az) * f, X2 = ax + (bx - ax) * g, Z2 = az + (bz - az) * g; if (nearBridge((X + X2) / 2, (Z + Z2) / 2) || nearRail((X + X2) / 2, (Z + Z2) / 2, 3.6)) continue; if (lowKerb((X + X2) / 2, (Z + Z2) / 2)) { up.box((X + X2) / 2, 0, (Z + Z2) / 2, Math.hypot(X2 - X, Z2 - Z) + .1, .32, .7, Math.atan2(Z2 - Z, X2 - X), S.stone, sand, { roof: S.stone, roofCol: sand }); continue; } up.wall(X, Z, X2, Z2, 0, 1.05, u + L * f, S.rail, marble); } }
      u += L;
    }
  }
  // flat river bridges: fascia and piers below, railings above
  const conc = lin('#b4b0a7'), dark = lin('#8b877e'), wood = lin('#7d6a58');
  for (const b of rb) {
    if (plank(b) || b.major && Math.hypot((b.P[0][0] + b.P[1][0]) / 2 + 1692, (b.P[0][1] + b.P[1][1]) / 2 - 132) < 14) continue; const P = b.P; let u = 0;      // the arched bridge is drawn in js/rainbow.js
    for (const s of [-1, 1]) for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L * s * b.w / 2, nz = (bx - ax) / L * s * b.w / 2;
      low.wall(ax + nx, az + nz, bx + nx, bz + nz, -1.25, 0, u, S.matte, conc); if (!(b.one & (s < 0 ? 10 : 4))) { const N = !b.major && spans.some(q => segDist((q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, P[i], P[i + 1]) < q.L / 2 + 6) ? Math.ceil(L / 1.6) : 1; for (let j = 0; j < N; j++) { const X = ax + nx + (bx - ax) * j / N, Z = az + nz + (bz - az) * j / N, X2 = ax + nx + (bx - ax) * (j + 1) / N, Z2 = az + nz + (bz - az) * (j + 1) / N; if (N > 1 && nearRail((X + X2) / 2, (Z + Z2) / 2, 3.4)) continue; up.wall(X, Z, X2, Z2, 0, b.major ? 1.15 : 1, u + L * j / N, S.rail, b.major || b.w > 4.6 ? marble : wood); } } u += L;
    }
    const n = P.length - 1, T = P.reduce((s, p, i) => i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0), a = Math.atan2(P[n][1] - P[0][1], P[n][0] - P[0][0]), k = Math.floor(T / 22);
    for (let i = 1; i <= k; i++) { const f = i / (k + 1); low.box(P[0][0] + (P[n][0] - P[0][0]) * f, WATER_Y - .5, P[0][1] + (P[n][1] - P[0][1]) * f, 1.6, 1.9, b.w * .92, a, S.matte, dark); }
    if (T > 6) low.quad([P[0][0], -1.25, P[0][1]], [P[0][0], -1.25, P[0][1]], [P[n][0], -1.25, P[n][1]], [P[n][0], -1.25, P[n][1]], dark);
  }
  // railway bridges: a concrete girder and piers under each track, a plain steel railing outside the outer tracks
  const steel = lin('#8f979b'); for (const q of spans) {
    const [ux, uz] = q.u, a = Math.atan2(uz, ux), x = (q.a[0] + q.b[0]) / 2, z = (q.a[1] + q.b[1]) / 2; low.box(x, -1.5, z, q.L + .1, 1.46, 4.3, a, S.matte, conc, { roof: null });
    const k = Math.floor(q.L / 14); for (let i = 1; i <= k; i++) { const f = i / (k + 1); low.box(q.a[0] + (q.b[0] - q.a[0]) * f, WATER_Y - .5, q.a[1] + (q.b[1] - q.a[1]) * f, 1.5, 1.7, 3.5, a, S.matte, dark); }
    for (const s of [-1, 1]) { const o = s * 2.75; if (nearRail(x - uz * s * 5.2, z + ux * s * 5.2, 2.7)) continue; up.wall(q.a[0] - uz * o, q.a[1] + ux * o, q.b[0] - uz * o, q.b[1] + ux * o, 0, 1.1, 0, S.rail, steel); }
  }
  // white railings along the middle of wide two-way streets in the centre
  for (const r of net) if (r[0] === 'mark' && !(r[3] & 1) && r[1] >= 165) { const P = pairs(r, 4); if (!P.length || !core(...P[0])) continue; let u = 0; for (let i = 0; i + 1 < P.length; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (L > .5) up.quad([P[i][0], .08, P[i][1]], [P[i + 1][0], .08, P[i + 1][1]], [P[i + 1][0], 1.08, P[i + 1][1]], [P[i][0], 1.08, P[i][1]], lin('#eef0ee'), S.rail, .97, [u, 0, u + L, 0, u + L, 1, u, 1]); u += L; } }
  const lm = new THREE.Mesh(low.geometry(), facade); lm.renderOrder = -9; lm.receiveShadow = true; group.add(lm);
  decks(up, net);
  const um = new THREE.Mesh(up.geometry(), facade); um.castShadow = um.receiveShadow = true; group.add(um);

  // markings
  const R = new Ribbons(), mm = markMaterial();
  for (const r of net) {
    if (r[0] === 'mark') {
      const w = r[1] / 10, n = r[2], one = r[3] & 1, P = pairs(r, 4), lw = (w - 1.2) / n, e = w / 2 - .45;      // r[3]: 1 one-way, 2 rail on the left, 4 side road on the right, 8 main road on the left, 16 and 32 no edge line on the right or left
      if (!(r[3] & 34)) R.strip(P, -e, .17, 0); if (!(r[3] & 16)) R.strip(P, e, .17, 0); if (!(r[3] & 10)) R.strip(P, -w / 2 - .06, .2, 6); if (!(r[3] & 4)) R.strip(P, w / 2 + .06, .2, 6);
      for (let i = 1; i < n; i++) { const o = -(w - 1.2) / 2 + i * lw; if (!one && i === n / 2) { R.strip(P, o - .16, .14, 2); R.strip(P, o + .16, .14, 2); } else R.strip(P, o, .15, 1); }
    } else if (r[0] === 'mid') { const P = pairs(r, 1); R.strip(P, -.5, .15, 2); R.strip(P, .5, .15, 2);      // two yellow lines, the rail stands between them
    } else if (r[0] === 'tact') { R.strip(pairs(r, 1), 0, .5, 7);
    } else if (r[0] === 'line') { R.strip(r[3], 0, r[2], r[1]);
    } else if (r[0] === 'stop') {      // stop line and one arrow per lane on the way into a junction
      const x = r[1] / 10, z = r[2] / 10, c = Math.cos(r[3]), s = Math.sin(r[3]), w = r[4] / 10, n = r[5], one = r[6], q = (u, v) => [x + c * u - s * v, z + s * u + c * v], v0 = one ? -w / 2 + .6 : .25, v1 = w / 2 - .6, lw = (v1 - v0) / n; R.strip([q(0, v0), q(0, v1)], 0, .4, 0);
      for (let i = 0; i < n; i++) { const v = v0 + (i + .5) * lw, left = n > 1 ? i === 0 : false, right = i === n - 1; for (const u of [-13, -34]) {
        const L = (a, b, wd) => R.strip([q(u + a[0], v + a[1]), q(u + b[0], v + b[1])], 0, wd, 0), T = (a, b, d) => R.tri(q(u + a[0], v + a[1]), q(u + b[0], v + b[1]), q(u + d[0], v + d[1]), 0);
        if (!left) { L([-3, 0], [.8, 0], .16); T([.8, -.42], [.8, .42], [2.6, 0]); } if (left || right) { const e = left ? -1 : 1; if (left) L([-3, 0], [.4, 0], .16); L([left ? .3 : -1.6, 0], [left ? .3 : -1.6, e * .5], .16); T([left ? 1 : -.9, e * .5], [left ? -.4 : -2.3, e * .5], [left ? .3 : -1.6, e * 1.25]); } } }
    } else if (r[0] === 'zebra') {
      const x = r[1] / 10, z = r[2] / 10, a = r[3], w = r[4] / 10, c = Math.cos(a), s = Math.sin(a), h = w / 2 - .5; R.strip([[x + s * h, z - c * h], [x - s * h, z + c * h]], 0, 4, 3);
    } else if (r[0] === 'rail') { const P = pairs(r, 3); R.strip(P, 0, 2.3, 5); }
    else if (r[0] === 'oval') {      // eight lanes round a running track, the finish line and the staggered starts
      const x = r[1] / 10, z = r[2] / 10, a = r[3], l = r[4] / 10, c = Math.cos(a), s = Math.sin(a), q = (u, v) => [x + u * c - v * s, z + u * s + v * c], n = r[5] > 300 ? 8 : 6;
      for (let i = 0; i <= n; i++) { const R0 = r[5] / 10 + i * 1.22, P = []; for (let k = 0; k <= 32; k++) { const e = k < 16 ? 1 : -1, t = -Math.PI / 2 + (k % 16) / 15 * Math.PI; P.push(q(e * (l + R0 * Math.cos(t)), e * R0 * Math.sin(t))); } P[32] = P[0]; R.strip(P, 0, .13, 0); }
      const L = (u, v0, v1) => R.strip([q(u, v0), q(u, v1)], 0, .16, 0), r0 = r[5] / 10; L(l, r0, r0 + n * 1.22); L(-l, r0, r0 + n * 1.22); for (let i = 1; i < n; i++) L(l - i * 6.6 % (2 * l), -r0 - i * 1.22, -r0 - (i + 1) * 1.22);
    }
    else if (r[0] === 'pitch') {
      const [, X, Z, W, D, a, court] = r, x = X / 10, z = Z / 10, w = W / 10 - 1.5, d = D / 10 - 1.5, c = Math.cos(a), s = Math.sin(a), q = (u, v) => [x + u * c - v * s, z + u * s + v * c], t = court ? .1 : .16;
      R.strip([q(-w / 2, -d / 2), q(w / 2, -d / 2), q(w / 2, d / 2), q(-w / 2, d / 2), q(-w / 2, -d / 2)], 0, t, 0); R.strip(w > d ? [q(0, -d / 2), q(0, d / 2)] : [q(-w / 2, 0), q(w / 2, 0)], 0, t, 0);
      const o = [], rr = Math.min(w, d) * .14; for (let i = 0; i <= 24; i++) o.push(q(Math.cos(i / 12 * Math.PI) * rr, Math.sin(i / 12 * Math.PI) * rr)); R.strip(o, 0, t, 0);
      if (!court) for (const e of [-1, 1]) { const L = Math.max(w, d) / 2, B = Math.min(w, d) * .28, g = L * .3, k = (u, v) => w > d ? q(u, v) : q(v, u); R.strip([k(e * L, -B), k(e * (L - g), -B), k(e * (L - g), B), k(e * L, B)], 0, t, 0); }
    }
  }
  return { marks: R.build(group, mm, -4), ext, land };
}

export function pairs(r, i) { const o = []; for (; i + 1 < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; }
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }

// raised carriageways: deck, parapets and piers, or solid ramp walls near the ground
function decks(m, net) {
  // roads below: a pier never stands on a carriageway
  const RD = new Map(); for (const r of net) if (r[0] === 'path') for (let i = 5; i + 5 < r.length; i += 3) { if (r[i + 2] > 15 || r[i + 5] > 15) continue; const s = [r[i] / 10, r[i + 1] / 10, r[i + 3] / 10, r[i + 4] / 10, r[4] / 20]; for (let x = Math.floor((Math.min(s[0], s[2]) - 14) / 80); x <= Math.floor((Math.max(s[0], s[2]) + 14) / 80); x++) for (let z = Math.floor((Math.min(s[1], s[3]) - 14) / 80); z <= Math.floor((Math.max(s[1], s[3]) + 14) / 80); z++) { const k = x * 8192 + z; (RD.get(k) || RD.set(k, []).get(k)).push(s); } }
  const free = (x, z) => !(RD.get(Math.floor(x / 80) * 8192 + Math.floor(z / 80)) || []).some(s => segDist(x, z, [s[0], s[1]], [s[2], s[3]]) < s[4] + 1.05);
  const asp = lin('#4a4b4d'), con = lin('#b9b6ae'), rail = lin('#c9c7c1'), under = lin('#86837c'), cope = lin('#c8c6bf'), steel = lin('#8f989c'), W = 3.6;
  for (const r of net) if (r[0] === 'deck') {
    const w = r[1] / 10, P = []; for (let i = 3; i + 2 < r.length; i += 3) P.push([r[i] / 10, r[i + 1] / 10, r[i + 2] / 10]); if (P.length < 2) continue;
    const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
    let u = 0, sinceP = 14;
    for (let i = 0; i + 1 < P.length; i++) {
      const p = P[i], q = P[i + 1], n = N[i], k = N[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < .05) continue; const y0 = p[2] + .05, y1 = q[2] + .05, h = w / 2;
      const a = [p[0] - n[0] * h, y0, p[1] - n[1] * h], b = [q[0] - k[0] * h, y1, q[1] - k[1] * h], c = [q[0] + k[0] * h, y1, q[1] + k[1] * h], d = [p[0] + n[0] * h, y0, p[1] + n[1] * h];
      m.quad(a, d, c, b, asp, S.asphalt, .5, [u, 0, u, w, u + L, w, u + L, 0]);
      const solid = Math.max(p[2], q[2]) < W, lo0 = solid ? 0 : y0 - 1.5, lo1 = solid ? 0 : y1 - 1.5;
      // parapet with a coping and a low steel rail; ramps stand on walls of concrete panels
      for (const [e, f, s] of [[a, b, 1], [d, c, -1]]) {
        const e2 = [e[0] + n[0] * .3 * s, e[1], e[2] + n[1] * .3 * s], f2 = [f[0] + k[0] * .3 * s, f[1], f[2] + k[1] * .3 * s], at = (p, y) => [p[0], p[1] + y, p[2]];
        if (solid) m.quad([e[0], 0, e[2]], [f[0], 0, f[2]], at(f, -.1), at(e, -.1), con, S.stone, .3, [u / 1.7, 0, (u + L) / 1.7, 0, (u + L) / 1.7, f[1] / 1.7, u / 1.7, e[1] / 1.7]); else m.quad([e[0], lo0, e[2]], [f[0], lo1, f[2]], at(f, -.1), at(e, -.1), con, S.matte);
        m.quad(at(e, -.1), at(f, -.1), at(f, .95), at(e, .95), cope, S.matte); m.quad(at(e, .95), at(f, .95), at(f2, .95), at(e2, .95), cope, S.matte); m.quad(e2, f2, at(f2, .95), at(e2, .95), cope, S.matte);
        const e3 = [(e[0] + e2[0]) / 2, e[1] + .95, (e[2] + e2[2]) / 2], f3 = [(f[0] + f2[0]) / 2, f[1] + .95, (f[2] + f2[2]) / 2]; m.quad(e3, f3, at(f3, .34), at(e3, .34), steel, S.rail, .5, [u * .62, .5, (u + L) * .62, .5, (u + L) * .62, 1, u * .62, 1]);
      }
      if (!solid) { m.quad([a[0], lo0, a[2]], [b[0], lo1, b[2]], [c[0], lo1, c[2]], [d[0], lo0, d[2]], under); const an = Math.atan2(q[1] - p[1], q[0] - p[0]); for (let e = 0; e < L; e += .5) { sinceP += Math.min(.5, L - e); if (sinceP < 30) continue; const f = e / L, x = p[0] + (q[0] - p[0]) * f, z = p[1] + (q[1] - p[1]) * f, y = y0 + (y1 - y0) * f; if (sinceP < 84 && !free(x, z)) continue; sinceP = 0; m.box(x, 0, z, 1.7, y - 2.6, Math.min(5, w * .4), an, S.matte, con); m.box(x, y - 2.7, z, 2, 1.2, w * .86, an, S.matte, con); } }
      u += L;
    }
  }
}
