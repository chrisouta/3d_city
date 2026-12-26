// Sun path, sky dome, fog colour and light rig for Weifang on a day in the kite season (20 April).
import * as THREE from 'three';

const LAT = 36.7 * Math.PI / 180, DEC = 11.4 * Math.PI / 180, NOON = 12.05;   // Beijing time at 119.1 E
export function sunAt(t) {          // t in hours -> unit vector (x east, y up, z south) and elevation in degrees
  const h = (t - NOON) * 15 * Math.PI / 180, se = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(h), el = Math.asin(se), ce = Math.cos(el);
  const n = (Math.sin(DEC) - se * Math.sin(LAT)) / (ce * Math.cos(LAT)), az = Math.acos(Math.max(-1, Math.min(1, n))) * (h > 0 ? -1 : 1);
  return { v: new THREE.Vector3(Math.sin(az) * ce, se, -Math.cos(az) * ce), el: el * 180 / Math.PI };
}

const K = [   // elevation, zenith, horizon, sun colour, sun power, ambient power, exposure; day colours fitted to the sky in 154 photographs of Weifang (median 188 204 223 at the top of the picture)
  [-18, '#0a0e18', '#393334', '#ff9a5a', 0, .30, 1.18], [-9, '#101a30', '#413d44', '#ff9a5a', 0, .36, 1.12], [-4, '#23385a', '#80727a', '#ff8a4a', 0, .5, 1.02], [0, '#2f5590', '#d59a78', '#ff8a4a', .35, .62, .95],
  [5, '#5b82a8', '#e0bd9a', '#ffb070', 1.7, .74, .86], [14, '#6b90ba', '#c2c7c6', '#ffd9ae', 3.2, .78, .78], [35, '#6690bd', '#bcc6cd', '#fff0da', 3.9, .84, .72], [70, '#628cba', '#b9c5ce', '#fff6e8', 4.1, .86, .7]
].map(r => [r[0], new THREE.Color(r[1]), new THREE.Color(r[2]), new THREE.Color(r[3]), r[4], r[5], r[6]]);

export function palette(el) {
  let i = 0; while (i < K.length - 2 && el > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], f = Math.min(1, Math.max(0, (el - a[0]) / (b[0] - a[0]))), m = (p, q) => p + (q - p) * f;
  const g = 1 + .62 * Math.min(1, Math.max(0, (el + 5) / 16)); return { zen: a[1].clone().lerp(b[1], f).multiplyScalar(g), hor: a[2].clone().lerp(b[2], f).multiplyScalar(g * .82), sun: a[3].clone().lerp(b[3], f), pow: m(a[4], b[4]), amb: m(a[5], b[5]), exp: m(a[6], b[6]) };
}

const VS = 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';
const FS = /* glsl */`
varying vec3 vD; uniform vec3 uZen,uHor,uSunC,uSun,uMoon; uniform float uTime,uNight,uEnv,uCloud;
float h1(vec2 p){ uvec2 q=uvec2(ivec2(floor(p)))*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return float((n^(n>>15))>>8)/16777216.; }      // whole numbers: no rounding seams in the clouds
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*ns(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
void main(){
  vec3 d=normalize(vD); float y=d.y, h=max(y,0.);
  vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.62,h),.6));
  float sd=max(dot(d,uSun),0.); float low=1.-smoothstep(.0,.35,abs(uSun.y));
  c+=uSunC*(pow(sd,7.)*.16*low*(1.-h)+pow(sd,64.)*.18+pow(sd,900.)*.55)*(1.-uNight);
  if(uEnv<.5){
    c+=uSunC*smoothstep(.99990,.99996,sd)*14.*smoothstep(-.02,.01,uSun.y);
    if(uNight>.02&&y>.0){ vec2 q=vec2(atan(d.z,d.x)*60.,asin(y)*70.); vec2 i=floor(q); float r=h1(i); vec2 o=fract(q)-.5-(vec2(h1(i+3.),h1(i+7.))-.5)*.7; float s=step(.982,r)*smoothstep(.06,.0,length(o*vec2(cos(asin(y)),1.))); c+=vec3(.85,.9,1.)*s*uNight*(.15+.6*fract(r*91.))*smoothstep(.12,.6,y);
      float m=dot(d,uMoon); vec3 mc=vec3(.95,.93,.86); c+=mc*uNight*(smoothstep(.99985,.99990,m)*1.2+pow(max(m,0.),420.)*.10); }
  }
  if(y>.0){ vec2 p=d.xz/(y+.11)*1.15+uTime*vec2(.0022,.0008); float n=fb(p); float cov=smoothstep(.50,.80,n+uCloud); float lit=clamp(fb(p+uSun.xz*.16)-n+.55,0.,1.); vec3 cc=mix(uHor*1.02+uSunC*.06,mix(uHor,vec3(1.45),.45)+uSunC*.25,1.-lit); cc=mix(cc,uHor*.55+uZen*.5,uNight); c=mix(c,cc,cov*smoothstep(.0,.3,y)*.8); }
  c=mix(uHor,c,smoothstep(-.005,.11,y));
  if(uEnv>.5){ if(y<0.) c=mix(uHor,uHor*vec3(.36,.33,.28),smoothstep(0.,.18,-y)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,mix(.5,1.,uNight)); }      // city haze: light in the shade is nearly grey
  gl_FragColor=vec4(c,1.);
  if(uEnv<.5){
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }
}`;

