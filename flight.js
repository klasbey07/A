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
function height(x, z) {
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
    built = { detail: R.texture(detail, false), runway, apron, sea, walls: walls.make(R), roofs: roofs.make(R), glass: glass.make(R), lights: lights.make(R), dark: dark.make(R), sock: sock.make(R), torus: torus.make(R), tree: crossGeo(6, 11, 2) };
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
    mode = o.mode; spawn(o.slot);
    race = { mp: !!o.mp, rings: mode === 'race' ? course(o.seed) : [], next: 0, t: 0, count: mode === 'race' ? 3 : 0, goAt: performance.now() + 3000, done: false };
    stream(999); lastStick.x = lastStick.y = 0; thr = 0; setThrottleUI(0);
    if (mode === 'free') app.popup('Gazı aç ve kalk');
  }
  function show() { mode = 'show'; spawn(); race = { rings: [], next: 0 }; stream(999); }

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

  function obstacle() {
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
    p.v += (p.throttle * 6.2 - .00115 * p.v * p.v - 7.5 * sp - (p.ground ? .7 + inp.brake * 9 : inp.brake * 2.5)) * dt;
    p.v = clamp(p.v, 0, 95);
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
    const land = height(p.x, p.z), floor = Math.max(land, SEA);
    if (p.ground) {
      const ahead = height(p.x + Math.sin(p.yaw) * 5, p.z + Math.cos(p.yaw) * 5);
      if (p.pitch > .045 && p.v > STALL + 2) { p.ground = false; p.y += .3; }
      else if (land < SEA || (Math.abs(ahead - land) / 5 > .28 && p.v > 8) || floor < p.y - 2.5) { if (floor < p.y - 2.5) p.ground = false; else return 'crash'; }
      else p.y = floor;
    } else {
      p.y += p.vy * dt;
      if (p.y > 900) p.y = 900;
      if (p.y <= floor) {
        const slope = Math.hypot(height(p.x + 6, p.z) - height(p.x - 6, p.z), height(p.x, p.z + 6) - height(p.x, p.z - 6)) / 12;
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
    const got = race.next, total = got * 80 + (time ? 500 + Math.max(0, Math.round((240 - time) * 5)) : 0);
    let rec = false; if (time && (!save.best.air || time < save.best.air)) { save.best.air = time; rec = true; }
    const coins = reward(total);
    if (race.mp) app.mpFinish(time, got, coins);
    else app.result(rec ? 'Yeni rekor!' : 'Parkur bitti', [['Süre', fmtT(time)], ['Halka', `${got}/${RINGS}`], ['En iyi', fmtT(save.best.air)], ['Jeton', '+' + app.fmt(coins)]]);
  }
  function crashed() {
    A.hit(1);
    if (race.mp || mode === 'race') {
      /* back in the air at the last ring, or the runway before the first */
      const last = race.rings[race.next - 1];
      if (last) Object.assign(plane, { x: last.x, y: last.y, z: last.z, yaw: Math.atan2(race.rings[race.next % RINGS].x - last.x, race.rings[race.next % RINGS].z - last.z), pitch: 0, roll: 0, v: 48, ground: false });
      else { const d = plane.dist; spawn(); plane.dist = d; thr = 0; }
      cam.yaw = plane.yaw; app.popup('ÇARPTIN', true); return;
    }
    plane.dead = true; const km = plane.dist / 1000, coins = reward();
    app.result('Düştün', [['Uçulan yol', km.toFixed(2) + ' km'], ['Jeton', '+' + app.fmt(coins)]]);
  }
  const fmtT = t => t ? `${t / 60 | 0}:${(t % 60).toFixed(1).padStart(4, '0')}` : '–';

  function update(dt, screen) {
    time += dt; plane.prop = (plane.prop + dt * (mode === 'show' ? 3 : 14 + plane.throttle * 45)) % 6.283;
    const live = !plane.dead && mode !== 'show' && (screen === 'fly' || (screen === 'fpause' && race.mp));
    if (live) {
      const inp = screen === 'fly' ? input(dt) : { roll: 0, pull: 0, rudder: 0, brake: 0, throttle: thr };
      if (race.count > 0) {
        const before = Math.ceil(race.count); race.count = (race.goAt - performance.now()) / 1000;
        if (Math.ceil(race.count) !== before) { A.beep(race.count > 0 ? 520 : 1040); app.popup(race.count > 0 ? String(Math.ceil(race.count)) : 'BAS!'); }
        inp.throttle = 0; inp.brake = 1;
      } else if (mode === 'race' && !race.done) race.t += dt;
      const ox = plane.x, oy = plane.y, oz = plane.z;
      let bad = null; for (let i = 0; i < 4 && !bad; i++) bad = step(dt / 4, inp);
      if (bad) crashed();
      else if (mode === 'race' && !race.done) {
        const r = race.rings[race.next], dx = plane.x - ox, dy = plane.y + 1.5 - oy - 1.5, dz = plane.z - oz, l = dx * dx + dy * dy + dz * dz;
        const k = l > 0 ? clamp(((r.x - ox) * dx + (r.y - oy - 1.5) * dy + (r.z - oz) * dz) / l, 0, 1) : 0;
        if (Math.hypot(ox + dx * k - r.x, oy + 1.5 + dy * k - r.y, oz + dz * k - r.z) < 26) { race.next++; A.beep(880); app.popup(`${race.next}/${RINGS}`); if (race.next === RINGS) finish(race.t); }
      }
      stream(2); hud();
    } else stream(1);
    A.plane(mode === 'show' ? 0 : plane.throttle, plane.v, save.opt.sound && screen === 'fly');
  }

  /* ---------- drawing ---------- */
  function planeDraws(out, model, s) {
    const m3 = app.planeModel(); if (!m3) return;
    const root = M.mul(M.mul(M.mul(M.trans(s.x, s.y, s.z), M.rotY(s.yaw)), M.mul(M.trans(0, 1.4, 0), M.mul(M.rotX(-s.pitch), M.rotZ(s.roll)))), M.trans(0, -1.4, 0));
    const hub = m3.wheels[0];
    for (const p of m3.parts) {
      const spin = p.spin ? M.mul(M.mul(root, M.trans(hub[0], hub[1], hub[2])), M.mul(M.rotZ(s.prop), M.trans(-hub[0], -hub[1], -hub[2]))) : root;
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
    solid(b.runway, [1,1,1,1], { tex: app.tex(theme.ground === 'snow' ? 'snowRoad' : 'road'), noShadow: true }); solid(b.apron, [.6,.6,.62,1], { tex: app.tex('gravel'), noShadow: true });
    solid(b.walls, [.55,.56,.58,1]); solid(b.roofs, [.22,.04,.03,1], { metal: .5, rough: .5 }); solid(b.glass, [.02,.07,.1,1], { metal: .8, rough: .15, emis: night ? [8,6,3] : [0,0,0] });
    solid(b.dark, [.05,.05,.06,1]); solid(b.sock, [.9,.18,.02,1]); solid(b.lights, [1,.75,.3,1], { emis: night ? [7,6,4] : [.5,.4,.2], noShadow: true });
    race.rings.forEach((r, i) => {
      if (i < race.next || i > race.next + 3) return;
      const next = i === race.next;
      out.push({ mesh: b.torus, model: M.mul(M.trans(r.x - ox, r.y, r.z - oz), M.rotY(r.h)), color: next ? [1,.22,.01,1] : [.8,.8,.82,1], emis: next ? [1.6,1.6,1.6] : [.25,.25,.25], rough: .4, noShadow: true });
    });
    planeDraws(out, null, { x: 0, y: plane.y, z: 0, yaw: plane.yaw, pitch: plane.pitch, roll: plane.roll, prop: plane.prop });

    /* camera */
    const portrait = innerWidth < innerHeight; let eye, tgt, fov;
    if (mode === 'show' || plane.dead) {
      const a = time * .15 + .8, d = portrait ? 24 : 17;
      eye = [Math.sin(a) * d, plane.y + 4.5, Math.cos(a) * d];
      const off = portrait || mode !== 'show' ? 0 : -4;
      tgt = [Math.cos(a) * off, plane.y + (portrait && mode === 'show' ? -3 : 1.2), -Math.sin(a) * off]; fov = portrait ? 1 : .75;
    } else {
      cam.yaw += Math.atan2(Math.sin(plane.yaw - cam.yaw), Math.cos(plane.yaw - cam.yaw)) * .09; cam.pitch += (plane.pitch * .7 - cam.pitch) * .08;
      const d = [17, 30][camMode] * (portrait ? 1.25 : 1), c = Math.cos(cam.pitch), f = [Math.sin(cam.yaw) * c, Math.sin(cam.pitch), Math.cos(cam.yaw) * c];
      eye = [-f[0] * d, plane.y + 2.5 - f[1] * d + d * .26, -f[2] * d];
      eye[1] = Math.max(eye[1], height(eye[0] + ox, eye[2] + oz) + 2, SEA + 2);
      tgt = [f[0] * 10, plane.y + 2.5 + f[1] * 10, f[2] * 10]; fov = portrait ? 1.2 : 1;
    }
    const view = M.look(eye, tgt), proj = M.persp(fov, R.gl.canvas.width / R.gl.canvas.height, 1.5, 7000);
    remotes(out, ox, oz, M.mul(proj, view), screen);
    const env = G.envOf(theme); env.uTime = time; env.uFog = theme.fog * .12 + .00012;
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
      planeDraws(out, null, { x, y: q.y, z, yaw: q.yaw, pitch: q.pitch, roll: q.roll, prop: q.prop });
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
    txt('fSpeed', String(Math.round(p.v * 3.6))); txt('fAlt', String(Math.max(0, Math.round(p.y - Math.max(height(p.x, p.z), SEA)))));
    $('fStall').hidden = !p.stall;
    const r = mode === 'race' && !race.done ? race.rings[race.next] : null;
    $('fArrow').hidden = !r;
    if (r) {
      const bearing = Math.atan2(r.x - p.x, r.z - p.z), rel = Math.atan2(Math.sin(bearing - p.yaw), Math.cos(bearing - p.yaw)), dy = Math.round(r.y - p.y - 1.5);
      $('fPointer').style.transform = `rotate(${-rel}rad)`;
      txt('fTarget', `${Math.round(Math.hypot(r.x - p.x, r.z - p.z))} m · ${dy > 8 ? '↑ ' + dy + ' m yukarıda' : dy < -8 ? '↓ ' + -dy + ' m aşağıda' : 'aynı yükseklikte'}`);
    }
    txt('fTitle', mode === 'race' ? `${fmtT(race.t || .001)}  ·  Halka ${race.next}/${RINGS}` : race.mp ? 'Serbest uçuş' : `Serbest uçuş · ${(p.dist / 1000).toFixed(1)} km`);
    const mp = app.mp();
    txt('fBoard', mp && race.mp ? [...mp.players.values()].filter((q, i) => true).map(q => `${q.name}  ${mode === 'race' ? (q.final != null ? 'bitirdi' : q.score + '/' + RINGS) : ''}`).join('\n') : '');
  }
  const stick = $('stick'), knob = $('knob'), bar = $('throttle');
  let stickId = null, origin = null, thrId = null, brakeHeld = 0;
  function setThrottleUI(v) { $('thrFill').style.height = v * 100 + '%'; }
  const setThr = e => { const r = bar.getBoundingClientRect(); thr = clamp((r.bottom - e.clientY) / r.height, 0, 1); setThrottleUI(thr); };
  $('fhud').addEventListener('pointerdown', e => {
    if (e.target.closest('.hudbtn')) return; e.preventDefault();
    if (e.target.closest('#throttle')) { thrId = e.pointerId; setThr(e); }
    else if (e.target.closest('#fBrake')) { brakeHeld = e.pointerId || 1; $('fBrake').classList.add('on'); }
    else if (e.clientX < innerWidth * .6 && stickId === null) {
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
