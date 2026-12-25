// Weather and evening fireworks. Rain and snow fall in a box that travels with the camera;
// the wet and white ground comes from two shared uniforms read by the surface shaders.
import * as THREE from 'three';
import { U } from './facade.js';

export const WEATHER = {      // cloud cover, sunlight kept, fog multiplier, rain, snow, wetness, lying snow
  clear: { cloud: 0, sun: 1, fog: 1, rain: 0, snow: 0, wet: 0, white: 0 },
  cloudy: { cloud: .42, sun: .3, fog: 1.7, rain: 0, snow: 0, wet: 0, white: 0 },
  haze: { cloud: .1, sun: .55, fog: 5.5, rain: 0, snow: 0, wet: 0, white: 0 },
  rain: { cloud: .55, sun: .1, fog: 3.4, rain: 1, snow: 0, wet: 1, white: 0 },
  snow: { cloud: .5, sun: .2, fog: 4.2, rain: 0, snow: 1, wet: .3, white: 1 }
};

export class Weather {
  constructor(scene) {
    this.now = { ...WEATHER.clear }; this.to = WEATHER.clear; this.busy = false;
    const N = 7000, p = new Float32Array(N * 6), e = new Float32Array(N * 2), B = 90; for (let i = 0; i < N; i++) { const x = Math.random() * B, y = Math.random() * B, z = Math.random() * B; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); this.u = { uTime: U.uTime, uCam: { value: new THREE.Vector3() }, uA: { value: 0 }, uC: { value: new THREE.Color() } };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute float aE; uniform vec3 uCam; uniform float uTime; varying float vA; void main(){ vec3 b=position; b.y-=uTime*34.; b.x+=uTime*5.; vec3 q=mod(b-uCam,vec3(${B}.))-${B / 2}.; vec3 w=uCam+q; w+=aE*vec3(-.16,1.05,0.); vA=(1.-aE*.7)*smoothstep(${B / 2}.,12.,length(q)); if(w.y<0.) vA=0.; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: 'uniform float uA; uniform vec3 uC; varying float vA; void main(){ gl_FragColor=vec4(uC,vA*uA*.5); }' }));
    const M = 9000, s = new Float32Array(M * 3), B2 = 70; for (let i = 0; i < M * 3; i++) s[i] = Math.random() * B2; const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(s, 3)); this.u2 = { ...this.u, uA: { value: 0 }, uPx: { value: 1 } };
    this.snow = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u2, vertexShader: `uniform vec3 uCam; uniform float uTime,uPx; varying float vA; void main(){ vec3 b=position; float r=fract(position.x*7.3); b.y-=uTime*(1.4+r); b.x+=uTime*.9+sin(uTime*.8+position.z)*.9; b.z+=cos(uTime*.6+position.x)*.8; vec3 q=mod(b-uCam,vec3(${B2}.))-${B2 / 2}.; vec3 w=uCam+q; vA=smoothstep(${B2 / 2}.,8.,length(q))*step(0.,w.y); vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*(.05+.05*r)/-v.z,1.2,14.); }`, fragmentShader: 'uniform float uA; uniform vec3 uC; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(uC,smoothstep(.5,.2,d)*vA*uA*.9); }' }));
    for (const o of [this.rain, this.snow]) { o.frustumCulled = false; o.renderOrder = 50; o.visible = false; scene.add(o); }
  }
  set(k, jump) { this.to = WEATHER[k] || WEATHER.clear; this.busy = true; if (jump) Object.assign(this.now, this.to); }
  update(dt, cam, sky, night, h) {         // returns true while the sky still has to be re-lit
    const n = this.now, t = this.to; let far = 0; for (const k in t) { const d = t[k] - n[k]; far = Math.max(far, Math.abs(d)); n[k] = Math.abs(d) < .004 ? t[k] : n[k] + d * Math.min(1, dt * 1.6); } const was = this.busy; this.busy = far > .004;
    U.uWet.value = n.wet; U.uSnow.value = n.white; sky.wx = n; this.u.uCam.value.copy(cam.position); const L = .1 + .75 * (1 - night); this.u.uC.value.setRGB(L * .85, L * .92, L); this.u.uA.value = n.rain; this.u2.uA.value = n.snow; this.u2.uPx.value = h * 1.1; const low = cam.position.y < 1500; this.rain.visible = low && n.rain > .02; this.snow.visible = low && n.snow > .02; return was;
  }
}

