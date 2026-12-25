// Grass blades, crops and shrubs round the camera.
// The painted ground is drawn once more from straight above into a small texture that says what
// colour the ground is and how much grass grows there; the plants read it in their vertex shader.
import * as THREE from 'three';
import { U } from './facade.js';
import { groundMaterial } from './ground.js';
import { skirtMat } from './buildings.js';
import { hash } from './mesher.js';

const SPAN = 256, PX = 1024;

const PLACE = /* glsl */`
  uniform sampler2D uMask; uniform vec2 uC, uE; uniform float uP, uTime, uNight, uSnow, uBrush; attribute vec4 aO; attribute vec4 aL; varying vec3 vC; varying vec3 vL;
  vec2 spot(){ return aO.xy+floor((uE-aO.xy)/uP+.5)*uP; }
  vec4 mask(vec2 w){ vec2 q=(w-uC)/${SPAN}.; return texture2D(uMask,vec2(q.x+.5,.5-q.y)); }
  float edge(vec2 w){ vec2 e=abs(w-uE)/uP; return 1.-smoothstep(.34,.49,max(e.x,e.y)); }`;

function plantMaterial(shared, own, body) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, own, { uTime: U.uTime, uNight: U.uNight, uSnow: U.uSnow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PLACE).replace('#include <beginnormal_vertex>', body + '\nvec3 objectNormal=nn;').replace('#include <begin_vertex>', 'vec3 transformed=pp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC; varying vec3 vL; uniform float uNight, uBrush, uSnow;
      float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.); }
      float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `diffuseColor.rgb=vC; if(uBrush>.5){ float a=ns(vL.xz*9.+vL.y*11.), b=ns(vec2(vL.x+vL.z,vL.y*1.4)*26.); diffuseColor.rgb*=(.35+.8*a*.7+.7*b*.7)*mix(.5,1.15,smoothstep(0.,.8,vL.y)); } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.77,.84),uSnow*(uBrush>.5?smoothstep(.2,.9,vL.y)*.85:.8));`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.46)*uNight*.035;');
  };
  m.customProgramCacheKey = () => 'plant' + own.uBrush.value; return m;
}

const BLADE = /* glsl */`
  vec2 w=spot(); vec4 g=mask(w); float lawn=step(.7,g.a), crop=step(.3,g.a)*(1.-lawn), k=edge(w);
  float r=aO.z, green=step(g.r,g.g*1.12), tall=lawn*(.055+.07*r+.10*step(.965,aO.w))+crop*mix(.10,.30+.16*r,green)*step(mix(.72,.0,green),r); tall*=k;
  float c=cos(aO.w*39.), s=sin(aO.w*39.); vec3 pp=position; pp.xz=mat2(c,s,-s,c)*pp.xz*(tall>.001?mix(1.,1.9,crop):0.); pp.y*=tall;
  float sway=(sin(uTime*1.7+w.x*.35+w.y*.21)+.5*sin(uTime*3.1+w.x*.9))*position.y*position.y; pp.x+=sway*(.012*lawn+.045*crop)+position.y*position.y*.03*(r-.5); pp.z+=sway*(.008*lawn+.03*crop);
  vC=g.rgb*mix(.62,1.75+.5*r,position.y); float fl=lawn*step(.985,aO.w)*step(.55,position.y); vC=mix(vC,r<.6?vec3(.75,.52,.03):vec3(.75,.74,.7),fl); vL=pp; pp.xz+=w; vec3 nn=normalize(vec3(position.x*1.5,1.,position.z*1.5));`;

const BUSH = /* glsl */`
  vec2 w=spot(); float g0=mask(w).a, ok=step(.95,g0)*step(.95,mask(w+vec2(1.1,0.)).a)*step(.95,mask(w-vec2(1.1,0.)).a)*step(.95,mask(w+vec2(0.,1.1)).a)*step(.95,mask(w-vec2(0.,1.1)).a);
  float r=aO.z, t=aO.w, sz=(.55+.55*r)*ok*edge(w); vec3 n0=normalize(position); float bump=sin(n0.x*7.+r*30.)*sin(n0.y*6.+r*11.)*sin(n0.z*7.+r*50.);
  vec3 q=n0*(1.+(t<.35?.05:.13)*bump)+aL.xyz*(t<.35?.6:1.); q.y=max(.02,q.y*.78+.62); vL=q; vec3 pp=q*vec3(sz,sz*(t<.35?.95:.8),sz); pp.xz+=w; vec3 nn=normalize(n0+vec3(0.,.35,0.)+aL.xyz*1.6);
  vC=t<.35?vec3(.055,.125,.045):t<.55?vec3(.115,.15,.05):t<.72?vec3(.092,.050,.036):t<.86?vec3(.065,.13,.05):vec3(.08,.145,.055); vC*=vec3(.86,.70,.66)*(.8+.55*fract(aL.w*7.3+r));
  float fl=step(.72,t)*step(.62,aL.w); vC=mix(vC,(t<.86?vec3(.56,.17,.29):vec3(.60,.47,.10))*(.75+.4*r),fl);`;

function tuft() {      // a few tapered blades leaning outwards
  const p = [], ix = []; for (let i = 0; i < 6; i++) { const a = i * 2.4, r = .05 + .09 * hash(i, 3), x = Math.cos(a) * r, z = Math.sin(a) * r, c = Math.cos(a + 1.3) * .016, s = Math.sin(a + 1.3) * .016, h = .65 + .35 * hash(i, 8), k = p.length / 3; p.push(x - c, 0, z - s, x + c, 0, z + s, x * 1.55, h, z * 1.55); ix.push(k, k + 1, k + 2); }
  return [p, ix];
}

