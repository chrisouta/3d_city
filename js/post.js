// After the scene is drawn: contact shading in corners, under eaves and at the foot of walls (from the depth buffer),
// and a soft glow round lamps and signs after dark. The picture itself is already tone-mapped when it gets here.
import * as THREE from 'three';

const VS = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const AO = /* glsl */`
varying vec2 vU; uniform sampler2D tD; uniform mat4 uI; uniform vec2 uPx; uniform vec2 uF; uniform float uR;
vec3 pos(vec2 u){ vec4 p=uI*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  float d=texture2D(tD,vU).r; if(d>=.9999999){ gl_FragColor=vec4(1.,6e4,0.,1.); return; }
  vec3 P=pos(vU), a=pos(vU+vec2(uPx.x,0.))-P, b=P-pos(vU-vec2(uPx.x,0.)), c=pos(vU+vec2(0.,uPx.y))-P, e=P-pos(vU-vec2(0.,uPx.y));
  vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); float z=-P.z, R=clamp(z*.05,.7,uR); vec2 rad=min(R*uF/z,vec2(.09)); float s=0.;
  float an=6.2832*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(rad.y>uPx.y*1.5) for(int i=0;i<14;i++){ float r=(float(i)+.6)/14.; float t=an+float(i)*2.39996; vec3 v=pos(vU+rad*r*vec2(cos(t),sin(t)))-P; float q=dot(v,v); s+=max(0.,dot(v,N)/sqrt(q+1e-4)-.10-z*.00006)*max(0.,1.-q/(R*R)); }
  gl_FragColor=vec4(clamp(1.-s*2.35/14.,0.,1.),z,0.,1.);
}`;
const DOWN = 'varying vec2 vU; uniform sampler2D tC; uniform vec2 uPx; uniform float uB; vec3 g(vec2 o){ vec3 c=texture2D(tC,vU+o*uPx).rgb; if(uB>0.){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(uB,1.,m); } return c; } void main(){ gl_FragColor=vec4((g(vec2(-.5,-.5))+g(vec2(.5,-.5))+g(vec2(-.5,.5))+g(vec2(.5,.5)))*.25,1.); }';
const UP = 'varying vec2 vU; uniform sampler2D tC; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture2D(tC,vU+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(c/16.,1.); }';
const OUT = /* glsl */`
varying vec2 vU; uniform sampler2D tC,tA,tB,tD; uniform vec2 uPx; uniform mat4 uI; uniform float uK,uG,uFog;
void main(){
  vec3 c=texture2D(tC,vU).rgb; float d=texture2D(tD,vU).r;
  if(d<.9999999){ vec4 p=uI*vec4(vU*2.-1.,d*2.-1.,1.); float z=-p.z/p.w, s=0., w=1e-5; vec2 g=vU/uPx-.5, f=floor(g);
    for(int x=-1;x<=2;x++) for(int y=-1;y<=2;y++){ vec2 q=texture2D(tA,(f+vec2(x,y)+.5)*uPx).rg; float k=exp(-abs(q.y-z)/(z*.012+.08))+1e-4; s+=q.x*k; w+=k; }
    float ao=s/w, l=dot(c,vec3(.3,.59,.11)); c*=mix(1.,ao,uK*exp(-z*uFog)*(1.-.55*smoothstep(.72,1.,l))); }
  c+=(1.-c)*texture2D(tB,vU).rgb*uG;
  c+=(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

export class Post {
  constructor(R) {
    this.R = R; this.ok = R.capabilities.isWebGL2 !== false && !!R.extensions.get('EXT_color_buffer_float') || !!R.extensions.get('EXT_color_buffer_half_float'); if (!this.ok) return;
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.cam = new THREE.Camera();
    const mk = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, ...o }), v2 = () => new THREE.Vector2();
    this.ao = mk(AO, { tD: null, uI: new THREE.Matrix4(), uPx: v2(), uF: v2(), uR: 12 }); this.down = mk(DOWN, { tC: null, uPx: v2(), uB: 0 }); this.up = mk(UP, { tC: null, uPx: v2() }, { blending: THREE.AdditiveBlending, transparent: true }); this.out = mk(OUT, { tC: null, tA: null, tB: null, tD: null, uPx: v2(), uI: new THREE.Matrix4(), uK: .8, uG: 0, uFog: 3e-4 });
    this.w = this.h = 0;
  }
  size(w, h) {
    if (w === this.w && h === this.h) return; this.dispose(); this.w = w; this.h = h; const H = THREE.HalfFloatType, o = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace }); this.rt.isXRRenderTarget = true; this.rt.texture.internalFormat = 'RGBA8';      // drawn exactly like the screen: tone mapping and colour space included
    this.half = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { ...o, type: H, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.mips = []; for (let i = 1; i <= 5; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1), { ...o, type: H }));
  }
  dispose() { this.rt?.depthTexture.dispose(); for (const t of [this.rt, this.half, ...(this.mips || [])]) t?.dispose(); this.rt = this.half = null; this.mips = []; this.w = this.h = 0; }
  pass(m, to, clear = false) { this.tri.material = m; this.R.setRenderTarget(to); this.R.render(this.sc, this.cam); }
  render(scene, cam, night, on) {
    const R = this.R; if (!on || !this.ok) { R.render(scene, cam); return; } const s = R.getDrawingBufferSize(this._s ||= new THREE.Vector2()); this.size(s.x, s.y);
    R.setRenderTarget(this.rt); R.render(scene, cam); const auto = R.autoClear, sh = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; R.autoClear = false; const a = this.ao.uniforms, o = this.out.uniforms, e = cam.projectionMatrix.elements;
    a.tD.value = this.rt.depthTexture; a.uI.value.copy(cam.projectionMatrixInverse); a.uPx.value.set(1 / this.half.width, 1 / this.half.height); a.uF.value.set(e[0] * .5, e[5] * .5); this.pass(this.ao, this.half);
    const glow = .10 + .55 * night; if (glow > .01) { let src = this.rt; const d = this.down.uniforms, u = this.up.uniforms; for (const [i, m] of this.mips.entries()) { d.tC.value = src.texture; d.uB.value = i ? 0 : .80 - .22 * night; d.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.down, m); src = m; } for (let i = this.mips.length - 1; i > 0; i--) { u.tC.value = this.mips[i].texture; u.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.up, this.mips[i - 1]); } }
    o.tC.value = this.rt.texture; o.tD.value = this.rt.depthTexture; o.tA.value = this.half.texture; o.tB.value = this.mips[0].texture; o.uPx.value.set(1 / this.half.width, 1 / this.half.height); o.uI.value.copy(cam.projectionMatrixInverse); o.uG.value = glow * .3; o.uK.value = .85 - .35 * night; o.uFog.value = 2.4e-4 + scene.fog.density; this.pass(this.out, null);
    R.autoClear = auto; R.shadowMap.needsUpdate = sh;
  }
}