// ---------------------------------------------------------------- fireworks between eight and nine
const HUE = [[1, .32, .16], [1, .74, .24], [.35, 1, .5], [.4, .66, 1], [1, .42, .8], [.95, .95, 1]];
export class Fireworks {
  constructor(scene, sites) {
    this.sites = sites; this.S = 9; this.n = 260; const N = this.S * this.n, p = new Float32Array(N * 3), a = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const u = Math.random() * 2 - 1, f = Math.random() * 6.2832, r = Math.sqrt(1 - u * u), k = i % this.n < 190 ? .92 + .08 * Math.random() : .45 + .1 * Math.random(); p.set([r * Math.cos(f) * k, u * k, r * Math.sin(f) * k], i * 3); a.set([Math.floor(i / this.n), Math.random()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 2)); this.shell = Array.from({ length: this.S }, () => ({ b: -1e3, o: new THREE.Vector4(), c: new THREE.Vector3(), d: new THREE.Vector3() }));
    this.u = { uT: { value: 0 }, uPx: { value: 1 }, uO: { value: this.shell.map(s => s.o) }, uC: { value: this.shell.map(s => s.c) }, uD: { value: this.shell.map(s => s.d) } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: `attribute vec2 aS; uniform float uT,uPx; uniform vec4 uO[${this.S}]; uniform vec3 uC[${this.S}],uD[${this.S}]; varying vec3 vC; void main(){ int s=int(aS.x+.5); vec4 o=uO[s]; vec3 d=uD[s]; float t=uT-o.w; vec3 w; float al;
      if(t<1.6){ float q=t/1.6-aS.y*.09; w=vec3(o.x,o.y*(1.-pow(1.-clamp(q,0.,1.),2.)),o.z)+position*.5; al=step(0.,q)*step(aS.y,.25)*.6; vC=vec3(1.,.7,.35)*al; }
      else { float e=t-1.6, k=1.-exp(-e*1.7); vec3 dir=position; if(d.y>.5) dir=normalize(vec3(position.x,position.y*.08,position.z))*length(position); w=o.xyz+dir*d.x*k-vec3(0.,(d.y<-.5?9.:4.5)*e*e*.5,0.); al=smoothstep(d.z,d.z*.35,e)*step(e,d.z); float tw=d.y<-.5?.35+.65*step(.5,fract(e*9.+aS.y*17.)):1.; vC=mix(uC[s],vec3(1.,.9,.7),smoothstep(.45,0.,e)*.8)*al*tw; }
      vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; gl_PointSize=al>.0?clamp(uPx*7./-v.z,2.4,26.):0.; }`, fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,d); gl_FragColor=vec4(vC*(a*a*1.6+pow(a,6.)*2.5),1.); }' })); this.m.frustumCulled = false; this.m.renderOrder = 40; this.m.visible = false; scene.add(this.m); this.next = 0;
  }
  update(T, on, h, cam) {
    const live = this.shell.some(s => T - s.o.w < 6 && T >= s.o.w); this.m.visible = on || live; if (!this.m.visible) return; this.u.uT.value = T; this.u.uPx.value = h;
    if (on && T > this.next) { const s = this.shell.reduce((a, b) => a.o.w < b.o.w ? a : b), R = Math.random, S = this.sites.slice().sort((a, b) => Math.hypot(a[0] - cam.x, a[1] - cam.z) - Math.hypot(b[0] - cam.x, b[1] - cam.z)), q = S[R() < .8 ? 0 : 1] || S[0], c = HUE[Math.floor(R() * 6)]; s.o.set(q[0] + (R() - .5) * q[2], 85 + R() * 95, q[1] + (R() - .5) * q[2], T); s.c.set(...c); const k = R(); s.d.set(42 + R() * 46, k < .22 ? 1 : k > .7 ? -1 : 0, 2.6 + R() * 1.8); this.next = T + (R() < .35 ? .18 : .55 + R() * 1.3); this.hear?.(Math.hypot(s.o.x - cam.x, s.o.y - cam.y, s.o.z - cam.z)); }
  }
}