function shrub() {      // a rough ball with sprays of small leaves standing off it; aL holds each leaf's offset and a random number
  const b = new THREE.SphereGeometry(1, 9, 6), p = [...b.attributes.position.array], l = new Array(p.length / 3 * 4).fill(0), ix = [...b.index.array], N = 130;
  for (let i = 0; i < N; i++) {
    const y = 1 - 1.55 * (i + .5) / N, a = i * 2.39996, c = Math.sqrt(1 - y * y), d = [Math.cos(a) * c, y, Math.sin(a) * c], g = hash(i, 2) * 6.28, w = hash(i, 4), k = p.length / 3;
    const u = [-Math.sin(a), 0, Math.cos(a)], v = [-d[1] * u[2], d[0] * u[2] - d[2] * u[0], d[1] * u[0]], A = Math.cos(g), B = Math.sin(g), L = .12 + .08 * hash(i, 6), W = L * .42, up = .05 + .1 * hash(i, 7);
    for (const [f, s, o] of [[-L, 0, .02], [0, W, up * .7], [L, 0, up], [0, -W, up * .7]]) { p.push(...d); l.push(...[0, 1, 2].map(j => u[j] * (A * f - B * s) + v[j] * (B * f + A * s) + d[j] * o), w); }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return [p, ix, l];
}

function field(geo, n, span, cluster) {
  const g = new THREE.InstancedBufferGeometry(), o = new Float32Array(n * 4); g.setAttribute('position', geo[0].isBufferAttribute ? geo[0] : new THREE.Float32BufferAttribute(geo[0], 3)); g.setIndex(geo[1]); if (geo[2]) g.setAttribute('aL', new THREE.Float32BufferAttribute(geo[2], 4));
  for (let i = 0; i < n; i++) {
    let x = hash(i, 1) * span, z = hash(i, 2) * span, t = hash(i, 5);
    if (cluster) { const c = Math.floor(i / cluster), a = hash(c, 9) * 6.28, j = i % cluster, row = hash(c, 4) < .5; t = hash(c, 5); x = hash(c, 1) * span + (row ? Math.cos(a) * j * .95 : (hash(i, 6) - .5) * 4); z = hash(c, 2) * span + (row ? Math.sin(a) * j * .95 : (hash(i, 7) - .5) * 4); }
    o.set([(x + span) % span, (z + span) % span, hash(i, 3), t], i * 4);
  }
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g;
}

export class Meadow {
  constructor(renderer, scene) {
    this.R = renderer; this.rt = new THREE.WebGLRenderTarget(PX, PX, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false });
    this.shared = { uMask: { value: this.rt.texture }, uC: { value: new THREE.Vector2(1e9, 0) }, uE: { value: new THREE.Vector2() } };
    this.cam = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 1, 200); this.cam.up.set(0, 0, -1); this.worlds = new Map(); this.w = null; this.dir = new THREE.Vector3();
    const P1 = 58, P2 = 230;
    this.grass = new THREE.Mesh(field(tuft(), 30000, P1), plantMaterial(this.shared, { uP: { value: P1 }, uBrush: { value: 0 } }, BLADE));
    this.bush = new THREE.Mesh(field(shrub(), 2100, P2, 7), plantMaterial(this.shared, { uP: { value: P2 }, uBrush: { value: 1 } }, BUSH));
    for (const m of [this.grass, this.bush]) { m.frustumCulled = false; m.receiveShadow = true; m.visible = false; scene.add(m); }
  }
  setWorld(name, tiles, skirts, coast, solid) {
    if (!this.worlds.has(name)) {
      const s = new THREE.Scene(), gm = groundMaterial(coast, true), sm = skirtMat(true), copy = (o, m, r) => { const c = new THREE.Mesh(o.geometry, m); c.position.copy(o.position); c.renderOrder = r; s.add(c); };
      for (const t of tiles) copy(t, gm, t.renderOrder); for (const k of skirts) copy(k, sm, 9);
      const bare = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }' });       // nothing grows under or inside the hand-built places
      solid.updateMatrixWorld(true); solid.traverse(o => { if (!o.isMesh || o.userData.sign || o.isInstancedMesh) return; const c = new THREE.Mesh(o.geometry, bare); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.renderOrder = 20; s.add(c); });
      this.worlds.set(name, s);
    }
    this.w = this.worlds.get(name); this.shared.uC.value.set(1e9, 0);
  }
  update(cam, amount) {      // amount 0 off, .4 medium, 1 high
    const y = cam.position.y; this.grass.visible = !!this.w && amount > 0 && y < 24; this.bush.visible = !!this.w && amount > 0 && y < 130; if (!this.bush.visible) return;
    this.grass.geometry.instanceCount = Math.round(30000 * amount); const d = cam.getWorldDirection(this.dir), l = Math.hypot(d.x, d.z) || 1, { uC, uE } = this.shared;
    uE.value.set(cam.position.x + d.x / l * 19, cam.position.z + d.z / l * 19); const X = Math.round(uE.value.x / 8) * 8, Z = Math.round(uE.value.y / 8) * 8; if (X === uC.value.x && Z === uC.value.y) return;
    uC.value.set(X, Z); this.cam.position.set(X, 100, Z); this.cam.lookAt(X, 0, Z); this.cam.updateMatrixWorld();
    const R = this.R, a = R.shadowMap.autoUpdate, n = R.shadowMap.needsUpdate, old = R.getRenderTarget(), cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(); R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
    R.setRenderTarget(this.rt); R.setClearColor(0, 0); R.clear(); R.render(this.w, this.cam); R.setRenderTarget(old); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = a; R.shadowMap.needsUpdate = n;
  }
}