// three.js blends fog after tone mapping, so the fog colour needs the same ACES curve the sky gets
const C1 = new THREE.Color();
function aces(c, exposure, out) {
  const k = exposure / .6, r = c.r * k, g = c.g * k, b = c.b * k, f = v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081), s = v => Math.min(1, Math.max(0, v));
  const x = f(.59719 * r + .35458 * g + .04823 * b), y = f(.076 * r + .90834 * g + .01566 * b), z = f(.0284 * r + .13383 * g + .83777 * b);
  return out.setRGB(s(1.60475 * x - .53108 * y - .07367 * z), s(-.10208 * x + 1.10813 * y - .00605 * z), s(-.00327 * x - .07276 * y + 1.07602 * z));
}

export class Sky {
  constructor(renderer, scene, mapSize) {
    this.r = renderer; this.scene = scene; const u = () => ({ uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(.45, .62, .64).normalize() }, uTime: { value: 0 }, uNight: { value: 0 }, uEnv: { value: 0 }, uCloud: { value: 0 } });
    this.u = u(); const g = new THREE.SphereGeometry(1, 48, 32), mk = un => new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    this.dome = new THREE.Mesh(g, mk(this.u)); this.dome.frustumCulled = false; this.dome.renderOrder = -100; scene.add(this.dome);
    this.ue = { ...this.u, uEnv: { value: 1 } }; this.es = new THREE.Scene(); const e = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.ue, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position*10.,1.); }', fragmentShader: FS, side: THREE.BackSide })); e.frustumCulled = false; this.es.add(e);
    this.pm = new THREE.PMREMGenerator(renderer); this.last = 99; this.lastT = 0; this.rt = null;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#777777', 1); this.sun = new THREE.DirectionalLight('#ffffff', 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(mapSize, mapSize); s.camera.near = 50; s.camera.far = 9000; s.bias = -.0002; scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.FogExp2('#ffffff', 1e-4);
    this.half = 0; this._r = new THREE.Vector3(); this._q = new THREE.Vector3(); this._f = new THREE.Vector3();
  }
  setTime(t, force) {
    const s = sunAt(t), p = palette(s.el), wx = this.wx, n = 1 - THREE.MathUtils.smoothstep(s.el, -7, 3.5); this.el = s.el; this.night = n; this.p = p;
    if (wx) { const c = Math.min(1, wx.cloud * 1.7), h = Math.min(1, (wx.fog - 1) / 5), q = (k, a) => { const l = k.r * .3 + k.g * .59 + k.b * .11; k.lerp(new THREE.Color(l * 1.0, l * (1.02 - h * .02), l * (1.05 - h * .12)), a); }; q(p.zen, c * .9); q(p.hor, Math.max(c, h) * .85); p.zen.lerp(p.hor, Math.max(c * .6, h * .5)); p.sun.multiplyScalar(.25 + .75 * wx.sun); this.u.uCloud.value = wx.cloud; }
    this.u.uSun.value.copy(s.v); this.u.uZen.value.copy(p.zen); this.u.uHor.value.copy(p.hor); this.u.uSunC.value.copy(p.sun); this.u.uNight.value = n;
    this.dir = s.el > -1.5 ? s.v.clone() : this.u.uMoon.value.clone(); if (s.el > -1.5 && this.dir.y < .035) this.dir.y = .035; this.dir.normalize(); this.sun.color.copy(s.el > -1.5 ? p.sun : new THREE.Color('#9db8e8')); this.sun.intensity = s.el > -1.5 ? p.pow : .55 * THREE.MathUtils.smoothstep(-s.el, 1.5, 9);
    this.hemi.color.copy(p.hor).lerp(p.zen, .1 + .25 * n); this.hemi.groundColor.copy(p.hor).multiplyScalar(.52); const low = 1 - THREE.MathUtils.smoothstep(Math.abs(s.el - 1), 4, 13); if (wx) this.sun.intensity *= wx.sun; this.hemi.intensity = p.amb * (.94 + n * .86 + low * .5) * (1 + (wx ? (1 - wx.sun) * .9 : 0)); this.scene.environmentIntensity = .70 + Math.max(n * .30, low * .30); aces(p.hor, p.exp, this.scene.fog.color); this.r.toneMappingExposure = p.exp;
    const now = performance.now(); if (force || (Math.abs(s.el - this.last) > (n > 0 && n < 1 ? .5 : 1.6) && now - this.lastT > 160)) { this.last = s.el; this.lastT = now; const o = this.rt; this.rt = this.pm.fromScene(this.es, 0, .1, 100); this.scene.environment = this.rt.texture; o?.dispose(); }
  }
  // keep the shadow box centred on what the viewer is looking at, snapped to whole texels
  follow(focus, half) {
    half = Math.pow(1.25, Math.round(Math.log(half) / Math.log(1.25))); const c = this.sun.shadow.camera, d = this.dir; if (half !== this.half) { this.half = half; c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); }
    const tx = half * 2 / this.sun.shadow.mapSize.x; this.sun.shadow.normalBias = tx * 1.4; const f = this._f.copy(d).negate(), r = this._r.set(0, 1, 0).cross(f).normalize(), u = this._q.copy(f).cross(r); const a = Math.round(focus.dot(r) / tx) * tx, b = Math.round(focus.dot(u) / tx) * tx, k = focus.dot(f);
    this.sun.target.position.set(0, 0, 0).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(f, k); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 4000);
  }
}
