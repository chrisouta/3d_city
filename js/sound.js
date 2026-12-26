// Optional sound, made in the browser: no recordings. Wind rises with height, traffic with nearby streets,
// birds by day and crickets by night near trees, water near the rivers, waves on the coast.
const G = 120, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Near {                    // how many points of a set lie around a place, on a coarse grid
  constructor(pts) { this.m = new Map(); for (const p of pts) this.add(p[0],p[1]); }
  add(x,z) { const k = this.key(x,z); this.m.set(k,(this.m.get(k)||0)+1); }
  key(x, z) { return Math.floor(x / G) * 8192 + Math.floor(z / G); }
  at(x, z) { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += (this.m.get(this.key(x + i * G, z + j * G)) || 0) * (i || j ? .5 : 1); return n; }
}

export class Sound {
  constructor() { this.on = false; this.at = 0; this.bird = 0; this.bell = 0; this.horn = 6; }
  async set(on) {
    this.on = on; if (!on) { this.c?.suspend(); return true; }
    try { if (!this.c) this.build(); await this.c.resume(); return this.c.state === 'running'; } catch { this.on = false; return false; }
  }
  build() {
    const A = self.AudioContext || self.webkitAudioContext, c = this.c = new A(), N = c.sampleRate * 5, white = c.createBuffer(1, N, c.sampleRate), brown = c.createBuffer(1, N, c.sampleRate), w = white.getChannelData(0), b = brown.getChannelData(0); let s = 0;
    for (let i = 0; i < N; i++) { w[i] = Math.random() * 2 - 1; s = (s + .02 * w[i]) / 1.02; b[i] = s * 3.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; b[i] = b[i] * k + b[N - 4000 + i] * (1 - k); }   // no click where the loop joins
    this.out = c.createGain(); this.out.gain.value = .55; const lim = c.createDynamicsCompressor(); this.out.connect(lim); lim.connect(c.destination); this.g = {};
    const bed = (name, buf, type, freq, q, sway = 0, rate = .1) => { const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; src.connect(f); f.connect(g); if (sway) { const o = c.createOscillator(), d = c.createGain(), v = c.createGain(); o.frequency.value = rate; d.gain.value = sway; v.gain.value = 1 - sway; o.connect(d); d.connect(v.gain); g.connect(v); v.connect(this.out); o.start(); } else g.connect(this.out); src.start(0, Math.random() * 4); this.g[name] = g; };
    bed('wind', brown, 'bandpass', 420, .5, .35, .13); bed('road', brown, 'lowpass', 210, .4, .12, .21); bed('hiss', white, 'bandpass', 1500, .4, .2, .17); bed('water', white, 'bandpass', 760, .7, .3, .33); bed('sea', white, 'lowpass', 620, .3, .48, .105); bed('rain', white, 'highpass', 1700, .3); bed('crowd', brown, 'bandpass', 640, 1.4, .25, .4);
    const cr = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), cg = c.createGain(), sl = c.createOscillator(), sg = c.createGain(), mg = c.createGain(); cr.frequency.value = 4350; am.type = 'square'; am.frequency.value = 27; ag.gain.value = .5; cg.gain.value = .5; am.connect(ag); ag.connect(cg.gain); cr.connect(cg); sl.type = 'square'; sl.frequency.value = 1.3; sg.gain.value = .5; mg.gain.value = .5; sl.connect(sg); sg.connect(mg.gain); cg.connect(mg); const g = c.createGain(); g.gain.value = 0; mg.connect(g); g.connect(this.out); cr.start(); am.start(); sl.start(); this.g.cricket = g; this.white = white;
  }
  tone(t, f0, f1, len, vol, pan = 0, type = 'sine') { const c = this.c, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.02, len * .3)); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(this.out); } else g.connect(this.out); o.start(t); o.stop(t + len + .02); }
  song(vol) { const t0 = this.c.currentTime + .05, R = Math.random, f = 2300 + R() * 2600, n = 2 + Math.floor(R() * 6), gap = .07 + R() * .12, k = R() < .5 ? 1.25 : .78, pan = R() * 1.6 - .8; for (let i = 0; i < n; i++) this.tone(t0 + i * gap, f * (1 + i * .02), f * k, gap * .8, vol * (.6 + R() * .4), pan); }
  strike(vol) { const t = this.c.currentTime + .05; for (const [m, a, l] of [[1, 1, 7], [2.01, .5, 5], [2.74, .4, 3.4], [4.1, .18, 2], [5.4, .1, 1.2]]) this.tone(t, 118 * m, 117.6 * m, l, vol * a); }
  boom(dist) { if (!this.live()) return; const c = this.c, t = c.currentTime + 1.6 + Math.min(12, dist / 340), v = clamp(620 / (dist + 260), 0, 1.4), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.white; f.type = 'lowpass'; f.frequency.setValueAtTime(clamp(420000 / (dist + 120), 180, 2600), t); f.frequency.exponentialRampToValueAtTime(70, t + .9); g.gain.setValueAtTime(0, c.currentTime); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(1e-4, t + 1.3); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 3); s.stop(t + 1.4); }
  live() { return this.on && this.c?.state === 'running'; }
  // o: x, y, z of the ear; night 0-1, hour, rain 0-1, coast, water(x, z), roads, trees, temples
  update(now, o) {
    if (!this.live() || now < this.at) return; this.at = now + 250; const { x, y, z } = o, c = this.c, set = (k, v) => this.g[k].gain.setTargetAtTime(v, c.currentTime, .5), low = Math.exp(-y / 130), mid = Math.exp(-y / 420), R = Math.random;
    const road = clamp(o.roads.at(x, z) / 14, 0, 1), tree = clamp(o.trees.at(x, z) / 26, 0, 1), busy = o.h > 6.5 && o.h < 21 ? 1 : o.h < 5 ? .25 : .55; let wet = 0; for (const [r, k] of [[0, 1], [35, .8], [90, .4]]) for (let i = 0; i < (r ? 6 : 1); i++) if (wet < k && o.water(x + Math.cos(i * 1.047) * r, z + Math.sin(i * 1.047) * r)) wet = k;
    set('wind', .1 + .55 * clamp(y / 900, 0, 1) + (o.coast ? .12 : 0)); set('road', o.coast ? .1 * road * low : (.12 * mid + .75 * road * low) * busy); set('hiss', .05 * road * low * busy); set('water', .09 * wet * low * (o.coast ? .3 : 1)); set('sea', o.coast ? .34 * Math.exp(-y / 220) * (.25 + .75 * wet) : 0); set('rain', .16 * o.rain * (.5 + .5 * mid)); set('cricket', .012 * o.night * (.2 + tree) * low * (o.rain > .2 ? 0 : 1)); set('crowd', .13 * clamp(o.crowd, 0, 1) * low * (1 - o.night * .6));
    const day = 1 - o.night, dawn = o.h > 4.6 && o.h < 7.5 ? 2 : 1; if (now > this.bird) { this.bird = now + (700 + R() * 3600) / dawn; if (day > .5 && o.rain < .3 && R() < .25 + tree) this.song(.05 * low * (.35 + tree)); }
    if (now > this.horn) { this.horn = now + 7000 + R() * 16000; if (road > .35 && low > .5 && !o.coast) { const f = 380 + R() * 90, t = c.currentTime + .05, p = R() * 1.6 - .8; for (const m of [1, 1.26]) this.tone(t, f * m, f * m, .22 + R() * .2, .018 * road, p, 'triangle'); } }
    if (now > this.bell) { this.bell = now + 14000 + R() * 9000; const d = Math.min(...o.temples.map(p => Math.hypot(p[0] - x, p[1] - z, y))); if (d < 420) this.strike(.16 * clamp(1.15 - d / 420, 0, 1)); }
  }
}
