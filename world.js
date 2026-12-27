/* Endless road: procedural textures, props and chunk streaming. */
(function (G) {
'use strict';
const { M } = G.GFX, S = G.Sim;
const PTS = 20, AHEAD = 7, BEHIND = 2;

const lin = c => c.map(v => Math.pow(v, 2.2));
const THEMES = {
  sunset: { name: 'Orman Yolu', sub: 'Gün batımı', price: 0, sun: [-0.45, 0.3, 0.84], sunCol: [3.2, 1.9, 0.95], zen: [.09,.17,.38], hor: [.9,.48,.3], gnd: [.09,.07,.05], mount: [.05,.07,.1], night: 0, cloud: .55, fog: .0036, expo: .95, ground: 'grass', veg: 'pine', dens: 1 },
  desert: { name: 'Çöl Otoyolu', sub: 'Öğle güneşi', price: 1500, sun: [0.35, 0.82, 0.45], sunCol: [3.1, 2.85, 2.5], zen: [.12,.3,.68], hor: [.62,.7,.78], gnd: [.24,.17,.1], mount: [.28,.14,.08], night: 0, cloud: .28, fog: .0022, expo: .85, ground: 'sand', veg: 'cactus', dens: .13 },
  night: { name: 'Gece Dağ Geçidi', sub: 'Ay ışığı ve sokak lambaları', price: 3000, sun: [0.3, 0.55, 0.78], sunCol: [.16,.22,.38], zen: [.004,.007,.022], hor: [.025,.035,.07], gnd: [.008,.009,.014], mount: [.004,.006,.012], night: 1, cloud: .35, fog: .0048, expo: 1.35, ground: 'grass', veg: 'pine', dens: 1 },
  snow: { name: 'Kar Vadisi', sub: 'Kapalı hava, kaygan zemin', price: 5000, sun: [-0.3, 0.5, 0.7], sunCol: [1.1,1.15,1.25], zen: [.3,.38,.52], hor: [.62,.66,.72], gnd: [.3,.33,.38], mount: [.2,.25,.33], night: 0, cloud: .75, fog: .0055, expo: .9, ground: 'snow', veg: 'snowpine', dens: 1, grip: 0.86 }
};
function env(t) {
  const l = Math.hypot(...t.sun);
  return { uSunDir: t.sun.map(v => v / l), uSunCol: t.sunCol, uZen: t.zen, uHor: t.hor, uGnd: t.gnd, uMount: t.mount, uNight: t.night, uCloud: t.cloud, uFog: t.fog, uExpo: t.expo, uTime: 0 };
}

/* ---------- canvas textures ---------- */
function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
function speckle(x, w, h, r, n, cols, smin, smax) {
  for (let i = 0; i < n; i++) { x.fillStyle = cols[r() * cols.length | 0]; const s = smin + r() * (smax - smin); const px = r() * w, py = r() * h; x.fillRect(px, py, s, s); if (px + s > w) x.fillRect(px - w, py, s, s); if (py + s > h) x.fillRect(px, py - h, s, s); }
}
function blotches(x, w, h, r, n, col, rad) {
  for (let i = 0; i < n; i++) { const px = r() * w, py = r() * h, R = rad * (.3 + r()); for (const [ox, oy] of [[0,0],[w,0],[-w,0],[0,h],[0,-h]]) { const g = x.createRadialGradient(px+ox, py+oy, 0, px+ox, py+oy, R); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px+ox-R, py+oy-R, R*2, R*2); } }
}
function roadTex(snow) {
  const r = S.rng(7);
  return canvas(1024, 1024, (x, w, h) => {
    x.fillStyle = '#3b3b3e'; x.fillRect(0, 0, w, h);
    speckle(x, w, h, r, 42000, ['#2a2a2c','#4a4a4d','#57554f','#333336','#66666a','#242426'], 1, 3.4);
    blotches(x, w, h, r, 40, 'rgba(10,10,12,.22)', 90); blotches(x, w, h, r, 25, 'rgba(120,115,105,.10)', 70);
    for (const c of [.27, .41, .59, .73]) { const g = x.createLinearGradient(c*w-40, 0, c*w+40, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(c*w-40, 0, 80, h); }
    x.strokeStyle = 'rgba(8,8,8,.6)'; x.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) { let px = r()*w, py = r()*h; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 9; k++) { px += (r()-.5)*44; py += r()*30; x.lineTo(px, py); } x.stroke(); }
    const line = (px, lw, col, dash) => { x.fillStyle = col; if (!dash) x.fillRect(px, 0, lw, h); else x.fillRect(px, 0, lw, h * .45); };
    line(28, 14, '#d8d5cc'); line(w - 42, 14, '#d8d5cc'); line(w/2 - 16, 11, '#c99a1f', true); line(w/2 + 5, 11, '#c99a1f', true);
    speckle(x, w, h, r, 5000, ['rgba(40,40,42,.8)'], 1, 3);
    if (snow) { for (const c of [0, .14, .5, .86, 1]) { const g = x.createLinearGradient(c*w-90, 0, c*w+90, 0); g.addColorStop(0, 'rgba(225,232,240,0)'); g.addColorStop(.5, 'rgba(225,232,240,.7)'); g.addColorStop(1, 'rgba(225,232,240,0)'); x.fillStyle = g; x.fillRect(c*w-90, 0, 180, h); } speckle(x, w, h, r, 9000, ['rgba(235,240,248,.6)'], 2, 5); }
  });
}
function groundTex(kind) {
  const r = S.rng(11), P = {
    grass: ['#35461f', ['#263517','#465a27','#5b6a2e','#2e3f1b','#6d6a38','#1f2c12'], 'rgba(95,70,35,.35)'],
    sand: ['#b08457', ['#a0764c','#c29a6b','#8c6540','#d0ab7d','#96714e'], 'rgba(125,80,45,.3)'],
    snow: ['#dfe6ee', ['#cdd6e2','#f2f6fb','#e8eef5','#bcc7d6'], 'rgba(130,150,180,.25)']
  }[kind];
  return canvas(512, 512, (x, w, h) => {
    x.fillStyle = P[0]; x.fillRect(0, 0, w, h); blotches(x, w, h, r, 60, P[2], 60);
    speckle(x, w, h, r, 16000, P[1], 1, 4);
    if (kind === 'grass') { for (let i = 0; i < 5000; i++) { x.strokeStyle = P[1][r()*6|0]; x.beginPath(); const px = r()*w, py = r()*h; x.moveTo(px, py); x.lineTo(px + (r()-.5)*5, py - 4 - r()*7); x.stroke(); } }
  });
}
function gravelTex() { const r = S.rng(5); return canvas(256, 256, (x, w, h) => { x.fillStyle = '#6e665a'; x.fillRect(0,0,w,h); speckle(x, w, h, r, 9000, ['#4d473f','#8d8577','#a29a8b','#5d564b','#3d3933'], 1, 5); }); }
function treeTex(kind) {
  const r = S.rng(kind.length * 13 + 3);
  return canvas(256, 512, (x, w, h) => {
    if (kind === 'cactus') {
      const arm = (px, py, qx, qy, lw) => { for (const [c, d, o] of [['#2f4a26', 0, 0], ['#47683a', .45, -.14], ['#5e8248', .8, -.2]]) { x.strokeStyle = c; x.lineWidth = lw*(1-d); x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(px+lw*o, py); x.lineTo(px+lw*o, qy); x.lineTo(qx+lw*o, qy); x.lineTo(qx+lw*o, qy-90); x.stroke(); } };
      arm(128, 512, 128, 130, 56); arm(128, 330, 52, 300, 34); arm(128, 270, 204, 240, 34);
      return;
    }
    x.fillStyle = '#3a2a1c'; x.fillRect(118, 300, 20, 212);
    const snow = kind === 'snowpine', cols = snow ? ['#1d3327','#28453a','#335146','#dfe8f0','#c3d0dd'] : ['#142b18','#1d3b20','#27492a','#345a30','#102213'];
    for (let y = 24; y < 450; y += 5) {
      const spread = 8 + (y / 450) * 112 * (.72 + .28 * Math.abs(Math.sin(y * .085)));
      for (let i = 0; i < 34; i++) {
        const u = r() * 2 - 1, px = 128 + u * spread, py = y + Math.abs(u) * 26 + r() * 10;
        let c = cols[r() * 3 | 0]; if (snow && r() < .22 && r() > Math.abs(u) * .4) c = cols[3 + (r()*2|0)]; else if (!snow && r() < .25) c = cols[3 + (r()*2|0)];
        x.strokeStyle = c; x.lineWidth = 2.5 + r() * 3; x.beginPath(); x.moveTo(px, py); x.lineTo(px + u * 13 + (r()-.5)*8, py + 3 + r()*9); x.stroke();
      }
    }
  });
}
function signTex(lines, bg, fg) {
  return canvas(512, 256, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.fillRect(14, 14, w-28, 6); x.fillRect(14, h-20, w-28, 6);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'italic 900 92px "Arial Black", Impact, sans-serif'; x.fillText(lines[0], w/2, 104, w-50);
    x.font = '700 38px Arial, sans-serif'; x.fillText(lines[1], w/2, 186, w-60);
  });
}
function chevronTex(dir) { return canvas(256, 128, (x, w, h) => { x.fillStyle = '#f2b705'; x.fillRect(0,0,w,h); x.fillStyle = '#141414'; if (dir < 0) { x.translate(w,0); x.scale(-1,1); } for (let i = 0; i < 3; i++) { const p = 20 + i*76; x.beginPath(); x.moveTo(p,10); x.lineTo(p+36,10); x.lineTo(p+80,64); x.lineTo(p+36,118); x.lineTo(p,118); x.lineTo(p+44,64); x.fill(); } }); }

