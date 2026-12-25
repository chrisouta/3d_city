// Steam and smoke: soft puffs that rise, spread and lean with the wind. One draw call for all sources.
import * as THREE from 'three';

// x, y, z of the mouth, puffs, mouth radius, final radius, rise, drift (metres), life (seconds), strength
export const PLUMES = [
  [12034.8, 146, 4492, 46, 30, 92, 170, 330, 34, .3], [12031.4, 146, 4313, 46, 30, 92, 170, 330, 34, .3], [12316, 240, 4668, 22, 4, 38, 60, 260, 26, .2], [12458, 210, 4662, 20, 4, 34, 55, 230, 26, .18],
  [10398.6, 72, 6973.5, 18, 2.4, 22, 34, 120, 20, .22], [10729, 72, 7053.8, 18, 2.4, 22, 34, 120, 20, .22],
  [-2619.4, 3.4, -774.4, 14, .25, 1.7, 7, 3.4, 9, .2], [-730.7, 4.6, 5281, 16, .35, 2.4, 9, 4.5, 10, .2], [-2324.8, 1.5, -836, 12, .5, 1.6, 5, 2.6, 8, .16],
  [-2495, .95, -738.4, 10, .5, 1.3, 3.2, 1.6, 4, .3], [-2437.3, .95, -740, 10, .5, 1.3, 3.2, 1.6, 4, .3]];

export class Smoke {
  constructor(scene, src) {
    const n = src.reduce((s, r) => s + r[3], 0), p = new Float32Array(n * 3), a = new Float32Array(n * 4), b = new Float32Array(n * 3); let k = 0;
    for (const [x, y, z, c, r0, r1, rise, drift, life, al] of src) for (let i = 0; i < c; i++, k++) { p.set([x, y, z], k * 3); a.set([r0, r1, rise, drift], k * 4); b.set([(i + Math.random() * .6) / c, life, al], k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 4)); g.setAttribute('aB', new THREE.BufferAttribute(b, 3));
    this.u = { uT: { value: 0 }, uPx: { value: 1 }, uN: { value: 0 }, uFog: { value: 1e-4 }, uFc: { value: new THREE.Color() } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute vec4 aA; attribute vec3 aB; uniform float uT,uPx,uFog; varying float vA,vF,vS; varying vec2 vR;
      void main(){ float t=fract(uT/aB.y+aB.x), s=aB.x*61.7, k=1.-pow(1.-t,1.7); vec3 w=position; w.y+=aA.z*k; w.x+=aA.w*pow(t,1.35)*.73+aA.x*.55*sin(s*3.1)*(1.-t*.4)+aA.y*.22*sin(s+uT*.13)*t; w.z-=aA.w*pow(t,1.35)*.68; w.z+=aA.x*.55*cos(s*2.3)*(1.-t*.4)+aA.y*.22*cos(s*1.7+uT*.11)*t;
        vec4 v=viewMatrix*vec4(w,1.); float R=mix(aA.x*1.25,aA.y,pow(t,.75)); gl_Position=projectionMatrix*v; gl_PointSize=min(900.,uPx*projectionMatrix[1][1]*R/max(.1,-v.z)); vA=aB.z*smoothstep(0.,.07,t)*pow(1.-t,1.25)*smoothstep(R*.2,R*1.1,-v.z); vF=1.-exp(-pow(uFog*length(v.xyz),2.)); vS=s; vR=vec2(cos(s+uT*.05),sin(s+uT*.05)); }`,
      fragmentShader: `uniform float uN; uniform vec3 uFc; varying float vA,vF,vS; varying vec2 vR; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; if(d>1.) discard; vec2 r=mat2(vR.x,vR.y,-vR.y,vR.x)*q; float f=ns(r*4.+vS)*.6+ns(r*9.-vS)*.4, a=vA*smoothstep(1.,.15,d+f*.55-.2); vec3 c=mix(mix(vec3(.66,.7,.76),vec3(1.),smoothstep(.35,-.35,q.y+f*.2)),vec3(.1,.105,.13),uN*.93); gl_FragColor=vec4(mix(c,uFc,vF*.85),a);
        #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 30; scene.add(this.m);
  }
  update(T, night, px, fog) { this.u.uT.value = T; this.u.uN.value = night; this.u.uPx.value = px; this.u.uFog.value = fog.density; this.u.uFc.value.copy(fog.color); }
}
