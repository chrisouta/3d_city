// Flocks wheeling over the squares, lakes and shore. One draw call; the flight is worked out on the graphics card.
import * as THREE from 'three';
import { hash } from './mesher.js';

// x, z, height, circle radius, birds, wingspan, colour
export const FLOCKS = {
  city: [[-1790, 150, 44, 60, 26, .62, '#8f959c'], [2762, 330, 52, 75, 30, .62, '#8f959c'], [-2290, -770, 34, 45, 18, .6, '#7d8389'], [-2150, 3340, 26, 110, 16, 1.5, '#f0f1ee'], [-1720, 3700, 18, 80, 9, 1.5, '#f0f1ee'], [-740, 5240, 40, 50, 14, .62, '#8f959c']],
  binhai: [[40, -30, 34, 80, 26, 1.2, '#e9ecec'], [-260, -420, 22, 130, 24, 1.2, '#e9ecec'], [520, 120, 48, 110, 18, 1.2, '#dfe3e4']]
};

export class Birds {
  constructor(scene, flocks) {
    const n = flocks.reduce((s, f) => s + f[4], 0), g = new THREE.InstancedBufferGeometry();
    // body, tail, and two wings of two panels each: x across, y up, z ahead; w bends the wing
    const P = [], W = [], quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) { P.push(p[0], p[1], p[2]); W.push(p[3] || 0); } };
    for (const e of [-1, 1]) { quad([0, 0, .16], [e * .24, .02, .13, .45], [e * .24, .02, -.03, .45], [0, 0, -.07]); quad([e * .24, .02, .13, .45], [e * .5, .02, -.02, 1], [e * .46, .02, -.08, .95], [e * .24, .02, -.03, .45]); quad([0, .03, .3], [e * .045, 0, .12], [e * .03, 0, -.14], [0, .03, -.16]); } quad([0, .01, -.12], [.07, .01, -.32], [0, .01, -.28], [-.07, .01, -.32]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 3); let i = 0; const col = new THREE.Color();
    for (const [x, z, y, r, k, s, h] of flocks) for (let j = 0; j < k; j++, i++) { a.set([x, y + (hash(i, 1) - .5) * 14, z, r * (.8 + .4 * hash(i, 2))], i * 4); b.set([hash(i, 3) * 1.5 + Math.floor(j / 9) * 2.1, s * (.85 + .3 * hash(i, 4)), hash(i, 5) * 6.28, j % 2 ? 1 : .96], i * 4); col.set(h).multiplyScalar(.75 + .35 * hash(i, 6)); c.set([col.r, col.g, col.b], i * 3); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n;
    this.u = { uT: { value: 0 }, uL: { value: 1 }, uFog: { value: 1e-4 }, uFc: { value: new THREE.Color() } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute float aW; attribute vec4 aA,aB; attribute vec3 aC; uniform float uT,uFog; varying vec3 vC; varying float vF;
      vec3 way(float t){ float s=aB.z; return vec3(aA.x+cos(t)*aA.w+sin(t*.37+s)*aA.w*.35, aA.y+sin(t*1.3+s)*4.+sin(t*.5)*3., aA.z+sin(t)*aA.w*.8+cos(t*.29+s)*aA.w*.3); }
      void main(){ float t=uT*(8.5/aA.w)*aB.w+aB.x; vec3 p=way(t), f=normalize(way(t+.03)-p), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); float glide=smoothstep(-.2,.5,sin(uT*.7+aB.z*3.)), fl=sin(uT*mix(15.,9.,step(1.,aB.y))+aB.z*7.)*mix(.25,1.,glide); u=normalize(u-r*.35); r=normalize(cross(u,f));
        vec3 q=position*aB.y; q.y+=aW*aB.y*(fl*.34+.06); q.x*=1.-.18*aW*abs(fl); vec4 v=viewMatrix*vec4(p+r*q.x+u*q.y+f*q.z,1.); gl_Position=projectionMatrix*v; vC=aC*(.62+.38*smoothstep(-.4,.6,u.y+fl*aW*.3)); vF=1.-exp(-pow(uFog*length(v.xyz),2.)); }`,
      fragmentShader: `uniform float uL; uniform vec3 uFc; varying vec3 vC; varying float vF; void main(){ gl_FragColor=vec4(mix(vC*uL,uFc,vF),1.);
        #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; scene.add(this.m);
  }
  update(T, night, on, y, fog) { this.m.visible = on && night < .6 && y < 700; this.u.uT.value = T; this.u.uL.value = 1 - night * .9; this.u.uFog.value = fog.density; this.u.uFc.value.copy(fog.color); }
}