/* ---------- geometry ---------- */
class Geo {
  constructor() { this.v = []; this.i = []; }
  vert(p, n, u, v) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v); return this.v.length / 8 - 1; }
  quad(a, b, c, d, uv = [0,0,1,1], n) {
    if (!n) { const e = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], f = [d[0]-a[0], d[1]-a[1], d[2]-a[2]]; n = [e[1]*f[2]-e[2]*f[1], e[2]*f[0]-e[0]*f[2], e[0]*f[1]-e[1]*f[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x/l); }
    const k = this.vert(a, n, uv[0], uv[1]); this.vert(b, n, uv[2], uv[1]); this.vert(c, n, uv[2], uv[3]); this.vert(d, n, uv[0], uv[3]);
    this.i.push(k, k+1, k+2, k, k+2, k+3);
  }
  box(cx, cy, cz, sx, sy, sz) {
    const x0 = cx-sx/2, x1 = cx+sx/2, y0 = cy-sy/2, y1 = cy+sy/2, z0 = cz-sz/2, z1 = cz+sz/2;
    this.quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]); this.quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]);
    this.quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]); this.quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]);
    this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]);
  }
  make(R, inst) { return R.mesh(new Float32Array(this.v), new Uint32Array(this.i), 8, inst); }
}
function crossGeo(w, h, planes) {
  const g = new Geo();
  for (let k = 0; k < planes; k++) { const a = k * Math.PI / planes, c = Math.cos(a) * w/2, s = Math.sin(a) * w/2; g.quad([-c,0,-s],[c,0,s],[c,h,s],[-c,h,-s], [0,1,1,0]); }
  return g;
}
function rockGeo() {
  const g = new Geo(), r = S.rng(99), t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(p => { const l = Math.hypot(...p), k = (.6 + r()*.65)/l; return [p[0]*k, p[1]*k*.75+.2, p[2]*k]; });
  for (const [a,b,c] of [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]) g.quad(V[a],V[b],V[c],V[c],[0,0,1,1]);
  return g;
}

