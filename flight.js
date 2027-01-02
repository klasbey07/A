/* Flight mode: endless terrain, airfield, free flight and ring races. */
(function (G) {
'use strict';
const { M } = G.GFX;
const TILE = 480, RES = 24, RADIUS = 5, SEA = -6, STALL = 26, RINGS = 12;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- terrain ---------- */
const hash = (x, z) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const fbm = (x, z) => noise(x, z) * .55 + noise(x * 2.1 + 17, z * 2.1) * .28 + noise(x * 4.3, z * 4.3 + 31) * .12 + noise(x * 9, z * 9) * .05;
/* cargo delivery sites flatten the land under them */
let flats = [], pads = [], spots = []; /* spots: small flat patches, one under each building */
function height(x, z) {
  let h = land(x, z);
  for (const f of flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < 160) { const t = clamp((d - 95) / 65, 0, 1); h = f.y + (h - f.y) * t * t * (3 - 2 * t); } }
  for (const p of pads) { const d = Math.max(Math.abs(x - p.x) - p.hx, Math.abs(z - p.z) - p.hz, 0); if (d < 500) { const t = d / 500; h = p.y - 7 + (h - p.y + 7) * t * t * (3 - 2 * t); } }
  for (const q of spots) {
    if (Math.abs(x - q.x) > q.r + q.blend || Math.abs(z - q.z) > q.r + q.blend) continue;
    const d = Math.max(Math.hypot(x - q.x, z - q.z) - q.r, 0); if (d < q.blend) { const t = d / q.blend; h = q.y + (h - q.y) * t * t * (3 - 2 * t); }
  }
  return h;
}
const surf = (x, z) => { const p = pads.find(q => Math.abs(x - q.x) <= q.hx && Math.abs(z - q.z) <= q.hz); return p ? p.y : height(x, z); };
const SITES = ['Köy', 'Fabrika', 'Çiftlik'], LAYOUT = [
  [['homeA', -48, 6, 13, 1.6], ['homeB', -56, -18, 15, 1.2], ['homeA', -46, 30, 12, 2.2], ['church', 52, 22, 19, -1.9], ['homeB', 50, -10, 14, -1.4], ['market', 12, -54, 14, 0], ['well', -18, -48, 7, .4], ['homeA', 24, 54, 13, 3.1]],
  [['hall', -58, 0, 30, 1.57], ['works', 56, -14, 28, -1.57], ['chimney', 48, 30, 8, 0], ['chimney', 60, 36, 8, 0], ['tank', 6, -56, 13, 0], ['tank', 22, -54, 13, 0], ['hall', -10, 62, 24, 3.14]],
  [['mill', -48, 14, 17, 2], ['lumber', 52, 8, 19, -1.6], ['homeB', 18, -54, 15, .3], ['homeA', -30, -44, 12, .8], ['well', 42, -34, 7, 0], ['market', -20, 52, 13, 3]]
];
function land(x, z) {
  const dz = z < -150 ? -150 - z : z > 950 ? z - 950 : 0, d = Math.hypot(x, dz); /* distance from the airfield */
  if (d <= 160) return 0;
  const far = clamp((d - 900) / 1800, 0, 1);
  const ridge = 1 - Math.abs(fbm(x / 1100 + 40, z / 1100) * 2 - 1);
  const h = (fbm(x / 620, z / 620) - .4) * 150 + Math.pow(ridge, 4) * 340 * far * noise(x / 1900, z / 1900 + 9);
  const t = clamp((d - 160) / 520, 0, 1);
  return h * t * t * (3 - 2 * t);
}

function Flight(app) {
  const { R, A, $, save, persist } = app;
  const terrainPal = {
    grass: [[.42,.33,.18],[.085,.17,.035],[.035,.085,.022],[.14,.12,.1],[.75,.78,.82]],
    sand: [[.5,.34,.18],[.46,.27,.12],[.3,.15,.07],[.22,.09,.05],[.55,.3,.2]],
    snow: [[.35,.36,.38],[.68,.72,.8],[.45,.5,.6],[.13,.14,.17],[.85,.88,.92]]
  };
  let built = null, tiles = new Map(), plane, race, mode = 'show', time = 0, camMode = 0, smoke = [];
  const cam = { yaw: 0, pitch: 0 };

  /* ---------- static meshes (made on first use) ---------- */
  function assets() {
    if (built) return built;
    const detail = document.createElement('canvas'); detail.width = detail.height = 256;
    const x = detail.getContext('2d'); x.fillStyle = '#777'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { const v = 60 + Math.random() * 120 | 0; x.fillStyle = `rgba(${v},${v},${v},.55)`; const s = 1 + Math.random() * 7, px = Math.random() * 256, py = Math.random() * 256; for (const ox of [0, -256]) for (const oy of [0, -256]) x.fillRect(px + ox, py + oy, s, s); }
    const flat = (x0, x1, z0, z1, y, uv) => { const g = new Geo(); g.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], uv, [0, 1, 0]); return g.make(R); };
    const runway = flat(-18, 18, -80, 880, .12, [0, 0, 1, 48]);
    const apron = flat(18, 110, 0, 170, .08, [0, 0, 6, 11]);
    const sea = flat(-3200, 3200, -3200, 3200, 0, [0, 0, 400, 400]);
    const walls = new Geo(), roofs = new Geo(), glass = new Geo(), lights = new Geo(), dark = new Geo(), sock = new Geo();
    for (const z of [30, 85, 140]) { walls.box(92, 4, z, 26, 8, 30); roofs.box(92, 8.6, z, 28, 1.2, 32); dark.box(78.8, 3, z, .5, 6, 22); }
    walls.box(60, 8, 210, 8, 16, 8); glass.box(60, 17.5, 210, 11, 3.4, 11); roofs.box(60, 19.7, 210, 12, 1, 12);
    for (let z = -80; z <= 880; z += 40) for (const s of [-19.5, 19.5]) lights.box(s, .3, z, .5, .5, .5);
    dark.box(-32, 4, 40, .3, 8, .3); for (let i = 0; i < 4; i++) sock.box(-32 + .9 + i * 1.1, 7.8, 40, 1.1, 1.1 - i * .2, 1.1 - i * .2);
    const torus = new Geo();
    for (let i = 0; i < 40; i++) for (let k = 0; k < 8; k++) {
      const P = (a, b) => { const u = a / 40 * 6.28319, v = b / 8 * 6.28319, r = 20 + Math.cos(v) * 1.5; return [Math.cos(u) * r, Math.sin(u) * r, Math.sin(v) * 1.5]; };
      const u = (i + .5) / 40 * 6.28319, v = (k + .5) / 8 * 6.28319;
      torus.quad(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), [0, 0, 1, 1], [Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v)]);
    }
    built = { detail: R.texture(detail, false), runway, apron, sea, walls: walls.make(R), roofs: roofs.make(R), glass: glass.make(R), lights: lights.make(R), dark: dark.make(R), sock: sock.make(R), torus: torus.make(R), crate: (() => { const g = new Geo(); g.box(0, 2, 0, 4, 4, 4); return g.make(R); })(), tree: crossGeo(6, 11, 2) };
    return built;
  }
  const BOXES = [[79, 105, 14, 46, 9.2], [79, 105, 69, 101, 9.2], [79, 105, 124, 156, 9.2], [54, 66, 204, 216, 20]];

  function makeTile(ix, iz, near) {
    const v = [], idx = [], x0 = ix * TILE, z0 = iz * TILE, s = TILE / RES;
    for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) {
      const x = x0 + i * s, z = z0 + j * s, nx = height(x - 6, z) - height(x + 6, z), nz = height(x, z - 6) - height(x, z + 6), l = Math.hypot(nx, 12, nz);
      v.push(i * s, height(x, z), j * s, nx / l, 12 / l, nz / l, 0, 0);
    }
    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) { const a = j * (RES + 1) + i, b = a + 1, c = a + RES + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const t = { x: x0, z: z0, ix, iz, mesh: R.mesh(new Float32Array(v), new Uint16Array(idx)), trees: null, list: [] };
    if (near) plant(t);
    return t;
  }
  function plant(t) {
    const r = G.Sim.rng(((t.ix * 73856093) ^ (t.iz * 19349663)) + 5), inst = [];
    for (let n = 0; n < 230; n++) {
      const x = t.x + r() * TILE, z = t.z + r() * TILE, h = height(x, z), sc = .7 + r() * .9, rot = r() * 6.28;
      if (mode === 'cargo' && race?.rings.some(g => Math.hypot(x - g.x, z - g.z) < 95)) continue;
      if (pads.some(p => Math.abs(x - p.x) < p.hx + 60 && Math.abs(z - p.z) < p.hz + 60) || spots.some(q => Math.hypot(x - q.x, z - q.z) < q.r)) continue;
      if (h < SEA + 3 || h > 120 || (Math.abs(x) < 190 && z > -350 && z < 1150) || noise(x / 260, z / 260 + 3) < .46) continue;
      inst.push(x - t.x, h - .4, z - t.z, sc, rot); t.list.push([x, z, h, sc]);
    }
    t.trees = inst.length ? assets().tree.make(R, new Float32Array(inst)) : null; t.planted = true;
  }
  const freeTile = t => { t.mesh.free(); t.trees && t.trees.free(); };
  function stream(budget) {
    const cx = Math.floor(plane.x / TILE), cz = Math.floor(plane.z / TILE);
    for (const [k, t] of tiles) if (Math.abs(t.ix - cx) > RADIUS + 1 || Math.abs(t.iz - cz) > RADIUS + 1) { freeTile(t); tiles.delete(k); }
    for (let ring = 0; ring <= RADIUS && budget > 0; ring++)
      for (let dx = -ring; dx <= ring && budget > 0; dx++) for (let dz = -ring; dz <= ring && budget > 0; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const k = (cx + dx) + ',' + (cz + dz), t = tiles.get(k);
        if (!t) { tiles.set(k, makeTile(cx + dx, cz + dz, ring <= 2)); budget--; }
        else if (ring <= 2 && !t.planted) { plant(t); budget--; }
      }
  }

  /* ---------- race course ---------- */
  function course(seed) {
    const r = G.Sim.rng(seed * 977 + 11); let x = 0, z = 650, h = 0, y = 45; const out = [];
    for (let i = 0; i < RINGS; i++) {
      out.push({ x, y, z, h });
      h += (r() - .5) * 1.25; const d = 380 + r() * 170; x += Math.sin(h) * d; z += Math.cos(h) * d;
      let top = 0; for (let ox = -90; ox <= 90; ox += 45) for (let oz = -90; oz <= 90; oz += 45) top = Math.max(top, height(x + ox, z + oz));
      y = clamp(y + (r() - .5) * 70, top + 45, top + 130);
    }
    return out;
  }

  /* ---------- simulation ---------- */
  function spawn(slot = 0) {
    plane = { x: [0, -9, 9, 0][slot], y: 0, z: slot === 3 ? -55 : -30, yaw: 0, pitch: 0, roll: 0, v: 0, vy: 0, throttle: 0, ground: true, dead: false, stall: false, prop: 0, dist: 0 };
    cam.yaw = 0; cam.pitch = 0; smoke = [];
  }
  function start(o) { // { mode: 'free' | 'race', seed, slot, mp }
    mode = o.mode; flats = []; pads = []; spots = []; line = null; spawn(o.slot);
    race = { mp: !!o.mp, rings: timed() ? course(o.seed).slice(0, mode === 'cargo' ? 8 : RINGS).map(r => mode === 'cargo' ? { ...r, ground: Math.max(height(r.x, r.z), SEA + 4), y: Math.max(height(r.x, r.z), SEA + 4) + .6 } : r) : [], next: 0, t: 0, count: timed() ? 3 : 0, goAt: performance.now() + 3000, done: false };
    if (mode === 'cargo') flats = race.rings.map(r => ({ x: r.x, z: r.z, y: r.ground }));
    race.box = null; race.pts = 0; race.landed = []; for (const t of tiles.values()) freeTile(t); tiles.clear(); $('fDrop').hidden = mode !== 'cargo';
    if (mode === 'airline') airStart();
    else if (mode === 'free') { openPorts(); app.popup('Havalimanları pistin doğusunda'); }
    stream(999); lastStick.x = lastStick.y = 0; thr = 0; setThrottleUI(0);
    if (mode === 'cargo') app.popup('Dairenin üstünde BIRAK tuşuna (B) bas');
    if (mode === 'free') app.popup('Gazı aç ve kalk');
  }
  function show() { mode = 'show'; line = null; if (flats.length || pads.length) { flats = []; pads = []; spots = []; for (const t of tiles.values()) freeTile(t); tiles.clear(); } spawn(); race = { rings: [], next: 0 }; stream(999); }

  /* ---------- passenger flights between two airports ----------
     Airport model: "International airport - fictional civil airport" by hannes.thurnherr, CC BY-NC 4.0, lightened.
     Local coordinates: runway along z at x = +640, terminal near z = -700, taxiway at x = 457. */
  const PORTS = [{ x: 3000, z: 0, name: 'Batı Havalimanı' }, { x: 3000, z: 8000, name: 'Kuzey Havalimanı' }, { x: -5200, z: 3500, name: 'Göl Havalimanı' }, { x: 9500, z: 5200, name: 'Doğu Havalimanı' }], BIG = 2.2, GATE = [230, -200];
  let port = null, city = null, portAsked = false, line = null;
  const CELL = 6, key2 = (x, z) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
  function raise(grid, v, idx) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i] * 8, idx[i + 1] * 8, idx[i + 2] * 8], top = Math.max(v[t[0] + 1], v[t[1] + 1], v[t[2] + 1]); if (top < 4) continue;
      const xs = t.map(o => v[o]), zs = t.map(o => v[o + 2]), x1 = Math.max(...xs), z1 = Math.max(...zs); if (x1 - Math.min(...xs) > 200 || z1 - Math.min(...zs) > 200) continue;
      for (let x = Math.min(...xs); x < x1 + CELL; x += CELL) for (let z = Math.min(...zs); z < z1 + CELL; z += CELL) { const k = key2(Math.min(x, x1), Math.min(z, z1)); if (!(grid.get(k) >= top)) grid.set(k, top); }
    }
    return grid;
  }
  function places() {
    const list = TOWERS.map((t, i) => ['b' + i % 8, t.x, t.z, (i % 4) * 1.5708, -.7]);
    list.push(['city', -1300, -300, 0, -.6]);
    return list;
  }
  function hitBuilding() {
    if (!pads.length || (line && plane.ground && plane.v < 30)) return false;
    const half = line ? [20, 17] : [4, 5], fx = Math.sin(plane.yaw), fz = Math.cos(plane.yaw);
    const points = [[0, 0], [half[0], 0], [-half[0], 0], [0, half[1]], [0, -half[1]]].map(([f, s]) => [plane.x + fx * f + fz * s, plane.z + fz * f - fx * s]);
    for (const p of [...PORTS, ...TOWNS]) {
      if (Math.abs(plane.x - p.x) > 1800 || Math.abs(plane.z - p.z) > 1850) continue;
      for (const [x, z] of points) {
        if (port && !p.town && plane.y < SEA + 7.45 + (port.grid.get(key2(x - p.x, z - p.z)) || -99)) return true;
        if (city) for (const q of p.sites) {
          const dx = (x - q.x) / q.scale, dz = (z - q.z) / q.scale, c = Math.cos(q.turn), n = Math.sin(q.turn), h = city[q.name].grid.get(key2(dx * c - dz * n, dx * n + dz * c));
          if (h && plane.y < q.y - .3 + h * q.scale) return true;
        }
      }
    }
    return false;
  }
  async function loadPort() {
    portAsked = true;
    try {
      let buf = await (await fetch('airport.bin?v=36')).arrayBuffer();
      if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
      const grid = new Map();
      port = head.map(m => {
        const d = new DataView(buf, base + m.v, m.nv * 16), v = new Float32Array(m.nv * 8);
        for (let i = 0; i < m.nv; i++) for (let c = 0; c < 3; c++) { v[i * 8 + c] = d.getFloat32(i * 16 + c * 4, true); v[i * 8 + 3 + c] = d.getInt8(i * 16 + 12 + c) / 127; }
        if (m.k === 'asphalt' || m.k === 'shoulder' || m.k === 'concrete') for (let i = 0; i < m.nv; i++) { v[i * 8 + 6] = v[i * 8] / 14; v[i * 8 + 7] = v[i * 8 + 2] / 14; }
        const idx = new Uint32Array(buf.slice(base + m.i, base + m.i + m.ni * 4)); if (!m.k || m.k === 'glass') raise(grid, v, idx);
        let flat = true; for (let i = 1; i < v.length; i += 8) if (v[i] > 1) { flat = false; break; }
        return { flat, kind: m.k, mesh: R.mesh(v, idx), color: [...m.c, 1] };
      });
      port.grid = grid;
    } catch (e) { portAsked = false; app.popup('Havalimanı yüklenemedi', true); }
  }
  /* skyscrapers: four glass towers with painted windows, reused around both airports */
  const TOWNS = [{ x: -1800, z: 4600, name: 'Çamlıca', town: true }, { x: 6400, z: 2300, name: 'Yeniköy', town: true }, { x: 600, z: 6800, name: 'Merkez', town: true }];
  const TINTS = [[1, 1, 1, 1], [.86, .93, 1.08, 1], [1.08, .99, .88, 1], [.96, 1.04, .96, 1]];
  /* a town: 5 x 5 blocks with streets, the tall buildings in the middle */
  function townPlaces(t) {
    const list = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const ring = Math.max(Math.abs(i), Math.abs(j)), n = Math.abs(i * 7 + j * 3 + t.x / 100) | 0;
      list.push({ name: 'b' + (ring < 2 ? [5, 6, 2, 4][n % 4] : [0, 1, 3, 7][n % 4]), x: t.x + i * 104, z: t.z + j * 104, turn: (n % 4) * 1.5708, scale: ring === 0 ? 1.35 : ring === 1 ? 1.05 : .9, tint: TINTS[n % 4] });
    }
    return list;
  }
  let townGround = null;
  function buildTown() {
    const pave = new Geo(), road = new Geo(), paint = new Geo();
    const slab = (g, x0, x1, z0, z1) => g.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 0, (x1 - x0) / 14, (z1 - z0) / 14], [0, 1, 0]);
    slab(pave, -272, 272, -272, 272);
    for (let k = -3; k < 3; k++) { const c = k * 104 + 52; slab(road, c - 11, c + 11, -272, 272); slab(road, -272, 272, c - 11, c + 11); for (let z = -268; z < 268; z += 14) { slab(paint, c - .3, c + .3, z, z + 7); slab(paint, z, z + 7, c - .3, c + .3); } }
    return { pave: pave.make(R), road: road.make(R), paint: paint.make(R) };
  }
  const TOWERS = [];
  for (let i = 0; i < 26; i++) { TOWERS.push({ x: -745 - (i % 2) * 80, z: -1500 + i * 115, k: i % 4, w: 30 + (i * 7) % 18, h: 55 + (i * 37) % 95 }); }
  for (let i = 0; i < 18; i++) TOWERS.push({ x: 800 + (i % 2) * 85, z: -1400 + i * 165, k: (i + 1) % 4, w: 30, h: 60 });
  /* a repeating noise texture drawn on a canvas */
  function grain(base, spread, lines) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { const d = (Math.random() - .5) * spread; x.fillStyle = `rgb(${base.map(v => v + d | 0)})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    if (lines) { x.fillStyle = 'rgba(40,40,40,.45)'; x.fillRect(0, 0, 256, 2); x.fillRect(0, 0, 2, 256); }
    return R.texture(c);
  }
  /* "Super Low-poly Background Buildings" by Jungle Jim and "Low_poly City v2" by Riyan, both CC BY 4.0 */
  async function loadCity() {
    try {
      let buf = await (await fetch('city.bin')).arrayBuffer();
      if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
      const texs = await Promise.all(head.tex.map(async t => R.texture(await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + t)).blob()))));
      const out = {};
      for (const [name, parts] of Object.entries(head.m)) { const grid = new Map(); out[name] = parts.map(m => {
        const d = new DataView(buf, base + m.v, m.nv * 24), v = new Float32Array(m.nv * 8);
        for (let i = 0; i < m.nv; i++) { const o = i * 24; for (let c = 0; c < 3; c++) { v[i * 8 + c] = d.getFloat32(o + c * 4, true); v[i * 8 + 3 + c] = d.getInt8(o + 12 + c) / 127; } v[i * 8 + 6] = d.getFloat32(o + 16, true); v[i * 8 + 7] = d.getFloat32(o + 20, true); }
        const idx = new Uint32Array(buf.slice(base + m.i, base + m.i + m.ni * 4)); raise(grid, v, idx);
        return { mesh: R.mesh(v, idx), tex: m.t < 0 ? undefined : texs[m.t], color: [...m.c, 1], rough: .7, emis: [.06, .06, .06] };
      }); out[name].grid = grid; }
      city = out;
    } catch (e) { cityAsked = false; app.popup('Binalar yüklenemedi', true); }
  }
  let cityAsked = false;
  /* runway paint, edge lights and the paved links the model lacks. x = 640 is the runway, 457 the taxiway */
  let paving = null;
  function buildPaving() {
    const run = new Geo(), link = new Geo(), white = new Geo(), yellow = new Geo(), lamp = new Geo();
    const slab = (g, x0, x1, z0, z1, y) => g.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 0, (x1 - x0) / 14, (z1 - z0) / 14], [0, 1, 0]);
    slab(run, 610, 670, -1600, 1600, .42);
    for (let z = -1400; z < 1400; z += 70) slab(white, 639, 641, z, z + 40, .62);
    for (const x of [613, 666]) slab(white, x, x + 1, -1600, 1600, .62);
    for (const end of [-1560, 1500]) for (let x = 616; x <= 660; x += 6) if (Math.abs(x - 638) > 4) slab(white, x, x + 3, end, end + 45, .62);
    for (let z = -1600; z <= 1600; z += 60) for (const x of [608, 672]) lamp.box(x, .8, z, .7, .7, .7);
    for (const z of EXITS) { slab(link, 446, 612, z - 16, z + 16, .34); slab(yellow, 457, 625, z - .5, z + .5, .6); }
    slab(link, 370, 448, -216, -184, .34); slab(yellow, 232, 457, -200.5, -199.5, .64);
    return { run: run.make(R), link: link.make(R), white: white.make(R), yellow: yellow.make(R), lamp: lamp.make(R) };
  }
  const EXITS = [-1300, -400, 100, 600, 1100, 1500];
  /* both airports and their surroundings, in free flight and passenger flights */
  function worldDraws(out, ox, oz) {
    const Y = SEA + 8;
    if (!port && !portAsked) loadPort();
    if (!city && !cityAsked) { cityAsked = true; loadCity(); }
    if (!ground) ground = buildGround();
    if (!paving) paving = buildPaving();
    for (const p of PORTS) {
      if (Math.hypot(plane.x - p.x, plane.z - p.z) > (app.lite() ? 3200 : 6000)) continue;
      const here = y => M.trans(p.x - ox, y, p.z - oz), lay = (mesh, y, color, extra) => out.push({ mesh, model: here(y), color, rough: .92, noShadow: true, ...extra });
      lay(ground.grass, Y - .75, [1, 1, 1, 1], { tex: ground.grassTex, lay: 1 }); lay(ground.skirt, Y - .75, [.2, .17, .12, 1]);
      if (port) for (const m of port) {
        const tex = m.kind === 'concrete' ? ground.concrete : m.kind === 'asphalt' || m.kind === 'shoulder' ? ground.asphalt : null;
        lay(m.mesh, Y - .55, tex ? [1, 1, 1, 1] : m.color, { tex, lay: m.flat ? { shoulder: 4, asphalt: 10, concrete: 14, paint: 30 }[m.kind] || 2 : 0, ...(m.kind === 'glass' ? { rough: .08, metal: .85, emis: [.15, .2, .25] } : m.kind === 'paint' ? { emis: [.12, .12, .12] } : null) });
      }
      lay(paving.run, Y - .55, [.5, .5, .52, 1], { tex: ground.asphalt, lay: 22 }); lay(paving.link, Y - .55, [1, 1, 1, 1], { tex: ground.asphalt, lay: 18 });
      lay(paving.white, Y - .55, [.85, .85, .82, 1], { emis: [.25, .25, .25], lay: 36 }); lay(paving.yellow, Y - .55, [1, .65, 0, 1], { emis: [.5, .3, 0], lay: 36 });
      lay(paving.lamp, Y - .55, [1, .8, .4, 1], { emis: [3, 2.2, .8] });
      if (!city) continue;
      for (const q of p.sites) { const k = q.scale, model = M.mul(M.mul(M.trans(q.x - ox, q.y - .3, q.z - oz), M.rotY(q.turn)), [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]); for (const part of city[q.name]) out.push({ ...part, color: q.tint, model, noShadow: true }); }
    }
  }
  let ground = null;
  function buildGround() {
    const sheet = (hx, hz) => { const g = new Geo(); g.quad([-hx, 0, hz], [hx, 0, hz], [hx, 0, -hz], [-hx, 0, -hz], [0, 0, hx / 9, hz / 9], [0, 1, 0]); return g.make(R); };
    const skirt = new Geo(); for (const [x, z, w, d] of [[-760, 0, 1, 3500], [760, 0, 1, 3500], [0, -1750, 1520, 1], [0, 1750, 1520, 1]]) skirt.box(x, -3, z, w, 6, d);
    return { grass: sheet(760, 1750), skirt: skirt.make(R), grassTex: grain([86, 110, 58], 46), asphalt: grain([74, 76, 80], 34), concrete: grain([164, 162, 156], 26, true) };
  }
  const openPorts = () => {
    pads = PORTS.map(p => ({ x: p.x, z: p.z, hx: 760, hz: 1750, y: SEA + 8 })); spots = [];
    const made = [];
    for (const p of PORTS) {
      p.sites = [];
      for (const [name, bx, bz, turn] of places()) {
        const x = p.x + bx, z = p.z + bz, y = height(x, z), big = name === 'city', n = Math.abs(bx * 7 + bz) | 0;
        if (y < SEA + 2) continue; /* lakes stay lakes */
        const site = { name, x, z, y, turn, scale: big ? .55 : .85 + (n % 5) * .1, tint: TINTS[big ? 0 : n % 4], r: big ? 330 : 62, blend: big ? 160 : 80 };
        p.sites.push(site); made.push(site);
      }
    }
    for (const t of TOWNS) {
      const y = Math.max(height(t.x, t.z), SEA + 6); t.y = y; t.sites = townPlaces(t).map(q => ({ ...q, y: y + .3 }));
      made.push({ x: t.x, z: t.z, y: y - 2.5, r: 390, blend: 240 });
    }
    spots = made;
    for (const t of tiles.values()) freeTile(t); tiles.clear();
  };
  function townDraws(out, ox, oz) {
    if (!city || !ground) return;
    if (!townGround) townGround = buildTown();
    for (const t of TOWNS) {
      if (Math.hypot(plane.x - t.x, plane.z - t.z) > (app.lite() ? 2200 : 4500)) continue;
      const at = M.trans(t.x - ox, t.y, t.z - oz), lay = (mesh, color, n, extra) => out.push({ mesh, model: at, color, rough: .92, noShadow: true, lay: n, ...extra });
      lay(townGround.pave, [.85, .85, .85, 1], 3, { tex: ground.concrete }); lay(townGround.road, [.75, .75, .78, 1], 6, { tex: ground.asphalt }); lay(townGround.paint, [1, .75, .1, 1], 8, { emis: [.25, .18, 0] });
      for (const q of t.sites) { const k = q.scale, model = M.mul(M.mul(M.trans(q.x - ox, q.y, q.z - oz), M.rotY(q.turn)), [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]); for (const part of city[q.name]) out.push({ ...part, color: q.tint, model, noShadow: true }); }
    }
  }
  /* ---------- minimap: terrain, airports, towns, targets and other players, heading up; tap to zoom ---------- */
  let map = null, zoom = 0;
  const RANGE = [2800, 7000];
  function buildMap() {
    const el = document.createElement('button'), view = document.createElement('canvas'), land = document.createElement('canvas');
    el.id = 'fMap'; el.setAttribute('aria-label', 'Harita');
    el.style.cssText = 'position:absolute;left:12px;top:calc(74px + env(safe-area-inset-top,0px));width:148px;height:148px;padding:0;border-radius:50%;overflow:hidden;border:3px solid rgba(255,255,255,.85);box-shadow:0 4px 16px rgba(0,0,0,.45);background:#24445c;pointer-events:auto';
    view.width = view.height = 296; view.style.cssText = 'width:100%;height:100%;display:block'; land.width = land.height = 96;
    el.append(view); $('fhud').append(el);
    el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); zoom = 1 - zoom; map.key = ''; });
    return { g: view.getContext('2d'), land, key: '', last: 0, x: 0, z: 0, half: 1 };
  }
  function paintLand(m) {
    const g = m.land.getContext('2d'), n = m.land.width, img = g.createImageData(n, n), step = m.half * 2 / n;
    for (let j = 0; j < n; j++) { let west = height(m.x - m.half - step, m.z - m.half + j * step); for (let i = 0; i < n; i++) {
      const h = height(m.x - m.half + i * step, m.z - m.half + j * step), shade = clamp(1 + (h - west) / step * .9, .65, 1.3); west = h;
      const c = h < SEA + .5 ? [46, 110, 160] : h < 25 ? [96, 140, 76] : h < 80 ? [120, 138, 78] : h < 160 ? [140, 118, 88] : [222, 226, 232];
      img.data.set([c[0] * shade, c[1] * shade, c[2] * shade, 255], (j * n + i) * 4);
    } }
    g.putImageData(img, 0, 0);
  }
  function drawMap() {
    if (!map) map = buildMap();
    const now = performance.now(); if (now - map.last < (app.lite() ? 220 : 66)) return; map.last = now;
    const range = RANGE[zoom], key = `${mode}|${zoom}|${pads.length}|${spots.length}|${flats.length}`;
    if (key !== map.key || Math.hypot(plane.x - map.x, plane.z - map.z) > range * .25) { Object.assign(map, { key, x: plane.x, z: plane.z, half: range * 1.6 }); paintLand(map); }
    const g = map.g, C = 148, k = C / range, co = Math.cos(plane.yaw), sn = Math.sin(plane.yaw);
    /* world offset from the plane -> screen, nose pointing up */
    const pos = (x, z) => { const dx = x - plane.x, dz = z - plane.z; return [C + k * (-co * dx + sn * dz), C - k * (sn * dx + co * dz)]; };
    const world = () => g.setTransform(-k * co, -k * sn, k * sn, -k * co, C, C);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#24445c'; g.fillRect(0, 0, 296, 296);
    world(); g.drawImage(map.land, map.x - map.half - plane.x, map.z - map.half - plane.z, map.half * 2, map.half * 2);
    const box = (x, z, w, d, color) => { g.fillStyle = color; g.fillRect(x - w / 2 - plane.x, z - d / 2 - plane.z, w, d); };
    box(0, 400, 60, 1100, '#e9ecef'); /* starting airfield */
    if (pads.length) {
      for (const p of PORTS) { box(p.x, p.z, 1340, 3100, '#6b7078'); box(p.x + 457, p.z, 40, 2900, '#c9a227'); box(p.x + 640, p.z, 90, 3100, '#fff'); box(p.x, p.z - 700, 190, 470, '#d5dbe3'); }
      for (const a of [...PORTS, ...TOWNS]) { if (a.town) box(a.x, a.z, 544, 544, '#a8abb0'); for (const q of a.sites || []) if (q.name !== 'city') box(q.x, q.z, 55, 55, a.town ? '#3a3f4a' : '#c7a58a'); }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const dot = (x, z, color, r, edge) => {
      let [sx, sy] = pos(x, z); const d = Math.hypot(sx - C, sy - C); if (d > 132) { if (!edge) return; sx = C + (sx - C) * 132 / d; sy = C + (sy - C) * 132 / d; }
      g.fillStyle = color; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, r, 0, 6.2832); g.stroke(); g.fill();
    };
    g.textAlign = 'center'; g.font = 'bold 19px sans-serif'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#fff';
    if (pads.length) for (const a of [...PORTS, ...TOWNS]) { const [sx, sy] = pos(a.town ? a.x : a.x + 300, a.z); if (Math.hypot(sx - C, sy - C) < 118) { const t = (a.town ? '' : '✈ ') + a.name.replace(' Havalimanı', ''); g.strokeText(t, sx, sy); g.fillText(t, sx, sy); } }
    if (race && race.rings) race.rings.forEach((r, i) => { if (i >= race.next % race.rings.length) dot(r.x, r.z, i === race.next % race.rings.length ? '#ff5a1f' : '#ffd23f', i === race.next % race.rings.length ? 9 : 5, i === race.next % race.rings.length); });
    const goal = line && airTarget(); if (goal) dot(goal.x, goal.z, '#3dff8b', 9, true);
    const mp = app.mp(); if (mp && mp.race) for (const [id, pl] of mp.players) { const q = pl.states[pl.states.length - 1]; if (q && mp.race.ids.includes(id)) dot(q.x, q.z, '#ff3df0', 7, true); }
    g.save(); g.translate(C, C); g.fillStyle = '#fff'; g.strokeStyle = '#ff5a1f'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.closePath(); g.stroke(); g.fill(); g.restore();
    const [nx, ny] = [C + 128 * sn, C - 128 * co]; g.fillStyle = '#111'; g.beginPath(); g.arc(nx, ny, 13, 0, 6.2832); g.fill(); g.fillStyle = '#ff5a1f'; g.fillText('K', nx, ny + 7);
  }
  function airStart() {
    const y = SEA + 8; openPorts();
    const A = PORTS[0];
    line = { dest: 1 + Math.floor(Math.random() * 3), y, step: 'board', t: 0, comfort: 100, wp: [], pax: 280 + Math.floor(Math.random() * 90) };
    Object.assign(plane, { x: A.x + GATE[0], z: A.z + GATE[1], y, yaw: -Math.PI / 2, v: 0, ground: true });
    cam.yaw = plane.yaw; if (!port && !portAsked) loadPort();
  }
  const at = (p, x, z) => ({ x: p.x + x, z: p.z + z });
  function next(step, msg) { line.step = step; line.t = 0; if (msg) app.popup(msg); A.beep(880); }
  function airStep(dt, inp) {
    const s = line, P = plane, a = PORTS[0], b = PORTS[line.dest]; s.t += dt;
    const held = s.step === 'board' || s.step === 'push' || s.step === 'off';
    if (held) { P.v = 0; thr = 0; setThrottleUI(0); }
    const offRunway = s.step === 'takeoff' && P.ground && Math.abs(P.x - a.x - 640) > 35;
    if (!['takeoff', 'cruise', 'land'].includes(s.step)) { P.pitch = Math.min(P.pitch, 0); P.ground = true; P.y = s.y; P.vy = 0; }
    else if (offRunway) P.pitch = Math.min(P.pitch, 0);
    const taxiing = s.step === 'taxi' || s.step === 'park';
    if (taxiing && s.wp.length) follow(dt, inp);
    if (s.step === 'board') { if (s.t > 8) next('push', 'Kapılar kapandı, geri itiliyor'); }
    else if (s.step === 'push') {
      if (s.t < 6) P.x += 17 * dt; else P.yaw = -Math.PI / 2 + Math.min(1, (s.t - 6) / 3) * Math.PI;
      if (s.t > 9) { P.yaw = Math.PI / 2; path([at(a, 332, -200), at(a, 457, -200), at(a, 457, -1300), at(a, 640, -1300)]); next('taxi', 'Taksi izni verildi: gaz koluyla hızını ayarla'); }
    } else if (s.step === 'taxi') { if (!s.wp.length) next('takeoff', 'Piste hizalan ve tam gaz ver'); }
    else if (s.step === 'takeoff') { if (!P.ground && P.y > s.y + 40) next('cruise', `${b.name} yönüne uç`); }
    else if (s.step === 'cruise') { if (Math.hypot(b.x + 640 - P.x, b.z - 1350 - P.z) < 2600) next('land', 'Yaklaşma: hızı kes, halkalardan süzül'); }
    else if (s.step === 'land') {
      if (P.ground) {
        const onRunway = Math.abs(P.x - b.x - 640) < 40 && Math.abs(P.z - b.z) < 1650;
        if (!onRunway) s.comfort -= 15;
        s.wp = []; next('roll', onRunway ? 'Güzel! Frenle ve yavaşla' : 'Pist dışına indin');
      } else s.sink = P.vy;
    } else if (s.step === 'roll') {
      if (P.ground && P.v < 18) { const z = EXITS.find(v => v > P.z - b.z + 60) ?? 1500; path([{ x: P.x, z: P.z }, at(b, 640, z), at(b, 457, z), at(b, 457, GATE[1]), at(b, GATE[0], GATE[1])]); next('park', 'Kapıya taksi yap ve dur'); }
    } else if (s.step === 'park') { if (!s.wp.length) { P.v = 0; next('off', 'Yolcular iniyor'); } }
    else if (s.step === 'off' && s.t > 7 && !s.done) {
      s.done = true; const c = Math.max(0, Math.round(s.comfort)), coins = Math.round((600 + c * 8) * app.bonus('hangar'));
      save.coins += coins; persist(); app.result('Uçuş tamamlandı', [['Yolcu', String(s.pax)], ['Konfor', '%' + c], ['Jeton', '+' + app.fmt(coins)]]);
    }
    if (s.step === 'land' && !P.ground) s.sink = P.vy;
    if (s.step === 'roll' && s.sink < -2) { s.comfort -= Math.min(25, (-s.sink - 2) * 5); s.sink = 0; }
    if (!P.ground) s.comfort += Math.abs(P.roll) > .95 ? -dt * 1.5 : dt * .5;
    s.comfort = clamp(s.comfort, 20, 100);
  }
  /* taxi route: straight legs over pavement; the plane is held on the leg and steers itself unless you do */
  function path(points) { line.tv = 0; line.from = points[0]; line.wp = points.slice(1); }
  function follow(dt, inp) {
    const s = line, P = plane, a = s.from, b = s.wp[0], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
    const along = clamp((P.x - a.x) * ux + (P.z - a.z) * uz, 0, len), cx = a.x + ux * along, cz = a.z + uz * along, off = Math.hypot(P.x - cx, P.z - cz);
    if (off > 9) { P.x = cx + (P.x - cx) * 9 / off; P.z = cz + (P.z - cz) * 9 / off; }
    const left = len - along, last = s.wp.length === 1;
    /* the throttle chooses the taxi speed (up to about 80 km/h), the brake stops; steering stays automatic */
    const want = inp.brake ? 0 : thr * 22; s.tv = (s.tv || 0) + clamp(want - (s.tv || 0), -(inp.brake ? 12 : 6) * dt, 4 * dt);
    P.v = Math.min(s.tv, left < 60 ? 10 : 22);
    let tx = a.x + ux * Math.min(len, along + 25), tz = a.z + uz * Math.min(len, along + 25);
    if (Math.abs(inp.roll + inp.rudder) < .1) { const d = Math.atan2(tx - P.x, tz - P.z) - P.yaw; P.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 2.5) * clamp(P.v / 3, 0, 1); }
    if (left < (last ? 10 : 22)) { s.from = s.wp.shift(); A.beep(660); const n = s.wp[0]; if (n) P.yaw = Math.atan2(n.x - s.from.x, n.z - s.from.z); }
  }
  function airTarget() {
    const s = line, b = PORTS[line.dest];
    if (s.wp.length) return { ...s.wp[0], y: s.y };
    if (s.step === 'takeoff') return { x: plane.x, z: plane.z + 1000, y: s.y + 80 };
    if (s.step === 'cruise' || s.step === 'land') return { x: b.x + 640, z: b.z - 1350, y: s.y };
    return null;
  }
  function airText() {
    const s = line, name = { board: `Yolcular biniyor ${Math.min(s.pax, Math.round(s.pax * s.t / 8))}/${s.pax}`, push: 'Geri itme', taxi: 'Piste taksi', takeoff: 'Kalkış', cruise: 'Seyir', land: 'Yaklaşma ve iniş', roll: 'Frenle', park: 'Kapıya taksi', off: 'Yolcular iniyor' }[s.step];
    return `${name}  ·  konfor %${Math.max(0, Math.round(s.comfort))}`;
  }
  function airDraws(out, ox, oz, torus, crate) {
    const s = line, mat = (x, y, z, sx, sy, sz) => M.mul(M.trans(x - ox, y, z - oz), [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]);
    worldDraws(out, ox, oz);
    /* taxi guidance lamps and the next waypoint */
    let from = s.from; if (s.wp[0]) for (const w of s.wp.slice(0, 3)) { const d = Math.hypot(w.x - from.x, w.z - from.z); for (let k = 20; k < d; k += 22) out.push({ mesh: crate, model: mat(from.x + (w.x - from.x) * k / d, s.y + .15, from.z + (w.z - from.z) * k / d, .3, .12, .3), color: [1, .7, 0, 1], emis: [3, 2, 0], noShadow: true }); from = w; }
    if (s.wp[0]) out.push({ mesh: torus, model: M.mul(M.trans(s.wp[0].x - ox, s.y + 2, s.wp[0].z - oz), M.rotX(1.5708)), color: [1, .7, 0, 1], emis: [2, 1.4, 0], noShadow: true });
    if (s.step === 'cruise' || s.step === 'land') { const b = PORTS[line.dest]; for (let i = 1; i <= 5; i++) { const z = b.z - 1350 - i * 380; if (z > plane.z) out.push({ mesh: torus, model: mat(b.x + 640, s.y + i * 27, z, 2.4, 2.4, 2.4), color: [.1, 1, .4, 1], emis: [.2, 2, .6], noShadow: true }); } }
  }
  const timed = () => mode === 'race' || mode === 'cargo';
  let thr = 0;
  const lastStick = { x: 0, y: 0 };
  function input(dt) {
    const k = app.keys, key = c => k[c] ? 1 : 0;
    let roll = key('KeyD') + key('ArrowRight') - key('KeyA') - key('ArrowLeft') + lastStick.x;
    let pull = key('KeyS') + key('ArrowDown') - key('KeyW') - key('ArrowUp') + lastStick.y;
    let rudder = key('KeyE') - key('KeyQ'), brake = key('Space') || brakeHeld;
    thr += (Math.max(key('KeyR'), key('ShiftLeft'), key('ShiftRight')) - key('KeyF')) * dt * .7;
    const gp = navigator.getGamepads && [...navigator.getGamepads()].find(g => g);
    if (gp) { if (Math.abs(gp.axes[0]) > .12) roll = gp.axes[0]; if (Math.abs(gp.axes[1]) > .12) pull = gp.axes[1]; thr += ((gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0)) * dt * .7; brake = brake || gp.buttons[0]?.pressed; }
    thr = clamp(thr, 0, 1); setThrottleUI(thr);
    return { roll: clamp(roll, -1, 1), pull: clamp(pull, -1, 1), rudder, brake: brake ? 1 : 0, throttle: thr };
  }

  /* cargo: the crate keeps a little of the plane's speed, so dropping right above the circle hits it */
  function drop() {
    if (mode !== 'cargo' || !race || race.done || race.count > 0 || race.box) return;
    race.box = { x: plane.x, y: plane.y, z: plane.z, vx: Math.sin(plane.yaw) * plane.v, vz: Math.cos(plane.yaw) * plane.v, vy: 0 }; A.beep(520);
  }
  function fall(dt) {
    const b = race.box; if (!b) return;
    const k = Math.exp(-2.5 * dt); b.vx *= k; b.vz *= k; b.vy = Math.max(-45, b.vy - 25 * dt); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const r = race.rings[race.next], d = Math.hypot(b.x - r.x, b.z - r.z), ground = d <= 30 ? r.y : Math.max(height(b.x, b.z), SEA);
    if (b.y > ground) return;
    race.box = null;
    race.landed.push({ x: b.x, y: ground, z: b.z, turn: b.turn });
    if (d > 30) { A.hit(.3); app.popup('ISKALADIN', true); return; }
    const pts = 100 + Math.round((30 - d) / 30 * 100); race.pts += pts; race.next++; A.beep(880); app.popup(`+${pts} puan`);
    if (race.next === race.rings.length) finish(race.t);
  }
  /* cargo art: stencilled crate, striped parachute, bullseye pad (radius 30 = hit radius) */
  let art = null;
  function cargoArt() {
    if (art) return art;
    const tex = (s, fn) => { const c = document.createElement('canvas'); c.width = c.height = s; fn(c.getContext('2d')); return R.texture(c, true, false); };
    const wood = tex(256, x => {
      x.fillStyle = '#b9803f'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#8a5a28'; for (let y = 0; y < 256; y += 51) x.fillRect(0, y, 256, 4);
      x.strokeStyle = '#6b431c'; x.lineWidth = 26; x.strokeRect(13, 13, 230, 230); x.beginPath(); x.moveTo(26, 230); x.lineTo(230, 26); x.stroke();
      x.fillStyle = '#ff5a1f'; x.fillRect(36, 92, 184, 72); x.fillStyle = '#fff'; x.font = 'italic 900 42px Arial'; x.textAlign = 'center'; x.fillText('KARGO', 128, 143);
    });
    const pad = tex(512, x => {
      const disc = (r, c) => { x.fillStyle = c; x.beginPath(); x.arc(256, 256, r, 0, 6.2832); x.fill(); };
      disc(254, '#1b1c22'); disc(236, '#ff5a1f'); disc(186, '#f3f1ec'); disc(132, '#ff5a1f'); disc(78, '#f3f1ec'); disc(34, '#ffc53d');
      x.strokeStyle = '#1b1c22'; x.lineWidth = 10; for (const [a, b, c, d] of [[256, 4, 256, 120], [256, 392, 256, 508], [4, 256, 120, 256], [392, 256, 508, 256]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
    });
    const flat = new Geo(); flat.quad([-30, 0, 30], [30, 0, 30], [30, 0, -30], [-30, 0, -30], [0, 0, 1, 1], [0, 1, 0]);
    const red = new Geo(), white = new Geo(), rope = new Geo(), arrow = new Geo(), posts = new Geo(), lamps = new Geo();
    const P = (i, j) => { const a = i / 12 * 6.2832, b = j / 4 * 1.35; return [Math.cos(a) * Math.sin(b) * 7, 9 + Math.cos(b) * 3.5, Math.sin(a) * Math.sin(b) * 7]; };
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) (i % 2 ? red : white).quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
    for (let i = 0; i < 12; i += 3) { const [x, y, z] = P(i, 4); rope.quad([x, y, z], [x + .15, y, z], [.15, 4, 0], [0, 4, 0]); }
    for (let k = 0; k < 7; k++) arrow.box(0, k, 0, 1 + k * 1.3, 1, 1.2); arrow.box(0, 10, 0, 3, 6, 1.2);
    for (const [x, z] of [[-30, 0], [30, 0], [0, -30], [0, 30]]) { posts.box(x, 1, z, .8, 8, .8); lamps.box(x, 5.8, z, 2, 1.6, 2); }
    return art = { wood, pad, flat: flat.make(R), red: red.make(R), white: white.make(R), rope: rope.make(R), arrow: arrow.make(R), posts: posts.make(R), lamps: lamps.make(R) };
  }
  /* ready-made CC0 models (towns.bin): KayKit medieval pack and Kenney industrial kit */
  let towns = null, townsAsked = false;
  async function loadTowns() {
    townsAsked = true;
    try {
      const res = await fetch('towns.bin'); if (!res.ok) throw new Error(res.status);
      const buf = await res.arrayBuffer(), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
      const texs = await Promise.all(head.tex.map(async t => R.texture(await createImageBitmap(await (await fetch('data:image/png;base64,' + t)).blob()))));
      const meshes = {};
      for (const [k, m] of Object.entries(head.m)) {
        const d = new DataView(buf, base + m.v, m.nv * 14), v = new Float32Array(m.nv * 8);
        for (let i = 0; i < m.nv; i++) { const o = i * 14; for (let c = 0; c < 3; c++) { v[i * 8 + c] = d.getInt16(o + c * 2, true) / 16000; v[i * 8 + 3 + c] = d.getInt8(o + 6 + c) / 127; } v[i * 8 + 6] = d.getUint16(o + 10, true) / 65535; v[i * 8 + 7] = d.getUint16(o + 12, true) / 65535; }
        meshes[k] = { mesh: R.mesh(v, new Uint16Array(buf.slice(base + m.i, base + m.i + m.ni * 2))), tex: texs[m.t] };
      }
      towns = meshes;
    } catch (e) { townsAsked = false; app.popup('Binalar yüklenemedi', true); }
  }
  function cargoDraws(out, b, ox, oz) {
    if (mode !== 'cargo') return;
    const a = cargoArt(), add = (mesh, model, color, extra) => out.push({ mesh, model, color, rough: .8, noShadow: true, ...extra });
    const crate = (p, y) => add(b.crate, M.mul(M.trans(p.x - ox, y, p.z - oz), M.rotY(p.turn || 0)), [1, 1, 1, 1], { tex: a.wood, emis: [.12, .12, .12] });
    if (!towns && !townsAsked) loadTowns();
    if (towns) race.rings.forEach((r, i) => { for (const [k, x, z, w, turn] of LAYOUT[i % 3]) out.push({ ...towns[k], model: M.mul(M.mul(M.trans(r.x + x - ox, r.ground, r.z + z - oz), M.rotY(turn)), [w,0,0,0, 0,w,0,0, 0,0,w,0, 0,0,0,1]), rough: .85, noShadow: true }); });
    race.rings.forEach((r, i) => {
      if (i > race.next + 1) return;
      const at = M.trans(r.x - ox, r.y, r.z - oz);
      add(a.flat, at, [1, 1, 1, 1], { tex: a.pad, cut: .5, lay: 4, emis: i === race.next ? [.5, .5, .5] : [.1, .1, .1] });
      add(a.posts, at, [.05, .05, .06, 1]); add(a.lamps, at, [1, .6, .1, 1], { emis: Math.sin(time * 6) > 0 ? [5, 5, 5] : [.6, .6, .6] });
      if (i === race.next) add(a.arrow, M.mul(M.trans(r.x - ox, r.y + 22 + Math.sin(time * 3) * 3, r.z - oz), M.rotY(time * 1.5)), [1, .2, .01, 1], { emis: [1.5, 1.5, 1.5] });
    });
    for (const p of race.landed) crate(p, p.y);
    const f = race.box; if (!f) return;
    f.turn = time; crate(f, f.y);
    if (f.vy < -8) { const at = M.trans(f.x - ox, f.y, f.z - oz); add(a.red, at, [.8, .05, .02, 1]); add(a.white, at, [.85, .85, .82, 1]); add(a.rope, at, [.05, .05, .05, 1]); }
  }
  function obstacle() {
    if (hitBuilding()) return true;
    if (mode === 'cargo') for (let i = 0; i < race.rings.length; i++) for (const [k, x, z, w] of LAYOUT[i % 3]) { const r = race.rings[i]; if (Math.hypot(plane.x - r.x - x, plane.z - r.z - z) < w * .4 && plane.y < r.ground + (k === 'chimney' ? w * 2.5 : w * .8)) return true; }
    for (const b of BOXES) if (plane.x > b[0] - 4 && plane.x < b[1] + 4 && plane.z > b[2] - 3 && plane.z < b[3] + 3 && plane.y < b[4]) return true;
    for (const t of tiles.values()) {
      if (plane.x < t.x - 5 || plane.x > t.x + TILE + 5 || plane.z < t.z - 5 || plane.z > t.z + TILE + 5) continue;
      for (const [x, z, h, s] of t.list) if ((plane.x - x) ** 2 + (plane.z - z) ** 2 < (3 * s + 1) ** 2 && plane.y < h + 10 * s) return true;
    }
    return false;
  }
  function step(dt, inp) {
    const p = plane;
    p.throttle = inp.throttle;
    const sp = Math.sin(p.pitch);
    const jet = !app.mp() && { jet: [12.5, .0006, 139] /* 500 km/s */, f104: [17, .00055, 166.7] /* 600 km/s */, b747: [5.6, .00056, 100] }[mode === 'airline' ? 'b747' : save.sel.plane]; /* odalarda herkes eşit; [itki, sürtünme, düz uçuş azami hızı] */
      p.v += (p.throttle * (jet ? jet[0] : 6.2) - (jet ? jet[0] / (jet[2] * jet[2]) : .00115) * p.v * p.v - 7.5 * sp - (p.ground ? .7 + inp.brake * 9 : inp.brake * 2.5)) * dt;
    p.v = clamp(p.v, 0, jet ? jet[2] * 1.2 : 95); /* no hard wall: a dive goes a bit faster */
    const authority = clamp((p.v - 10) / 22, 0, 1);
    if (p.ground) {
      p.roll *= 1 - Math.min(1, dt * 8);
      p.yaw -= (inp.roll + inp.rudder) * dt * .7 * clamp(p.v / 9, 0, 1) * (p.v > 30 ? .5 : 1);
      p.pitch += ((p.v > STALL + 2 && inp.pull > .1 ? inp.pull * .2 : 0) - p.pitch) * Math.min(1, dt * 3);
      p.stall = false; p.vy = 0;
    } else {
      p.roll += inp.roll * 1.7 * authority * dt; p.pitch += inp.pull * .85 * authority * dt;
      /* gentle self levelling keeps it friendly on touch screens */
      if (Math.abs(inp.roll) < .05) p.roll *= 1 - Math.min(1, dt * .9);
      if (Math.abs(inp.pull) < .05) p.pitch *= 1 - Math.min(1, dt * .35);
      p.roll = clamp(p.roll, -1.25, 1.25); p.pitch = clamp(p.pitch, -1, .85);
      p.yaw -= (Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(p.v, 28) * 2.4 + inp.rudder * .35) * dt;
      p.stall = p.v < STALL;
      if (p.stall) p.pitch -= dt * .7 * (1 - p.v / STALL);
      p.vy = p.v * Math.sin(p.pitch) - clamp(1 - (p.v / STALL) ** 2, 0, 1) * 18;
    }
    const d = p.v * Math.cos(p.pitch) * dt;
    p.x += Math.sin(p.yaw) * d; p.z += Math.cos(p.yaw) * d; p.dist += d;
    const land = surf(p.x, p.z), floor = Math.max(land, SEA);
    if (p.ground) {
      const ahead = surf(p.x + Math.sin(p.yaw) * 5, p.z + Math.cos(p.yaw) * 5);
      if (p.pitch > .045 && p.v > STALL + 2) { p.ground = false; p.y += .3; }
      else if (land < SEA || (Math.abs(ahead - land) / 5 > .28 && p.v > 8) || floor < p.y - 2.5) { if (floor < p.y - 2.5) p.ground = false; else return 'crash'; }
      else p.y = floor;
    } else {
      p.y += p.vy * dt;
      if (p.y > 900) p.y = 900;
      if (p.y <= floor) {
        const slope = Math.hypot(surf(p.x + 6, p.z) - surf(p.x - 6, p.z), surf(p.x, p.z + 6) - surf(p.x, p.z - 6)) / 12;
        if (land < SEA || p.vy < -8 || Math.abs(p.roll) > .4 || p.pitch < -.22 || slope > .22) return 'crash';
        p.ground = true; p.y = floor; p.pitch = Math.max(0, p.pitch); app.popup('İniş yapıldı'); A.hit(.15);
      }
    }
    if (p.v > 6 && obstacle()) return 'crash';
    return null;
  }

  function reward(extra = 0) { const coins = Math.floor(plane.dist / 60) + extra; save.coins += coins; plane.dist = 0; persist(); return coins; }
  function finish(time) {
    if (race.done) return; race.done = true;
    const got = race.next, total = (mode === 'cargo' ? Math.round(race.pts * app.bonus('depot')) : got * 80) + (time ? 500 + Math.max(0, Math.round((240 - time) * 5)) : 0);
    let rec = false; const bk = mode === 'cargo' ? 'cargo' : 'air'; if (time && (!save.best[bk] || time < save.best[bk])) { save.best[bk] = time; rec = true; }
    const coins = reward(total);
    if (race.mp) app.mpFinish(time, got, coins);
    else app.result(rec ? 'Yeni rekor!' : mode === 'cargo' ? 'Kargolar teslim' : 'Parkur bitti', [['Süre', fmtT(time)], [mode === 'cargo' ? 'Paket' : 'Halka', `${got}/${race.rings.length}`], ['En iyi', fmtT(save.best[bk])], ['Jeton', '+' + app.fmt(coins)]]);
  }
  function crashed() {
    A.hit(1);
    if (race.mp || timed()) {
      /* back in the air at the last ring, or the runway before the first */
      const last = race.rings[race.next - 1];
      if (last) Object.assign(plane, { x: last.x, y: last.y + (mode === 'cargo' ? 80 : 0), z: last.z, yaw: Math.atan2(race.rings[race.next % race.rings.length].x - last.x, race.rings[race.next % race.rings.length].z - last.z), pitch: 0, roll: 0, v: 48, ground: false });
      else { const d = plane.dist; spawn(); plane.dist = d; thr = 0; }
      cam.yaw = plane.yaw; app.popup('ÇARPTIN', true); return;
    }
    plane.dead = true; const km = plane.dist / 1000, coins = reward();
    app.result('Düştün', [['Uçulan yol', km.toFixed(2) + ' km'], ['Jeton', '+' + app.fmt(coins)]]);
  }
  const fmtT = t => t ? `${t / 60 | 0}:${(t % 60).toFixed(1).padStart(4, '0')}` : '–';

  const key = c => app.keys[c];
  function update(dt, screen) {
    time += dt; plane.prop = (plane.prop + dt * (mode === 'show' ? 3 : 14 + plane.throttle * 45)) % 6.283;
    const live = !plane.dead && mode !== 'show' && (screen === 'fly' || (screen === 'fpause' && race.mp));
    if (live) {
      const inp = screen === 'fly' ? input(dt) : { roll: 0, pull: 0, rudder: 0, brake: 0, throttle: thr };
      if (race.count > 0) {
        const before = Math.ceil(race.count); race.count = (race.goAt - performance.now()) / 1000;
        if (Math.ceil(race.count) !== before) { A.beep(race.count > 0 ? 520 : 1040); app.popup(race.count > 0 ? String(Math.ceil(race.count)) : 'BAS!'); }
        inp.throttle = 0; inp.brake = 1;
      } else if (timed() && !race.done) race.t += dt;
      const ox = plane.x, oy = plane.y, oz = plane.z;
      let bad = null; for (let i = 0; i < 4 && !bad; i++) bad = step(dt / 4, inp);
      fall(dt); if (key('KeyB')) drop();
      if (app.wind() && !plane.ground) { plane.x += Math.sin(time * .3) * 9 * dt; plane.z += Math.cos(time * .21) * 5 * dt; }
      if (line && !bad) airStep(dt, inp);
      if (bad) crashed();
      else if (timed() && !race.done) {
        const r = race.rings[race.next], dx = plane.x - ox, dy = plane.y + 1.5 - oy - 1.5, dz = plane.z - oz, l = dx * dx + dy * dy + dz * dz;
        const k = l > 0 ? clamp(((r.x - ox) * dx + (r.y - oy - 1.5) * dy + (r.z - oz) * dz) / l, 0, 1) : 0;
        if (mode !== 'cargo' && Math.hypot(ox + dx * k - r.x, oy + 1.5 + dy * k - r.y, oz + dz * k - r.z) < 26) { race.next++; A.beep(880); app.popup(`${race.next}/${race.rings.length}`); if (race.next === race.rings.length) finish(race.t); }
      }
      stream(2); hud();
    } else stream(1);
    A.plane(mode === 'show' ? 0 : plane.throttle, plane.v, save.opt.sound && screen === 'fly');
  }

  /* ---------- drawing ---------- */
  function planeDraws(out, model, s) {
    const m3 = model || app.planeModel(); if (!m3) return;
    const root = M.mul(M.mul(M.mul(M.trans(s.x, s.y, s.z), M.rotY(s.yaw)), M.mul(M.trans(0, 1.4, 0), M.mul(M.rotX(-s.pitch), M.rotZ(s.roll)))), M.trans(0, -1.4, 0));
    const hub = m3.wheels[0];
    const sized = s.big ? M.mul(root, [s.big, 0, 0, 0, 0, s.big, 0, 0, 0, 0, s.big, 0, 0, 0, 0, 1]) : root;
    for (const p of m3.parts) {
      const spin = p.spin ? M.mul(M.mul(sized, M.trans(hub[0], hub[1], hub[2])), M.rotZ(s.prop)) : sized; /* prop vertices are hub-relative */
      out.push({ mesh: p.mesh, model: spin, tex: p.tex, mr: p.mr, color: p.mat.color, rough: p.mat.rough, metal: Math.min(p.mat.metal, .6), car: true });
    }
  }
  function render(screen) {
    const b = assets(), theme = G.THEMES[save.sel.map], ox = plane.x, oz = plane.z, out = [];
    const night = !!theme.night, pal = terrainPal[theme.ground];
    for (const t of tiles.values()) {
      const model = M.trans(t.x - ox, 0, t.z - oz);
      out.push({ mesh: t.mesh, model, tex: b.detail, terrain: true, rough: 1, noShadow: true });
      if (t.trees) out.push({ mesh: t.trees, model, tex: app.tex(theme.veg), cut: .5, foliage: true, rough: 1, color: theme.veg === 'cactus' ? [.5,.55,.45,1] : [1,1,1,1], noShadow: true });
    }
    out.push({ mesh: b.sea, model: M.trans(0, SEA, 0), color: [.015,.07,.11,1], rough: .12, metal: 0, wet: 1, car: true, noShadow: true });
    const at = M.trans(-ox, 0, -oz), solid = (mesh, color, extra) => out.push(Object.assign({ mesh, model: at, color, rough: .8 }, extra));
    solid(b.runway, [1,1,1,1], { tex: app.tex(theme.ground === 'snow' ? 'snowRoad' : 'road'), noShadow: true, lay: 4 }); solid(b.apron, [.6,.6,.62,1], { tex: app.tex('gravel'), noShadow: true, lay: 4 });
    solid(b.walls, [.55,.56,.58,1]); solid(b.roofs, [.22,.04,.03,1], { metal: .5, rough: .5 }); solid(b.glass, [.02,.07,.1,1], { metal: .8, rough: .15, emis: night ? [8,6,3] : [0,0,0] });
    solid(b.dark, [.05,.05,.06,1]); solid(b.sock, [.9,.18,.02,1]); solid(b.lights, [1,.75,.3,1], { emis: night ? [7,6,4] : [.5,.4,.2], noShadow: true });
    race.rings.forEach((r, i) => {
      if (mode === 'cargo' || i < race.next || i > race.next + 3) return;
      const next = i === race.next;
      out.push({ mesh: b.torus, model: M.mul(M.trans(r.x - ox, r.y, r.z - oz), M.rotY(r.h)), color: next ? [1,.22,.01,1] : [.8,.8,.82,1], emis: next ? [1.6,1.6,1.6] : [.25,.25,.25], rough: .4, noShadow: true });
    });
    cargoDraws(out, b, ox, oz);
    planeDraws(out, line ? app.modelOf('b747') : null, { big: line ? BIG : 0, x: 0, y: plane.y, z: 0, yaw: plane.yaw, pitch: plane.pitch, roll: plane.roll, prop: plane.prop });

    /* camera */
    const portrait = innerWidth < innerHeight; let eye, tgt, fov;
    if (mode === 'show' || plane.dead) {
      const a = time * .15 + .8, d = portrait ? 24 : 17;
      eye = [Math.sin(a) * d, plane.y + 4.5, Math.cos(a) * d];
      const off = portrait || mode !== 'show' ? 0 : -4;
      tgt = [Math.cos(a) * off, plane.y + (portrait && mode === 'show' ? -3 : 1.2), -Math.sin(a) * off]; fov = portrait ? 1 : .75;
    } else {
      cam.yaw += Math.atan2(Math.sin(plane.yaw - cam.yaw), Math.cos(plane.yaw - cam.yaw)) * .09; cam.pitch += (plane.pitch * .7 - cam.pitch) * .08;
      const d = [17, 30][camMode] * (portrait ? 1.25 : 1) * (line ? 2.6 : 1), lk = app.look(), pt = clamp(cam.pitch - lk.pitch, -1.2, 1.2), c = Math.cos(pt), f = [Math.sin(cam.yaw + lk.yaw) * c, Math.sin(pt), Math.cos(cam.yaw + lk.yaw) * c];
      eye = [-f[0] * d, plane.y + 2.5 - f[1] * d + d * .26, -f[2] * d];
      eye[1] = Math.max(eye[1], height(eye[0] + ox, eye[2] + oz) + 2, SEA + 2);
      tgt = [f[0] * 10, plane.y + 2.5 + f[1] * 10, f[2] * 10]; fov = portrait ? 1.2 : 1;
    }
    const view = M.look(eye, tgt), proj = M.persp(fov, R.gl.canvas.width / R.gl.canvas.height, pads.length ? 8 : 1.5, pads.length ? 12000 : 7000);
    if (line) airDraws(out, ox, oz, b.torus, b.crate); else if (pads.length) worldDraws(out, ox, oz);
    if (pads.length) townDraws(out, ox, oz);
    if (screen === 'fly') drawMap();
    remotes(out, ox, oz, M.mul(proj, view), screen);
    const weather = app.sky(theme), env = G.envOf(weather); env.uTime = time; env.uFog = weather.fog * .12 + .00012;
    const sm = [], right = [view[0], view[4], view[8]], up = [view[1], view[5], view[9]];
    R.frame({ env, draws: out, view, proj, cam: eye, shadowCenter: [0, plane.y, 0], lamps: new Float32Array(24), head: 0, headP: [0, 0, 0], headD: [0, 0, 1], glow: [0, 0, 0, 0], glowP: [0, 0, 0],
      terrain: { pal: new Float32Array(pal.flat()), sea: SEA, origin: [ox, oz] }, smoke: new Float32Array(sm), sparks: null, skids: null });
  }
  function remotes(out, ox, oz, vp, screen) {
    const mp = app.mp(); if (!mp) return;
    const now = performance.now(), racing = mp.race && mp.race.mode !== 'drift' && screen !== 'flymenu';
    for (const [id, pl] of mp.players) {
      const n = pl.states.length;
      if (!racing || !mp.race.ids.includes(id) || !n) { if (racing) pl.tag.hidden = true; continue; }
      const s = pl.states[n - 1], dt = Math.min(.4, (now - s.at) / 1000), tx = s.x + s.vx * dt, ty = s.y + s.vy * dt, tz = s.z + s.vz * dt;
      let q = pl.fpos; if (!q || Math.hypot(tx - q.x, tz - q.z) > 60) q = pl.fpos = { x: tx, y: ty, z: tz, yaw: s.yaw, pitch: s.delta, roll: s.slip, prop: 0 };
      q.x += (tx - q.x) * .2; q.y += (ty - q.y) * .2; q.z += (tz - q.z) * .2; q.yaw += Math.atan2(Math.sin(s.yaw - q.yaw), Math.cos(s.yaw - q.yaw)) * .2; q.pitch += (s.delta - q.pitch) * .2; q.roll += (s.slip - q.roll) * .2; q.prop += .9;
      const x = q.x - ox, z = q.z - oz;
      planeDraws(out, app.modelOf(pl.plane), { x, y: q.y, z, yaw: q.yaw, pitch: q.pitch, roll: q.roll, prop: q.prop });
      const y = q.y + 4, w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      pl.tag.hidden = w <= 0;
      if (w > 0) { pl.tag.style.left = ((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w * .5 + .5) * 100 + '%'; pl.tag.style.top = (.5 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w * .5) * 100 + '%'; }
    }
  }

  /* ---------- HUD and touch controls ---------- */
  const cache = {};
  const txt = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
  function hud() {
    const p = plane;
    txt('fSpeed', String(Math.round(p.v * 3.6))); txt('fAlt', String(Math.max(0, Math.round(p.y - Math.max(surf(p.x, p.z), SEA)))));
    $('fStall').hidden = !p.stall;
    const r = line ? airTarget() : timed() && !race.done ? race.rings[race.next] : null;
    $('fArrow').hidden = !r;
    if (r) {
      const bearing = Math.atan2(r.x - p.x, r.z - p.z), rel = Math.atan2(Math.sin(bearing - p.yaw), Math.cos(bearing - p.yaw)), dy = Math.round(r.y - p.y - 1.5);
      $('fPointer').style.transform = `rotate(${-rel}rad)`;
      txt('fTarget', `${mode === 'cargo' ? SITES[race.next % 3] + ' · ' : ''}${Math.round(Math.hypot(r.x - p.x, r.z - p.z))} m · ${dy > 8 ? '↑ ' + dy + ' m yukarıda' : dy < -8 ? '↓ ' + -dy + ' m aşağıda' : 'aynı yükseklikte'}`);
    }
    txt('fTitle', line ? airText() : timed() ? `${fmtT(race.t || .001)}  ·  ${mode === 'cargo' ? 'Paket' : 'Halka'} ${race.next}/${race.rings.length}${mode === 'cargo' ? `  ·  ${race.pts} puan` : ''}` : race.mp ? 'Serbest uçuş' : `Serbest uçuş · ${(p.dist / 1000).toFixed(1)} km`);
    const mp = app.mp();
    txt('fBoard', mp && race.mp ? [...mp.players.values()].filter((q, i) => true).map(q => `${q.name}  ${timed() ? (q.final != null ? 'bitirdi' : q.score + '/' + race.rings.length) : ''}`).join('\n') : '');
  }
  const stick = $('stick'), knob = $('knob'), bar = $('throttle');
  let stickId = null, origin = null, thrId = null, brakeHeld = 0;
  function setThrottleUI(v) { $('thrFill').style.height = v * 100 + '%'; }
  const setThr = e => { const r = bar.getBoundingClientRect(); thr = clamp((r.bottom - e.clientY) / r.height, 0, 1); setThrottleUI(thr); };
  $('fhud').addEventListener('pointerdown', e => {
    if (e.looking || e.target.closest('.hudbtn')) return; e.preventDefault();
    if (e.target.closest('#fDrop')) drop();
    else if (e.target.closest('#throttle')) { thrId = e.pointerId; setThr(e); }
    else if (e.target.closest('#fBrake')) { brakeHeld = e.pointerId || 1; $('fBrake').classList.add('on'); }
    else if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .6 && stickId === null) {
      stickId = e.pointerId; origin = [e.clientX, e.clientY]; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.hidden = false; knob.style.transform = '';
    }
  });
  addEventListener('pointermove', e => {
    if (e.pointerId === thrId) setThr(e);
    if (e.pointerId !== stickId) return;
    const lim = 55, dx = clamp(e.clientX - origin[0], -lim, lim), dy = clamp(e.clientY - origin[1], -lim, lim);
    lastStick.x = dx / lim; lastStick.y = dy / lim; knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const lift = e => {
    if (e.pointerId === thrId) thrId = null;
    if (e.pointerId === stickId) { stickId = null; lastStick.x = lastStick.y = 0; stick.hidden = true; }
    if ((e.pointerId || 1) === brakeHeld) { brakeHeld = 0; $('fBrake').classList.remove('on'); }
  };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

  return {
    start, show, update, render, finish, RINGS,
    cycleCam() { camMode = (camMode + 1) % 2; },
    release() { lastStick.x = lastStick.y = 0; stickId = thrId = null; brakeHeld = 0; stick.hidden = true; },
    state() { const p = plane, c = Math.cos(p.pitch); return { x: p.x, y: p.y, z: p.z, a: p.yaw, vx: Math.sin(p.yaw) * p.v * c, vz: Math.cos(p.yaw) * p.v * c, vy: p.ground ? 0 : p.vy, d: p.pitch, k: p.roll, p: race.next }; },
    get plane() { return plane; }, get race() { return race; }, height
  };
}
G.Flight = Flight;
})(window);