function World(R) {
  const tex = {
    road: R.texture(roadTex(false)), snowRoad: R.texture(roadTex(true)), gravel: R.texture(gravelTex()),
    grass: R.texture(groundTex('grass')), sand: R.texture(groundTex('sand')), snow: R.texture(groundTex('snow')),
    pine: R.texture(treeTex('pine'), true, false), snowpine: R.texture(treeTex('snowpine'), true, false), cactus: R.texture(treeTex('cactus'), true, false),
    signs: [['VİRAJ','YANLAMA SERBEST', '#b3161b', '#fff'], ['NİTRO+','YÜKSEK OKTAN YAKIT', '#0d3b66', '#ffd166'], ['KAYGAN','LASTİK SERVİSİ', '#111', '#e9ff3d'], ['GECE TAYFA','DRİFT KULÜBÜ', '#f4f1ea', '#111'], ['TURBO 34','PERFORMANS ATÖLYESİ', '#e85d04', '#141414']].map(s => R.texture(signTex(s, s[2], s[3]), true, false)),
    chevL: R.texture(chevronTex(-1), true, false), chevR: R.texture(chevronTex(1), true, false)
  };
  /* Optional upgrade: CC0 photo textures from Poly Haven. Silently keeps the generated ones if unreachable. */
  const photo = (key, id) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { tex[key] = R.texture(im); } catch (e) {} }; im.src = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${id}_diff_1k.jpg`; };
  if (!/claude|anthropic/.test(location.hostname) && location.protocol !== 'file:') { photo('gravel', 'gravel_floor'); photo('sand', 'aerial_beach_01'); }

  const treeMesh = crossGeo(4.6, 9, 3), rock = rockGeo();
  const groundGeo = new Geo(); { const s = 700; groundGeo.quad([-s,-.06,s],[s,-.06,s],[s,-.06,-s],[-s,-.06,-s], [-s/9, s/9, s/9, -s/9], [0,1,0]); }
  const ground = groundGeo.make(R);

  let track, theme, chunks = new Map(), built = 0;

  function makeChunk(ci) {
    const first = ci * PTS, r = S.rng(ci * 7919 + track.seed * 31 + 17);
    const o = track.get(first), ox = o.x, oz = o.z;
    const road = new Geo(), shoulder = new Geo(), rail = new Geo(), post = new Geo(), kerbR = new Geo(), kerbW = new Geo();
    const at = (i, off, y) => { const p = track.get(i), lx = Math.cos(p.h), lz = -Math.sin(p.h); return [p.x + lx*off - ox, y, p.z + lz*off - oz]; };
    for (let i = first; i < first + PTS; i++) {
      const v0 = (i % 8) / 4, v1 = v0 + .25, k = track.get(i+1).k;
      road.quad(at(i,S.HALF,0), at(i,-S.HALF,0), at(i+1,-S.HALF,0), at(i+1,S.HALF,0), [0,v0*2,1,v1*2], [0,1,0]);
      for (const side of [1,-1]) {
        shoulder.quad(at(i,side*S.HALF,-.008), at(i,side*12,-.02), at(i+1,side*12,-.02), at(i+1,side*S.HALF,-.008), [0,i%8*.8,1,i%8*.8+.8], [0,1,0]);
        const n = [-Math.cos(track.get(i).h)*side, 0, Math.sin(track.get(i).h)*side], w = side * (S.WALL + .12);
        for (const [y0,y1] of [[.38,.58],[.66,.86]]) rail.quad(at(i,w,y0), at(i+1,w,y0), at(i+1,w,y1), at(i,w,y1), [0,0,1,1], n);
        const c = at(i, side*(S.WALL+.24), .45); post.box(c[0], c[1], c[2], .14, .9, .14);
        if (Math.abs(k) > .008 && Math.sign(k) === side) { const g = i % 2 ? kerbR : kerbW; g.quad(at(i,side*S.HALF,.012), at(i,side*(S.HALF+.9),.035), at(i+1,side*(S.HALF+.9),.035), at(i+1,side*S.HALF,.012), [0,0,1,1], [0,1,0]); }
      }
    }
    const items = [], add = (geo, mat) => { if (geo.i.length) items.push(Object.assign({ mesh: geo.make(R) }, mat)); };
    add(road, { key: 'road', rough: .72, wet: .25 }); add(shoulder, { key: 'gravel', rough: 1 });
    add(rail, { color: [.42,.44,.47,1], metal: .85, rough: .38 }); add(post, { color: [.12,.12,.13,1], metal: .5, rough: .6 });
    add(kerbR, { color: [.55,.02,.02,1], rough: .6 }); add(kerbW, { color: [.75,.75,.72,1], rough: .6 });
    /* vegetation and rocks, kept off the road */
    const clearOf = (x, z) => { for (let i = first - 24; i < first + PTS + 24; i += 2) { if (i < track.base) continue; const p = track.get(i); if ((p.x-ox-x)**2 + (p.z-oz-z)**2 < 15*15) return false; } return true; };
    const scatter = (n, dmin, dmax, s0, s1) => { const a = []; for (let t = 0; t < n; t++) { const i = first + r()*PTS | 0, side = r() < .5 ? -1 : 1, d = dmin + r()*r()*(dmax-dmin), p = at(i, side*d, 0); p[0] += (r()-.5)*4; p[2] += (r()-.5)*4; if (clearOf(p[0], p[2])) a.push(p[0], 0, p[2], s0 + r()*(s1-s0), r()*6.28); } return new Float32Array(a); };
    const T = THEMES[theme];
    const trees = scatter(Math.round(150 * T.dens), 15, 85, .65, 1.6);
    if (trees.length) items.push({ mesh: treeMesh.make(R, trees), key: T.veg, cut: .5, foliage: true, color: theme === 'desert' ? [.5,.55,.45,1] : undefined, rough: 1, twoSided: true });
    const rocks = scatter(26, 12.5, 40, .25, 1.7);
    if (rocks.length) items.push({ mesh: rock.make(R, rocks), color: theme === 'desert' ? [.3,.13,.06,1] : theme === 'snow' ? [.35,.38,.43,1] : [.11,.1,.09,1], rough: .95 });
    /* street lamps */
    const lamps = [];
    if (ci % 1 === 0) {
      const i = first + 10, side = ci % 2 ? 1 : -1, pole = new Geo(), head = new Geo();
      const b = at(i, side*11, 0), h = at(i, side*8.6, 6.4);
      pole.box(b[0], 3.3, b[2], .18, 6.6, .18);
      for (let k = 0; k <= 4; k++) { const t = k/4; pole.box(b[0]+(h[0]-b[0])*t, 6.55, b[2]+(h[2]-b[2])*t, .62, .1, .62*.3); }
      head.box(h[0], 6.45, h[2], .55, .18, .55);
      add(pole, { color: [.1,.11,.12,1], metal: .7, rough: .5 }); add(head, { color: [1,.75,.4,1], emis: T.night ? [9,8,6] : [0,0,0], rough: .4 });
      lamps.push([h[0]+ox, 6.2, h[2]+oz]);
    }
    /* billboards and corner chevrons */
    const board = (i, off, y, w, hgt, key, legs) => {
      const p = track.get(i), face = new Geo(), leg = new Geo();
      const c = at(i, off, 0), ang = p.h + (off > 0 ? -1 : 1) * .5, rx = -Math.cos(ang) * w/2, rz = Math.sin(ang) * w/2;
      face.quad([c[0]-rx, y, c[2]-rz], [c[0]+rx, y, c[2]+rz], [c[0]+rx, y+hgt, c[2]+rz], [c[0]-rx, y+hgt, c[2]-rz], [0,1,1,0], [-Math.sin(ang), 0, -Math.cos(ang)]);
      if (legs) for (const s of [-.7,.7]) leg.box(c[0]+rx*s + Math.sin(ang)*.15, y/2, c[2]+rz*s + Math.cos(ang)*.15, .16, y, .16);
      add(face, { key, rough: .6, emis: T.night ? [.35,.35,.35] : [.04,.04,.04], twoSided: true }); add(leg, { color: [.06,.06,.07,1], rough: .7 });
    };
    if (ci % 3 === 1) board(first + 6, (r() < .5 ? -1 : 1) * 13.5, 2.2, 8, 4, ['signs', r()*5|0], true);
    for (let i = first + 3; i < first + PTS; i += 5) { const k = track.get(i).k; if (Math.abs(k) > .012) board(i, -Math.sign(k) * (S.WALL + .9), .9, 2.4, 1.2, k > 0 ? 'chevL' : 'chevR', true); }
    return { ox, oz, items, lamps, ci };
  }

  return {
    tex, THEMES, env,
    reset(seed, th) { this.dispose(); theme = th; track = new S.Track(seed); track.seed = seed; return track; },
    dispose() { for (const c of chunks.values()) c.items.forEach(i => i.mesh.free()); chunks.clear(); },
    update(index, budget = 2) {
      const cur = index / PTS | 0;
      for (const [k, c] of chunks) if (k < cur - BEHIND) { c.items.forEach(i => i.mesh.free()); chunks.delete(k); }
      for (let k = Math.max(0, cur - BEHIND); k <= cur + AHEAD && budget > 0; k++) if (!chunks.has(k)) { chunks.set(k, makeChunk(k)); budget--; }
      track.trim((cur - BEHIND - 3) * PTS);
    },
    /* append draw calls relative to the render origin */
    draws(out, ox, oz, carX, carZ, lampOut) {
      const T = THEMES[theme];
      const gx = Math.round(carX / 9) * 9, gz = Math.round(carZ / 9) * 9;
      out.push({ mesh: ground, model: M.trans(gx - ox, 0, gz - oz), tex: tex[T.ground], rough: 1, noShadow: true, uvOff: [((gx / 9) % 1), -((gz / 9) % 1)] });
      const lamps = [];
      for (const c of chunks.values()) {
        const model = M.trans(c.ox - ox, 0, c.oz - oz);
        for (const it of c.items) {
          const k = it.key, t = !k ? null : Array.isArray(k) ? tex.signs[k[1]] : k === 'road' && theme === 'snow' ? tex.snowRoad : tex[k];
          out.push({ mesh: it.mesh, model, tex: t, color: it.color, rough: it.rough, metal: it.metal, emis: it.emis, cut: it.cut, foliage: it.foliage, wet: T.night && it.wet ? it.wet : 0, noShadow: k === 'road' || k === 'gravel' });
        }
        for (const l of c.lamps) lamps.push([(l[0]-carX)**2 + (l[2]-carZ)**2, l]);
      }
      lamps.sort((a, b) => a[0] - b[0]);
      lampOut.fill(0);
      lamps.slice(0, 6).forEach(([, l], i) => lampOut.set([l[0]-ox, l[1], l[2]-oz, 1], i*4));
    }
  };
}
G.World = World; G.THEMES = THEMES; G.Geo = Geo; G.crossGeo = crossGeo; G.envOf = env;
})(window);
