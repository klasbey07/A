(function () {
'use strict';
const { M, Renderer } = GFX, S = Sim, A = Audio3;
const $ = id => document.getElementById(id);
const clamp = S.clamp, fmt = n => Math.round(n).toLocaleString('tr-TR');

/* ---------- save ---------- */
const KEY = 'sonsuzViraj.v1';
const DEF = { coins: 500, up: { engine: 0, turbo: 0, tyres: 0, steering: 0, chassis: 0 }, own: { plane: ['cessna'], car: ['challenger'], paint: ['lime'], rim: ['stock'], smoke: ['white'], glow: ['none'], map: ['sunset'] },
  sel: { plane: 'cessna', car: 'challenger', paint: 'lime', rim: 'stock', smoke: 'white', glow: 'none', map: 'sunset' }, best: { score: 0, dist: 0, drift: 0 }, daily: null,
  opt: { quality: 'auto', sound: true, assist: 'mid', steer: 'buttons', autoGas: false, cam: 0 }, gasManual: false };
let save = JSON.parse(JSON.stringify(DEF));
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) { for (const k in d) if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && save[k]) Object.assign(save[k], d[k]); else save[k] = d[k]; } } catch (e) {}
let pv = null, tow = null, towMode = false, daily = false, lastScore = 0; /* market preview, tow job */
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(pv ? { ...save, sel: { ...save.sel, [pv.cat]: pv.old } } : save)); } catch (e) {} };
const touch = matchMedia('(pointer: coarse)').matches;
/* gas is manual by default; also switches over players saved with the old automatic default */
if (!save.gasManual) { save.opt.autoGas = false; save.gasManual = true; persist(); }

/* ---------- catalogue ---------- */
const CARS = {
  challenger: { name: 'Canavar V8', file: 'car.bin', bytes: 3086441, price: 0, sub: 'Dengeli ve güçlü', tune: {} },
  mustang: { name: 'Yılan R', file: 'mustang.bin', bytes: 4876889, price: 1500, sub: 'Hafif, arkası oynak', tune: { mass: .9, power: .88, force: .95, gripR: .94 } },
  supra: { name: 'Gece Şahini', file: 'supra.bin', bytes: 6800491, price: 4500, sub: 'Çevik, geniş açılı', tune: { mass: .87, power: .92, gripF: 1.07, gripR: 1.03, lock: 1.08 } },
  gto: { name: 'Klasik Kaslı ’65', file: 'gto.bin', bytes: 603841, price: 3000, sub: 'Ağır, güçlü, arkası kayar', tune: { mass: 1.05, power: 1.03, gripR: .93 } },
  yildirim: { name: 'Yıldırım GT', file: 'gt2000.bin', bytes: 3274250, price: 8000, sub: 'En hızlısı, yola yapışık', tune: { mass: .95, power: 1.08, force: 1.05, gripF: 1.08, gripR: 1.05 } }
};
const UPGRADES = [['engine', 'Motor', 'Yüksek hızda daha fazla güç'], ['turbo', 'Süperşarj', 'Daha sert hızlanma, daha kolay patinaj'], ['tyres', 'Lastik', 'Yol tutuşu ve viraj hızı'], ['steering', 'Açı kiti', 'Daha büyük direksiyon açısı'], ['chassis', 'Şasi', 'Daha sert darbelere dayanır']];
const COST = [800, 1600, 3000, 5000, 8000];
const lin = hex => [0, 2, 4].map(i => Math.pow(parseInt(hex.substr(i, 2), 16) / 255, 2.2));
const PLANE = { file: 'cessna.bin', bytes: 1871666 };
const PLANES = { cessna: PLANE, jet: { file: 'jet.bin', bytes: 1248208 }, f104: { file: 'f104.bin', bytes: 1797514 }, b747: { file: 'b747.bin', bytes: 495192 } };
const SHOP = {
  plane: { title: 'Uçaklar', items: [['cessna', 'Pervaneli Klasik', null, 0, 'Sakin ve kolay'], ['jet', 'Hayalet Jet', null, 3000, 'Uçak modları için savaş jeti'], ['f104', 'Ok Jet', null, 5000, 'En hızlısı, ince kanatlı'], ['b747', 'Jumbo Jet', null, 6500, 'Dev yolcu uçağı, ağır ve sakin']] },
  car: { title: 'Arabalar', items: Object.entries(CARS).map(([k, c]) => [k, c.name, null, c.price, c.sub]) },
  paint: { title: 'Boya', items: [['stock','Fabrika',null,0],['lime','Zehir Yeşili','87e000',0],['red','Kor Kırmızı','b30f12',600],['black','Gece Siyahı','0b0b0d',600],['white','İnci Beyazı','e9e9e6',800],['orange','Lav Turuncu','f25c05',1000],['blue','Kobalt','0b3fbf',1000],['purple','Menekşe','4b148c',1500],['yellow','Yarış Sarısı','f2c200',1500],['silver','Sıvı Gümüş','9aa0a8',2500],['gold','Altın','b8862b',4000]] },
  rim: { title: 'Jant', items: [['stock','Orijinal',null,0],['gold','Altın','c99a3b',900],['red','Kırmızı','c0161b',900],['white','Beyaz','dddddd',900],['cyan','Buz Mavisi','19c3e6',1600]] },
  smoke: { title: 'Lastik dumanı', items: [['white','Beyaz','dfe1e4',0],['red','Kırmızı','e0323a',1200],['blue','Mavi','2f7de8',1200],['pink','Pembe','f04fb0',1200],['green','Yeşil','5fd33f',1200],['black','Kara','1c1c20',2000]] },
  glow: { title: 'Alt neon', items: [['none','Yok',null,0],['cyan','Turkuaz','19e6ff',1400],['magenta','Macenta','ff2bd1',1400],['green','Yeşil','4dff5a',1400],['orange','Turuncu','ff7a1a',1400]] },
  map: { title: 'Haritalar', items: Object.entries(THEMES).map(([k, t]) => [k, t.name, null, t.price, t.sub]) }
};
const item = (cat, id) => SHOP[cat].items.find(i => i[0] === id) || SHOP[cat].items[0];
const MISSIONS = [
  { id: 'score', t: n => `Tek turda ${fmt(n)} puan yap`, n: [5000, 20000, 60000], r: [500, 1200, 2500] },
  { id: 'dist', t: n => `Tek turda ${fmt(n)} metre git`, n: [800, 2500, 6000], r: [400, 1000, 2200] },
  { id: 'drift', t: n => `${n} saniye kesintisiz drift yap`, n: [4, 9, 18], r: [500, 1100, 2400] },
  { id: 'kicks', t: n => `Tek turda ${n} kez debriyaj tekmesi at`, n: [5, 12, 25], r: [300, 700, 1500] },
  { id: 'near', t: n => `Tek turda bariyer dibinde ${n} saniye kay`, n: [2, 6, 14], r: [700, 1400, 3000] },
  { id: 'dist', sum: true, t: n => `Bugün toplam ${fmt(n)} metre yol yap`, n: [3000, 8000, 20000], r: [600, 1300, 2600] },
  { id: 'score', sum: true, t: n => `Bugün toplam ${fmt(n)} puan topla`, n: [15000, 60000, 150000], r: [700, 1500, 3000] },
  { id: 'runs', sum: true, t: n => `Bugün ${n} tur sür`, n: [3, 6, 12], r: [300, 600, 1200] }
];
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
/* three missions per local calendar day, one per difficulty; the same day always gives the same set */
function missions() {
  const day = today();
  if (!save.daily || save.daily.day !== day) {
    const r = S.rng(day * 2654435761), pool = MISSIONS.map((_, i) => i), list = [];
    for (let i = 0; i < 12; i++) r();
    for (let tier = 0; tier < 3; tier++) { const m = pool.splice(r() * pool.length | 0, 1)[0]; list.push({ m, tier, best: 0, done: false, claimed: false }); }
    save.daily = { day, list }; persist();
  }
  return save.daily.list;
}
const untilMidnight = () => { const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), min = Math.max(1, Math.ceil((m - n) / 60000)); return `${min / 60 | 0} sa ${min % 60} dk`; };

/* ---------- renderer and assets ---------- */
let R, world, track, car, score;
const models = {}, loading = {};
let flight;
const FLY = ['flymenu', 'fly', 'fpause', 'fcrash', 'fresults'];
/* loads a car once and caches it */
function getModel(id, onProgress) {
  if (!loading[id]) loading[id] = loadCar(PLANES[id] || CARS[id], onProgress).then(m => models[id] = m).catch(e => { delete loading[id]; throw e; });
  return loading[id];
}
const carId = () => models[save.sel.car] ? save.sel.car : 'challenger';
const myModel = () => models[carId()];
const canvas = $('gl');
function fail(msg) { $('loadText').textContent = msg; $('loading').classList.add('error'); }

async function loadCar(info, onProgress) {
  const res = await fetch(info.file); if (!res.ok) throw new Error(info.file + ' yüklenemedi (' + res.status + ')');
  const total = info.bytes, reader = res.body && res.body.getReader(); let buf;
  if (reader) { const parts = []; let n = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onProgress && onProgress(Math.min(1, n / total)); } const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } buf = all.buffer; }
  else buf = await res.arrayBuffer();
  if (new Uint8Array(buf, 0, 2)[0] === 0x1f) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x32524143) throw new Error(info.file + ' bozuk');
  const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), base = 8 + hl;
  let rear = 0; /* rearmost body point at plate height */
  for (const p of head.parts) if (p.w < 0) for (let i = 0; i < p.nv; i++) { const o = base + p.v + i * 24, x = dv.getFloat32(o, true), y = dv.getFloat32(o + 4, true), z = dv.getFloat32(o + 8, true); if (Math.abs(x) < .3 && y > .6 && y < .76 && z < rear) rear = z; }
  info.rear = rear;
  const linearUse = new Set(); head.mats.forEach(m => { if (m.nrm != null) linearUse.add(m.nrm); if (m.mr != null) linearUse.add(m.mr); });
  const texs = await Promise.all(head.texs.map(async (t, i) => R.texture(await createImageBitmap(new Blob([new Uint8Array(buf, base + t.off, t.len)], { type: t.mime }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), !linearUse.has(i))));
  const parts = head.parts.map(p => {
    const m = head.mats[p.m];
    return { w: p.w, spin: p.spin, mat: m, mesh: R.mesh(new Uint8Array(buf, base + p.v, p.nv * 24), new Uint32Array(buf, base + p.i, p.ni)),
      tex: m.base != null ? texs[m.base] : null, nrm: m.nrm != null ? texs[m.nrm] : null, emisTex: m.emis != null ? texs[m.emis] : null, mr: m.mr != null ? texs[m.mr] : null };
  });
  return { parts, wheels: head.wheels };
}

const plates = new Map();
function plateDraw(out, body, raw, id) {
  const text = String(raw || '').trim().slice(0, 10), rear = CARS[id]?.rear; if (!text || !rear) return;
  let plate = plates.get(text);
  if (!plate) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#111'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 58); x.fillStyle = '#111'; x.font = '900 40px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 35, 232);
    const g = new Geo(); g.quad([.3, -.075, 0], [-.3, -.075, 0], [-.3, .075, 0], [.3, .075, 0], [0, 1, 1, 0], [0, 0, -1]);
    plate = { mesh: g.make(R), tex: R.texture(c, true, false) };
    plates.set(text, plate);
  }
  out.push({ mesh: plate.mesh, tex: plate.tex, model: M.mul(body, M.trans(0, .68, rear - .03)), color: [1, 1, 1, 1], emis: [.3, .3, .3], rough: .6 });
}
function carDraws(out, pos, st) {
  const paintId = st.paint || save.sel.paint, paintHex = item('paint', paintId)[2], paint = paintHex && lin(paintHex), rim = item('rim', st.rim || save.sel.rim)[2];
  const root = M.mul(M.trans(pos[0], st.y || 0, pos[1]), M.rotY(st.yaw));
  const body = M.mul(M.mul(root, M.trans(0, .55, 0)), M.mul(M.mul(M.rotX(st.pitch), M.rotZ(st.roll)), M.trans(0, -.55, 0)));
  const car3d = models[st.car] || myModel();
  plateDraw(out, body, st.car ? st.plate : save.plate, st.car || carId());
  for (const p of car3d.parts) {
    let model = body;
    if (p.w >= 0) { const w = car3d.wheels[p.w]; model = M.mul(root, M.trans(w[0], w[1], w[2])); if (p.w < 2) model = M.mul(model, M.rotY(st.delta)); if (p.spin) model = M.mul(model, M.rotX(st.spin[p.w < 2 ? 0 : 1])); }
    const m = p.mat, isPaint = paint && m.paint, isRim = rim && m.rim;
    let color = m.color, rough = m.rough, metal = m.metal, clear = m.clear, emis = null;
    if (isPaint) { color = [...paint, 1]; const metallic = paintId === 'silver' || paintId === 'gold'; metal = metallic ? .85 : .25; rough = metallic ? .28 : .22; clear = 1; }
    if (p.emisTex) { const k = st.brake && /Light[A-Z]_/.test(m.name) ? 5 : /Interior/.test(m.name) ? .6 : st.night ? 2.2 : .8; emis = [k, k, k]; }
    if (isRim) emis = lin(rim);
    out.push({ mesh: p.mesh, model, tex: p.tex, nrm: p.nrm, emisTex: p.emisTex, mr: p.mr, color, rough, metal, clear, emis, tint: isRim, car: true, blend: m.blend && color[3] < .99,
      cut: m.blend && color[3] >= .99 ? .35 : 0, uvSel: [m.nrmUV, m.emisUV] });
  }
}

/* ---------- run state ---------- */
let screen = 'loading', run = null, time = 0, trackIdx = 15, seed = 1;
const vis = { roll: 0, pitch: 0, spin: [0, 0] };
const cam = { x: 0, y: 3, z: -8, tx: 0, ty: 1, tz: 0, dir: 0, shake: 0, fov: 1.05 };
let smoke = [], sparks = [], skids = [], lastSkid = [null, null];
let mapId = save.sel.map, mp = null;
const MP_UP = { engine: 3, turbo: 3, tyres: 3, steering: 3, chassis: 3 }, MAXP = 4, LANES = [-4.5, -1.5, 1.5, 4.5];

function newWorld(race) {
  depot = null;
  const fair = race || daily; seed = race ? race.seed : daily ? today() : (Math.random() * 1e6 | 0) + 1;
  mapId = race ? race.map : daily ? 'sunset' : save.sel.map;
  track = world.reset(seed, mapId);
  const spec = S.carSpec(fair ? MP_UP : save.up, fair ? {} : CARS[carId()].tune); const g = THEMES[mapId].grip || 1; spec.gripF *= g; spec.gripR *= g;
  car = new S.Car(spec); trackIdx = 15; const p = track.get(trackIdx), lane = race ? LANES[race.slot] : 0; car.x = p.x + Math.cos(p.h) * lane; car.z = p.z - Math.sin(p.h) * lane; car.yaw = p.h;
  score = new S.Score(); run = { dist: 0, start: trackIdx * S.STEP, kicks: 0, near: 0, over: 0, acc: 0, hitCd: 0, count: 0 };
  smoke = []; sparks = []; skids = []; lastSkid = [null, null];
  cam.dir = car.yaw; cam.x = car.x - Math.sin(car.yaw) * 7; cam.z = car.z - Math.cos(car.yaw) * 7; cam.y = 2.6;
  world.update(trackIdx, 99);
  resetExtras(race);
}

/* ---------- nitro, road coins and quick messages ---------- */
const QUICK = ['Selam!', 'Hadi yakala!', 'İyiydi!'];
let magnet = 0, nitro = 0, boost = 0, coinsOnRoad = [], coinMesh = null;
const freeDrive = () => !mp?.race && !daily && !tow;
function useNitro() { if (screen === 'play' && freeDrive() && nitro >= 1) { nitro = 0; boost = 2; A.beep(660); popup('NİTRO!'); } }
function funStep(dt) {
  $('btnNitro').hidden = !freeDrive(); $('quick').hidden = !mp?.race;
  if (!freeDrive()) return;
  if (car.slip > .17 && car.speed > 11) nitro = Math.min(1, nitro + dt / 4);
  if (boost > 0) { boost -= dt; car.u += 11 * dt; }
  txt('btnNitro', nitro >= 1 ? 'NİTRO' : `Nitro %${Math.floor(nitro * 100)}`);
  coinsOnRoad = coinsOnRoad.filter(c => c.i > trackIdx - 6);
  while (coinsOnRoad.length < 6) { const i = (coinsOnRoad.at(-1)?.i ?? trackIdx - 5) + 11, p = track.get(i), side = [-3.5, 0, 3.5][Math.random() * 3 | 0]; coinsOnRoad.push({ i, mag: Math.random() < .08, x: p.x + Math.cos(p.h) * side, z: p.z - Math.sin(p.h) * side }); }
  magnet -= dt;
  for (const c of coinsOnRoad) {
    if (c.got) continue;
    const d = Math.hypot(car.x - c.x, car.z - c.z);
    if (magnet > 0 && d < 30) { const k = Math.min(1, dt * 7); c.x += (car.x - c.x) * k; c.z += (car.z - c.z) * k; }
    if (d < 2.4) { c.got = true; earn(5); A.beep(990); if (c.mag) { magnet = 8; popup('MIKNATIS 8 sn'); } else popup('+5 ◆'); }
  }
}
/* shaped coin, nitro flame and tow bar meshes */
let fx = null;
const fxScale = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
/* smooth surface of revolution along z; profile = [radius, z] pairs; uv.y runs along the profile */
function lathe(profile, seg = 24) {
  const v = [], idx = [];
  profile.forEach(([r, z], j) => {
    const p = profile[Math.max(0, j - 1)], q = profile[Math.min(profile.length - 1, j + 1)], dr = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dr, dz) || 1;
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, c = Math.cos(a), sn = Math.sin(a); v.push(c * r, sn * r, z, c * dz / l, sn * dz / l, -dr / l, i / seg, j / (profile.length - 1)); }
  });
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  return R.mesh(new Float32Array(v), new Uint16Array(idx));
}
function disc(r, z, dir, seg = 40) {
  const v = [0, 0, z, 0, 0, dir, .5, .5], idx = [];
  for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, c = Math.cos(a), sn = Math.sin(a); v.push(c * r, sn * r, z, 0, 0, dir, .5 + c * .5 * dir, .5 - sn * .5); if (i) idx.push(0, i, i + 1); }
  return R.mesh(new Float32Array(v), new Uint16Array(idx));
}
function canvasTex(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); return R.texture(c, true, false); }
function fxMeshes() {
  if (fx) return fx;
  /* struck coin: raised rim, beaded ring, embossed star (light from top-left, shadow bottom-right) */
  const face = canvasTex(256, 256, x => {
    const ring = (r, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(128, 128, r, 0, 6.2832); x.stroke(); };
    const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#fff0b0'); g.addColorStop(.5, '#d9a52c'); g.addColorStop(1, '#a06f12'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    ring(117, 9, '#8a5d0c'); ring(111, 4, '#ffe8a0');
    for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832; for (const [o, c] of [[2, '#7a520a'], [0, '#ffe7a0']]) { x.fillStyle = c; x.beginPath(); x.arc(128 + Math.cos(a) * 98 + o, 128 + Math.sin(a) * 98 + o, 4, 0, 6.2832); x.fill(); } }
    for (const [o, c] of [[5, '#6e4a08'], [-3, '#fff3bd'], [0, '#e0ad33']]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .62832 - 1.5708, r = i % 2 ? 29 : 70; x.lineTo(128 + Math.cos(a) * r + o, 132 + Math.sin(a) * r + o); } x.fill(); }
  });
  /* flame colour fades from white at the nozzle through blue to nothing */
  const flame = canvasTex(8, 256, x => { const g = x.createLinearGradient(0, 0, 0, 256); [[0, 'rgba(255,255,255,1)'], [.18, 'rgba(150,215,255,.9)'], [.5, 'rgba(40,100,255,.55)'], [.8, 'rgba(90,40,220,.22)'], [1, 'rgba(60,20,160,0)']].forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, 8, 256); });
  const glow = canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(90,160,255,.8)'); g.addColorStop(1, 'rgba(40,80,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const floor = new Geo(); floor.quad([-1.6, 0, .4], [1.6, 0, .4], [1.6, 0, -3], [-1.6, 0, -3], [0, 0, 1, 1], [0, 1, 0]);
  return fx = {
    face, flameTex: flame, glowTex: glow, floor: floor.make(R), front: disc(.5, .065, 1), back: disc(.5, -.065, -1),
    edge: lathe([[.5, -.065], [.54, -.055], [.55, 0], [.54, .055], [.5, .065]], 48),
    flame: lathe([[.075, 0], [.13, -.1], [.15, -.25], [.125, -.45], [.085, -.66], [.04, -.85], [.005, -1]], 20),
    diamond: lathe([[.002, .5], [.6, .22], [1, 0], [.6, -.22], [.002, -.5]], 14),
    tip: lathe([[.085, .25], [.095, -.05], [.105, -.08], [.082, -.085], [.075, .2]], 20),
    tube: lathe([[1, 0], [1, 1]], 14), ball: lathe([[.001, 1], [.5, .87], [.87, .5], [1, 0], [.87, -.5], [.5, -.87], [.001, -1]], 16)
  };
}
function coinDraws(out, ox, oz) {
  if (screen === 'menu' || screen === 'market') return;
  const f = fxMeshes(), rear = CARS[carId()].rear || -2.4, root = M.mul(M.trans(car.x - ox, 0, car.z - oz), M.rotY(car.yaw));
  const add = (mesh, model, color, extra) => out.push({ mesh, model, color, rough: .3, noShadow: true, ...extra });
  /* a steel tube from p to q (world, relative to the render origin) */
  const rod = (p, q, r, color, rough) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], flat = Math.hypot(dx, dz);
    add(f.tube, M.mul(M.mul(M.trans(p[0], p[1], p[2]), M.mul(M.rotY(Math.atan2(dx, dz)), M.rotX(-Math.atan2(dy, flat)))), fxScale(r, r, Math.hypot(flat, dy))), color, { metal: .85, rough, car: true, noShadow: false });
  };
  if (boost > 0 && freeDrive()) {
    add(f.floor, M.mul(root, M.trans(0, .04, rear)), [1, 1, 1, .75], { tex: f.glowTex, emis: [.8, 1.2, 2.5], blend: true });
    for (const x of [-.45, .45]) {
      const at = M.mul(root, M.trans(x, .4, rear)), len = 1.25 + Math.random() * .35, w = .92 + Math.random() * .16;
      add(f.tip, at, [.55, .56, .6, 1], { metal: 1, rough: .25, car: true });
      for (const [r, l, a] of [[1.25, 1, .35], [.85, .8, .65], [.5, .55, .95]]) add(f.flame, M.mul(at, fxScale(r * w, r * w, len * l)), [1, 1, 1, a], { tex: f.flameTex, emis: [1.6, 2, 3.2], blend: true });
      for (let i = 1; i <= 3; i++) add(f.diamond, M.mul(at, M.mul(M.trans(0, 0, -len * .17 * i), fxScale(.075 - i * .014, .075 - i * .014, .16))), [.85, .93, 1, .9 - i * .2], { emis: [3, 3.6, 5], blend: true });
    }
  }
  if (freeDrive()) for (const c of coinsOnRoad) if (!c.got) {
    const model = M.mul(M.trans(c.x - ox, .85, c.z - oz), M.rotY(performance.now() / 600 + c.i)), tint = c.mag ? [.35, .55, 1, 1] : [1, 1, 1, 1];
    const metal = { metal: .9, rough: .22, car: true, noShadow: false };
    add(f.edge, model, c.mag ? [.1, .25, .9, 1] : [.75, .45, .08, 1], metal);
    for (const m of [f.front, f.back]) add(m, model, tint, { ...metal, metal: .6, rough: .3, tex: f.face, emis: [.08, .08, .08] });
  }
  /* A-frame tow bar: two arms from the dolly side to a chrome hitch ball, cross brace and safety chain */
  if (tow && (tow.hooked || tow.hold > 0)) {
    const k = tow.hooked ? 1 : Math.min(1, tow.hold / 1.4), dir = [Math.sin(car.yaw), Math.cos(car.yaw)], side = [dir[1], -dir[0]];
    const hitch = [car.x + dir[0] * (rear - .12) - ox, .5, car.z + dir[1] * (rear - .12) - oz];
    const front = [tow.x + Math.sin(tow.yaw) * 2.45 - ox, .45, tow.z + Math.cos(tow.yaw) * 2.45 - oz];
    const at = (t, s) => [hitch[0] + (front[0] - hitch[0]) * t * k + side[0] * s, hitch[1] + (front[1] - hitch[1]) * t * k, hitch[2] + (front[2] - hitch[2]) * t * k + side[1] * s];
    const steel = [.09, .095, .1, 1], chrome = [.75, .76, .8, 1];
    rod([car.x + dir[0] * (rear + .2) - ox, .5, car.z + dir[1] * (rear + .2) - oz], hitch, .055, steel, .45);
    for (const s of [-1, 1]) { rod(hitch, at(1, s * .55), .05, steel, .4); add(f.ball, M.mul(M.trans(...at(1, s * .55)), fxScale(.09, .09, .09)), chrome, { metal: 1, rough: .2, car: true }); }
    rod(at(.55, -.3), at(.55, .3), .035, steel, .45); rod(at(.3, 0), at(.62, 0), .07, chrome, .15);
    add(f.ball, M.mul(M.trans(...hitch), fxScale(.11, .11, .11)), chrome, { metal: 1, rough: .15, car: true });
    let last = hitch;
    for (let i = 1; i <= 8; i++) { const t = i / 8, p = at(t, .16 * Math.sin(t * 3.1416)); p[1] -= .22 * Math.sin(t * 3.1416) * k; rod(last, p, i % 2 ? .016 : .024, chrome, .3); last = p; }
  }
}
addEventListener('keydown', e => { if (e.code === 'KeyN') useNitro(); });

/* ---------- police chase ---------- */
let police = null, policeMode = false;
function policeStep(dt) {
  const p = police; if (run.count > 0) return;
  p.t += dt; p.d += Math.min(40, 9 + p.t * .3) * dt;
  const last = p.trail[p.trail.length - 1];
  if (!last || run.dist - last.d > 1) p.trail.push({ d: run.dist, x: car.x, z: car.z, yaw: car.yaw });
  p.d = Math.max(p.d, run.dist - 90); /* never too far behind to matter */
  while (p.trail.length > 2 && p.trail[1].d <= p.d) p.trail.shift();
  const gap = run.dist - p.d;
  txt('towBox', `Polis ${Math.max(0, Math.round(gap))} m geride  ·  ${Math.floor(p.t)} sn kaçtın`);
  if (gap < 4 && p.t > 3) { crash(); $('cTitle').textContent = 'Yakalandın!'; }
}
function policeDraws(out, ox, oz, night) {
  if (!police) return;
  let x, z, yaw; const a = police.trail[0];
  if (!a || police.d < a.d) { const back = (a ? a.d : 0) - police.d; yaw = a ? a.yaw : car.yaw; x = (a ? a.x : car.x) - Math.sin(yaw) * back; z = (a ? a.z : car.z) - Math.cos(yaw) * back; }
  else ({ x, z, yaw } = a);
  carDraws(out, [x - ox, z - oz], { yaw, pitch: 0, roll: 0, delta: 0, spin: [0, 0], night, car: 'challenger', paint: Math.floor(police.t * 4) % 2 ? 'red' : 'blue', rim: 'stock' });
}
/* ---------- career: sequential chapters, up to three stars each ---------- */
const CAREER = [['dist', 500, 'm yol git'], ['score', 2000, 'puan topla'], ['drift', 2, 'sn kesintisiz yanla'], ['tow', 1, 'çekici teslimatı yap'], ['police', 30, 'sn polisten kaç'], ['dist', 1500, 'm yol git'],
  ['score', 8000, 'puan topla'], ['tow', 3, 'çekici teslimatı yap'], ['drift', 4, 'sn kesintisiz yanla'], ['police', 60, 'sn polisten kaç'], ['score', 20000, 'puan topla'], ['police', 100, 'sn polisten kaç']];
const starGoal = (g, n) => Math.ceil(g * [1, 1.5, 2][n]);
function careerRun(r) {
  const st = save.stars || (save.stars = []); let won = 0, open = true;
  CAREER.forEach(([k, g], i) => {
    if (!open) return;
    let n = st[i] || 0; while (n < 3 && (r[k] || 0) >= starGoal(g, n)) { n++; won++; }
    st[i] = n; open = n > 0;
  });
  if (won) { earn(won * 250); toast(`Kariyer: ${won} yıldız, +${fmt(won * 250)} ◆`); }
  persist();
}
function renderCareer() {
  const list = $('carList'); list.textContent = ''; let open = true;
  CAREER.forEach(([, g, text], i) => {
    const n = save.stars?.[i] || 0, row = el('div', 'row');
    row.append(el('b', '', `${i + 1}. ${open ? `${fmt(starGoal(g, Math.min(n, 2)))} ${text}` : 'Kilitli'}`), el('b', '', '★'.repeat(n) + '☆'.repeat(3 - n)));
    list.append(row); open = open && n > 0;
  });
}
function horn() { A.init(); A.beep(415); A.beep(349); }
addEventListener('keydown', e => { if (e.code === 'KeyH' && screen === 'play') horn(); });
/* Android back button: step back inside the game, leave only from the main menu */
addEventListener('pointerdown', () => { if (!history.state) history.pushState(1, ''); });
addEventListener('popstate', () => {
  if (screen === 'menu' || screen === 'loading') return;
  history.pushState(1, '');
  if (screen === 'play') show('pause'); else if (screen === 'fly') show('fpause'); else document.querySelector(`#${screen} [data-go=menu]`)?.click();
});

/* ---------- traffic and ghost ---------- */
let traffic = [], ghost = null, rec = [];
const GKEY = 'sonsuzViraj.ghost';
const along = i => { const a = track.get(Math.floor(i)), b = track.get(Math.floor(i) + 1), f = i % 1; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, h: a.h }; };
function resetExtras(race) {
  traffic = race || towMode ? [] : [0, 1, 2, 3].map(n => ({ i: trackIdx + 35 + n * 30, lane: LANES[(n * 3 + 1) % 4], paint: ['red', 'white', 'black', 'blue'][n] }));
  rec = []; ghost = null; run.t = 0;
  if (daily) try { const g = JSON.parse(localStorage.getItem(GKEY)); if (g && g.day === today()) ghost = g; } catch (e) {}
}
function extrasStep(dt) {
  run.t += dt;
  if (daily) while (rec.length <= run.t * 10) rec.push([car.x, car.z, car.yaw].map(v => Math.round(v * 100) / 100));
  for (const t of traffic) {
    t.i += 16 * dt / S.STEP;
    if (t.i < trackIdx - 8) { t.i = Math.max(trackIdx + 60, ...traffic.map(o => o.i)) + 30; t.lane = LANES[Math.random() * 4 | 0]; t.hit = t.passed = false; }
    const p = along(t.i); t.x = p.x + Math.cos(p.h) * t.lane; t.z = p.z - Math.sin(p.h) * t.lane; t.yaw = p.h;
    const dx = car.x - t.x, dz = car.z - t.z, f = Math.abs(dx * Math.sin(p.h) + dz * Math.cos(p.h)), side = Math.abs(dx * Math.cos(p.h) - dz * Math.sin(p.h));
    if (!t.hit && f < 4.2 && side < 1.9) { t.hit = true; car.u *= .4; score.lose(); score.total = Math.max(0, score.total - 200); cam.shake = 1; A.hit(1); popup('Çarpışma −200', true); }
    else if (!t.hit && !t.passed && f < 3 && side < 3.4 && car.speed > 15) { t.passed = true; score.total += 150; A.beep(1200); popup('Yakın geçiş +150'); }
  }
}
function extrasDraws(out, ox, oz, night) {
  const st = (yaw, paint) => ({ yaw, paint, pitch: 0, roll: 0, delta: 0, spin: [0, 0], night, car: 'challenger', rim: 'stock' });
  for (const t of traffic) if (t.x !== undefined && Math.hypot(t.x - car.x, t.z - car.z) < 200) carDraws(out, [t.x - ox, t.z - oz], st(t.yaw, t.paint));
  const g = ghost && ghost.path[Math.floor(run.t * 10)];
  if (g) { const n = out.length; carDraws(out, [g[0] - ox, g[1] - oz], { ...st(g[2], 'white'), car: ghost.car }); for (let i = n; i < out.length; i++) { out[i].color = [.4, .8, 1, .3]; out[i].blend = true; out[i].cut = 0; out[i].tex = null; } }
}

/* ---------- input ---------- */
const keys = {}, pad = { left: 0, right: 0, gas: 0, brake: 0, hand: 0, kick: 0 };
let drag = null, dragSteer = 0;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (/Arrow|Space/.test(e.code) && (screen === 'play' || screen === 'fly')) e.preventDefault();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (screen === 'fly') show('fpause'); else if (screen === 'fpause') show('fly'); }
  if (e.code === 'KeyC' && screen === 'fly') flight.cycleCam();
  if ((e.code === 'Escape' || e.code === 'KeyP') && screen === 'play') show('pause'); else if ((e.code === 'Escape' || e.code === 'KeyP') && screen === 'pause') show('play');
  if ((e.code === 'KeyR' || e.code === 'Enter') && screen === 'crash') startRun();
  if (e.code === 'KeyC' && screen === 'play') cycleCam();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const autoPause = () => { if (screen === 'play') show('pause'); if (screen === 'fly') show('fpause'); };
addEventListener('blur', () => { for (const k in keys) keys[k] = false; autoPause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { autoPause(); A.sleep(); } else A.wake(); });
const pointers = new Map();
function refreshPads() {
  for (const k in pad) pad[k] = 0;
  for (const b of pointers.values()) if (b) pad[b] = 1;
  document.querySelectorAll('[data-pad]').forEach(el => el.classList.toggle('on', !!pad[el.dataset.pad]));
}
const padAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY); const b = el && el.closest('[data-pad]'); return b ? b.dataset.pad : null; };
/* drag an empty part of the screen to look around; the view swings back after you let go */
const look = { yaw: 0, pitch: 0, id: null, x: 0, y: 0, idle: 0 };
addEventListener('pointerdown', e => {
  if ((screen !== 'play' && screen !== 'fly') || look.id !== null || e.target.closest('button, input, .pad, #throttle, #fBrake, #fDrop')) return;
  /* on touch screens the left side stays reserved for steering where dragging steers */
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .55 && (screen === 'fly' || save.opt.steer === 'drag')) return;
  look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; e.looking = true;
}, true);
addEventListener('pointermove', e => {
  if (e.pointerId !== look.id) return;
  look.yaw = Math.atan2(Math.sin(look.yaw - (e.clientX - look.x) * .008), Math.cos(look.yaw - (e.clientX - look.x) * .008));
  look.pitch = clamp(look.pitch + (e.clientY - look.y) * .005, -.35, .9); look.x = e.clientX; look.y = e.clientY;
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (e.pointerId === look.id) { look.id = null; look.idle = 0; } });
/* ---------- weather ---------- */
const WX = { clear: 'Açık', rain: 'Yağmur', fog: 'Sis', storm: 'Fırtına', night: 'Gece' };
const wxNow = () => mp?.race || daily || screen === 'market' || screen === 'menu' ? 'clear' : save.weather || 'clear';
function sky(t) {
  const w = wxNow(), dim = k => t.sunCol.map(v => v * k);
  if (w === 'rain') return { ...t, sunCol: dim(.4), zen: [.1, .13, .18], hor: [.3, .34, .4], cloud: .85, fog: t.fog * 1.8 };
  if (w === 'fog') return { ...t, sunCol: dim(.55), zen: [.4, .45, .52], hor: [.58, .6, .64], cloud: .8, fog: t.fog * 4.5 };
  if (w === 'storm') return { ...t, sunCol: dim(.22), zen: [.03, .04, .06], hor: [.13, .15, .19], cloud: .95, fog: t.fog * 2.4 };
  if (w === 'night') { const n = THEMES.night; return { ...t, sun: n.sun, sunCol: n.sunCol, zen: n.zen, hor: n.hor, gnd: n.gnd, mount: n.mount, night: 1, expo: n.expo }; }
  return t;
}
let rain = null, flash = 0;
function rainStep(dt) {
  const w = wxNow(), on = (w === 'rain' || w === 'storm') && (screen === 'play' || screen === 'fly');
  if (!rain) { if (!on) return; rain = document.createElement('canvas'); rain.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3'; rain.drops = Array.from({ length: 140 }, () => [Math.random(), Math.random(), .6 + Math.random()]); document.body.append(rain); }
  rain.hidden = !on; if (!on) return;
  if (rain.width !== innerWidth || rain.height !== innerHeight) { rain.width = innerWidth; rain.height = innerHeight; }
  const g = rain.getContext('2d'), W = rain.width, H = rain.height; g.clearRect(0, 0, W, H);
  if (w === 'storm' && Math.random() < dt * .12) flash = .45;
  if (flash > 0) { g.fillStyle = `rgba(220,230,255,${flash})`; g.fillRect(0, 0, W, H); flash -= dt * 2; }
  g.strokeStyle = 'rgba(190,210,240,.45)'; g.lineWidth = 1.2; g.beginPath();
  for (const d of rain.drops.slice(0, quality() === 'low' ? 45 : 140)) { d[1] = (d[1] + dt * d[2] * 1.8) % 1; d[0] = (d[0] + dt * .12) % 1; g.moveTo(d[0] * W, d[1] * H); g.lineTo(d[0] * W + 3 * d[2], d[1] * H + 22 * d[2]); }
  g.stroke();
}
/* ---------- my company: buildings bought with coins raise earnings ---------- */
const FIRM = [['garage', '🚛 Çekici garajı', 'çekici kazancı +%12'], ['depot', '📦 Kargo deposu', 'kargo kazancı +%12'], ['hangar', '✈️ Hangar', 'yolcu uçuşu kazancı +%12'], ['office', '🏢 Merkez ofis', 'kasaya saatte +40 ◆']];
const firm = () => save.company || (save.company = { name: '', lv: {}, last: Date.now() });
const firmLevel = k => firm().lv[k] || 0;
const bonus = k => (1 + .12 * firmLevel(k)) * (['rain', 'storm', 'fog', 'night'].includes(wxNow()) ? 1.25 : 1);
const STAFF = { drivers: { title: '🧑‍🔧 Şoförler', pay: 120, price: 1500, need: 'garage', needText: 'çekici garajını', names: ['Ahmet', 'Zeynep', 'Mehmet', 'Elif', 'Can'] },
  pilots: { title: '🧑‍✈️ Pilotlar', pay: 250, price: 3500, need: 'hangar', needText: 'hangarı', names: ['Kaptan Deniz', 'Kaptan Ayşe', 'Kaptan Emre', 'Kaptan Selin', 'Kaptan Burak'] } };
const hired = k => firm()[k] || 0, rate = () => 40 * firmLevel('office') + 120 * hired('drivers') + 250 * hired('pilots');
const till = () => Math.floor((firm().bank || 0) + Math.min(8, (Date.now() - firm().last) / 36e5) * rate());
/* bank what was earned before the hourly rate changes */
const settle = () => { firm().bank = till(); firm().last = Date.now(); };
function renderCompany() {
  const list = $('firmList'); list.textContent = '';
  const total = FIRM.reduce((a, [k]) => a + firmLevel(k), 0), title = ['Küçük işletme', 'Yerel firma', 'Bölge şirketi', 'Ulusal dev', 'Holding'][Math.min(4, Math.floor(total / 5))];
  const name = el('input'); name.value = firm().name; name.maxLength = 20; name.placeholder = 'Şirketinin adı'; name.onchange = () => { firm().name = name.value; persist(); };
  list.append(name, el('p', '', `${title}  ·  ${fmt(save.coins)} ◆`));
  const cash = el('button', 'buy', `Kasayı topla: ${fmt(till())} ◆`); cash.disabled = !till();
  cash.onclick = () => { const v = till(); firm().bank = 0; firm().last = Date.now(); save.coins += v; persist(); toast(`+${fmt(v)} ◆`); renderCompany(); };
  list.append(cash);
  for (const [k, label, what] of FIRM) {
    const lv = firmLevel(k), price = 800 * (lv + 1) * (lv + 1), row = el('div', 'row'), left = el('div'), b = el('button', 'buy', lv >= 5 ? 'Son seviye' : `${lv ? 'Büyüt' : 'Kur'} ${fmt(price)} ◆`);
    left.append(el('b', '', `${label}  ${'●'.repeat(lv)}${'○'.repeat(5 - lv)}`), el('br'), el('small', '', what)); b.disabled = lv >= 5;
    b.onclick = () => { if (!buy(price)) return; settle(); firm().lv[k] = lv + 1; persist(); renderCompany(); };
    row.append(left, b); list.append(row);
  }
  for (const [k, t] of Object.entries(STAFF)) {
    const n = hired(k), price = t.price * (n + 1), locked = firmLevel(t.need) <= n, row = el('div', 'row'), left = el('div'), b = el('button', 'buy', n >= 5 ? 'Kadro dolu' : locked ? 'Kilitli' : `İşe al ${fmt(price)} ◆`);
    left.append(el('b', '', `${t.title}  ${n}/5`), el('br'), el('small', '', n ? `${t.names.slice(0, n).join(', ')} · saatte ${fmt(n * t.pay)} ◆` : `her biri saatte ${t.pay} ◆ kazandırır`));
    if (locked && n < 5) left.append(el('br'), el('small', '', `Önce ${t.needText} ${n + 1}. seviyeye çıkar`));
    b.disabled = n >= 5 || locked; b.onclick = () => { if (!buy(price)) return; settle(); firm()[k] = n + 1; persist(); toast(`${t.names[n]} ekibe katıldı`); renderCompany(); };
    row.append(left, b); list.append(row);
  }
  if (rate()) list.append(el('p', '', `Toplam gelir saatte ${fmt(rate())} ◆. Kasa en fazla 8 saat biriktirir.`));
}
/* ---------- jump ramps (solo free drive) ---------- */
let ramps = [], hop = null, ride = { y: 0, tilt: 0 }, rampMesh = null;
const RH = 1.15, rampY = z => RH * Math.pow(clamp((z + 2.6) / 5.2, 0, 1), 1.7);
function rampStep(dt) {
  ride = { y: 0, tilt: 0 };
  if (!freeDrive() || police) { ramps = []; hop = null; return; }
  ramps = ramps.filter(r => r.i > trackIdx - 8);
  while (ramps.length < 2) { const i = (ramps.at(-1)?.i ?? trackIdx) + 70, p = track.get(i), side = Math.random() < .5 ? -3.6 : 3.6; ramps.push({ i, h: p.h, x: p.x + Math.cos(p.h) * side, z: p.z - Math.sin(p.h) * side }); }
  if (hop) {
    hop.t += dt; hop.vy -= 14 * dt; hop.y += hop.vy * dt;
    if (hop.y <= 0) { const pay = Math.round(hop.t * 40); hop = null; earn(pay); A.beep(520); navigator.vibrate?.(60); popup(`ATLAYIŞ  +${pay} ◆`); }
    return;
  }
  for (const r of ramps) {
    const dx = car.x - r.x, dz = car.z - r.z, x = dx * Math.cos(r.h) - dz * Math.sin(r.h), z = dx * Math.sin(r.h) + dz * Math.cos(r.h);
    if (Math.abs(x) > 2.2 || z < -2.6 || z > 3.2) continue;
    ride = { y: rampY(z), tilt: Math.atan(1.7 * RH / 5.2 * Math.pow(clamp((z + 2.6) / 5.2, 0, 1), .7)) };
    if (!r.done && z > 1.4 && car.speed > 12) { r.done = true; hop = { y: ride.y, vy: Math.min(11, car.speed * .28), t: 0 }; popup('Havadasın!'); }
  }
}
/* curved steel kicker: tread-plate deck, bolted side plates, tube struts and marker lamps */
function buildRamp() {
  const deckTex = canvasTex(256, 384, c => {
    c.fillStyle = '#6d7278'; c.fillRect(0, 0, 256, 384);
    for (let y = 0; y < 384; y += 16) for (let x = 0; x < 256; x += 16) { const odd = (x + y) / 16 % 2; c.save(); c.translate(x + 8, y + 8); c.rotate(odd ? .8 : -.8); c.fillStyle = '#3f4348'; c.fillRect(-5, -1, 11, 4); c.fillStyle = '#b9bec4'; c.fillRect(-5, -3, 11, 2); c.restore(); }
    for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(20,20,22,${Math.random() * .25})`; c.fillRect(40 + Math.random() * 176, Math.random() * 384, 2, 3 + Math.random() * 9); }
    for (const x of [0, 232]) { c.fillStyle = '#f2b705'; c.fillRect(x, 0, 24, 384); c.fillStyle = '#17181b'; for (let y = -24; y < 384; y += 40) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 24, y + 20); c.lineTo(x + 24, y + 40); c.lineTo(x, y + 20); c.fill(); } }
    for (let y = 8; y < 384; y += 48) for (const x of [34, 222]) { c.fillStyle = '#c7ccd2'; c.beginPath(); c.arc(x, y, 4, 0, 6.3); c.fill(); }
  });
  const deck = [], di = [], side = [], si = [], N = 16;
  const push = (v, p, n, u, w) => v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, w);
  for (let k = 0; k <= N; k++) {
    const z = -2.6 + 5.2 * k / N, y = rampY(z), d = (rampY(z + .05) - rampY(z - .05)) / .1, l = Math.hypot(1, d);
    for (const x of [-2, 2]) push(deck, [x, y + .04, z], [0, 1 / l, -d / l], x < 0 ? 0 : 1, 1 - k / N);
    for (const x of [-2, 2]) { push(side, [x, 0, z], [Math.sign(x), 0, 0], k / N, 1); push(side, [x, y + .03, z], [Math.sign(x), 0, 0], k / N, 0); }
    if (k < N) { const a = k * 2; di.push(a, a + 1, a + 3, a, a + 3, a + 2); for (const o of [0, 2]) { const q = k * 4 + o; si.push(q, q + 1, q + 5, q, q + 5, q + 4); } }
  }
  const back = new Geo(), steel = new Geo(), lamp = new Geo(), tube = new Geo();
  back.quad([2, 0, 2.6], [-2, 0, 2.6], [-2, RH, 2.6], [2, RH, 2.6], [0, 0, 1, 1], [0, 0, 1]);
  for (const x of [-2.05, 2.05]) { for (const z of [-.6, .6, 1.6, 2.55]) steel.box(x, rampY(z) / 2, z, .12, rampY(z), .12); steel.box(x, .06, 0, .16, .12, 5.3); tube.box(x, .55, 2.75, .09, 1.1, .09); lamp.box(x, 1.18, 2.75, .18, .16, .18); }
  steel.box(0, RH + .02, 2.6, 4.2, .1, .14);
  const warn = canvasTex(256, 64, c => { c.fillStyle = '#f2b705'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#17181b'; for (let x = -64; x < 256; x += 48) { c.beginPath(); c.moveTo(x, 64); c.lineTo(x + 24, 64); c.lineTo(x + 72, 0); c.lineTo(x + 48, 0); c.fill(); } });
  const plate = canvasTex(256, 64, c => { c.fillStyle = '#2b2f35'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#50565e'; c.lineWidth = 2; for (let x = 0; x < 256; x += 42) c.strokeRect(x, 2, 42, 60); c.fillStyle = '#aab0b8'; for (let x = 6; x < 256; x += 21) for (const y of [8, 55]) { c.beginPath(); c.arc(x, y, 2.5, 0, 6.3); c.fill(); } });
  const raw = (v, i) => R.mesh(new Float32Array(v), new Uint16Array(i));
  return [{ mesh: raw(deck, di), tex: deckTex, color: [1, 1, 1, 1], metal: .65, rough: .38 }, { mesh: raw(side, si), tex: plate, color: [1, 1, 1, 1], metal: .6, rough: .45 },
    { mesh: back.make(R), tex: warn, color: [1, 1, 1, 1], rough: .6 }, { mesh: steel.make(R), color: [.09, .1, .11, 1], metal: .85, rough: .35 },
    { mesh: tube.make(R), color: [.7, .72, .75, 1], metal: .9, rough: .25 }, { mesh: lamp.make(R), color: [1, .08, .03, 1], emis: [4, .3, .1] }];
}
function rampDraws(out, ox, oz) {
  if (!freeDrive() || screen === 'menu' || screen === 'playmenu' || screen === 'market') return;
  if (!rampMesh) rampMesh = buildRamp();
  for (const r of ramps) { const model = M.mul(M.trans(r.x - ox, .02, r.z - oz), M.rotY(r.h)); for (const p of rampMesh) out.push({ ...p, model, car: true }); }
}

function lookStep(dt) {
  rainStep(dt);
  if (screen !== 'play' && screen !== 'fly') { look.yaw = look.pitch = 0; look.id = null; return; }
  if (look.id !== null || (look.idle += dt) < 1.2) return;
  const k = 1 - Math.min(1, dt * 4); look.yaw *= k; look.pitch *= k;
}
$('hud').addEventListener('pointerdown', e => {
  if (e.looking || e.target.closest('.hudbtn')) return; e.preventDefault();
  const b = padAt(e);
  if (!b && save.opt.steer === 'drag' && e.clientX < innerWidth * .55) { drag = { id: e.pointerId, x: e.clientX }; return; }
  pointers.set(e.pointerId, b); refreshPads();
});
addEventListener('pointermove', e => {
  if (drag && e.pointerId === drag.id) { dragSteer = clamp((drag.x - e.clientX) / Math.min(110, innerWidth * .16), -1, 1); return; }
  if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, padAt(e)); refreshPads(); }
});
const lift = e => { if (drag && e.pointerId === drag.id) { drag = null; dragSteer = 0; } if (pointers.delete(e.pointerId)) refreshPads(); };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
addEventListener('contextmenu', e => e.preventDefault());

function input() {
  const k = c => keys[c] ? 1 : 0;
  let steer = clamp(k('KeyA') + k('ArrowLeft') + pad.left - k('KeyD') - k('ArrowRight') - pad.right + dragSteer, -1, 1);
  let gas = Math.max(k('KeyW'), k('ArrowUp'), pad.gas), brake = Math.max(k('KeyS'), k('ArrowDown'), pad.brake);
  let hand = Math.max(k('Space'), pad.hand), kick = Math.max(k('ShiftLeft'), k('ShiftRight'), k('KeyE'), pad.kick);
  const gp = navigator.getGamepads && [...navigator.getGamepads()].find(g => g);
  if (gp) { if (Math.abs(gp.axes[0]) > .12) steer = -gp.axes[0]; gas = Math.max(gas, gp.buttons[7]?.value || 0); brake = Math.max(brake, gp.buttons[6]?.value || 0); hand = Math.max(hand, gp.buttons[0]?.pressed ? 1 : 0); kick = Math.max(kick, gp.buttons[2]?.pressed ? 1 : 0); }
  if (save.opt.autoGas && !brake) gas = 1;
  return { steer, throttle: gas, brake, hand, kick };
}

/* ---------- simulation ---------- */
function effects(dt, inp) {
  const sy = Math.sin(car.yaw), cy = Math.cos(car.yaw);
  const col = lin(item('smoke', save.sel.smoke)[2]).map(v => Math.pow(v, 1 / 2.2));
  const night = THEMES[mapId].night, lum = night && save.sel.smoke === 'white' ? .45 : 1;
  [2, 3].forEach((w, n) => {
    const o = myModel().wheels[w], x = car.x + cy * o[0] + sy * o[2], z = car.z - sy * o[0] + cy * o[2];
    if (car.slip > .17) {
      const a = Math.min(.5, (car.slip - .15) * 1.3);
      if (lastSkid[n]) { const [px, pz] = lastSkid[n], dx = x - px, dz = z - pz, l = Math.hypot(dx, dz); if (l > .5 && l < 4) { const nx = -dz / l * .17, nz = dx / l * .17; skids.push([px + nx, pz + nz, px - nx, pz - nz, x - nx, z - nz, x + nx, z + nz, a]); lastSkid[n] = [x, z]; if (skids.length > 700) skids.shift(); } else if (l >= 4) lastSkid[n] = [x, z]; }
      else lastSkid[n] = [x, z];
      if (Math.random() < dt * 45 && smoke.length < 220) smoke.push({ x: x + (Math.random() - .5) * .4, y: .25, z: z + (Math.random() - .5) * .4, vx: (sy * car.u + cy * car.v) * .12 + (Math.random() - .5) * 1.5, vy: .5 + Math.random(), vz: (cy * car.u - sy * car.v) * .12 + (Math.random() - .5) * 1.5, t: 0, life: 1.1 + Math.random() * .8, s: .45, c: col.map(v => v * lum), a: Math.min(.3, a * .7) });
    } else lastSkid[n] = null;
  });
}
function stepParticles(dt) {
  for (const p of smoke) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= .97; p.vz *= .97; p.s += dt * 2.1; }
  for (const p of sparks) { p.t += dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y = Math.max(.05, p.y + p.vy * dt); p.z += p.vz * dt; }
  smoke = smoke.filter(p => p.t < p.life); sparks = sparks.filter(p => p.t < p.life);
}
function spark(n, loc, k) {
  const side = Math.sign(loc.d) || 1, x = car.x + loc.lx * side * 1.1, z = car.z + loc.lz * side * 1.1;
  for (let i = 0; i < n; i++) sparks.push({ x, y: .5, z, vx: -loc.lx * side * Math.random() * 6 + Math.sin(car.yaw) * car.speed * .5 + (Math.random() - .5) * 5, vy: Math.random() * 5 * k, vz: -loc.lz * side * Math.random() * 6 + Math.cos(car.yaw) * car.speed * .5 + (Math.random() - .5) * 5, t: 0, life: .25 + Math.random() * .4, s: .06 });
}

let inpNow = { steer: 0, throttle: 0, brake: 0, hand: 0, kick: 0 };
const driving = () => screen === 'play' || (screen === 'pause' && !!(mp && mp.race));
function update(dt) {
  if (FLY.includes(screen)) { flight.update(dt, screen); if (mp && mp.race && (mp.race.mode === 'race' || mp.race.mode === 'cargo') && performance.now() >= mp.race.end) flight.finish(0); return; }
  if (driving()) {
    inpNow = screen === 'play' ? input() : { steer: 0, throttle: 0, brake: 0, hand: 0, kick: 0 };
    if (run.count > 0) {
      const before = Math.ceil(run.count); run.count = mp && mp.race ? (mp.race.end - mp.race.dur * 1000 - performance.now()) / 1000 : run.count - dt; const after = Math.ceil(run.count);
      if (before !== after) { A.beep(after > 0 ? 520 : 1040); popup(after > 0 ? String(after) : 'BAS!'); }
      inpNow = { steer: inpNow.steer, throttle: 0, brake: 0, hand: 1, kick: 0 };
    }
    run.acc = Math.min(.1, run.acc + dt); run.hitCd -= dt;
    const assist = { low: .45, mid: .75, high: .95 }[save.opt.assist];
    while (run.acc >= 1 / 120) {
      run.acc -= 1 / 120;
      const kicked = car.kick;
      car.step(1 / 120, inpNow, assist);
      if (car.kick > kicked) { run.kicks++; A.hit(.05); }
      const loc = track.locate(car.x, car.z, trackIdx); trackIdx = loc.i;
      const pre = car.speed, vn = car.collide(track, loc);
      if (vn > car.spec.crash && !tow) { spark(60, loc, 1.4); A.hit(1); cam.shake = 1; if (mp && mp.race) { respawn(); break; } crash(); break; }
      if (vn > 1.2 && run.hitCd <= 0) { if (tow && tow.hooked) tow.cond = Math.max(0, tow.cond - Math.round(vn * 4)); spark(16, loc, .7); A.hit(vn / 14); cam.shake = .35; run.hitCd = .35; if (score.chain > 0 && vn > 2.5) { score.lose(); popup('ZİNCİR KIRILDI', true); } }
      else if (vn > 0 && pre > 8 && Math.random() < .2) spark(2, loc, .3);
      const banked = score.step(1 / 120, car); if (banked) { popup('+' + fmt(banked)); A.beep(880); }
      if (score.near) run.near += 1 / 120;
      run.dist = Math.max(run.dist, loc.s - run.start);
    }
    if (tow) towStep(dt);
    if (police) policeStep(dt);
    funStep(dt); rampStep(dt);
    if (run.count <= 0) extrasStep(dt);
    if (score.mult > (run.mult || 1) && score.chain > 0) { popup(`DRİFT KOMBO ×${score.mult}!`); A.beep(500 + score.mult * 110); }
    run.mult = score.mult;
    effects(dt, inpNow);
    world.update(trackIdx, 1);
    hud();
    if (mp && mp.race && performance.now() >= mp.race.end) finishRace();
  } else if (screen === 'crash') {
    /* the wreck keeps sliding to a stop */
    for (let i = 0; i < 4; i++) { car.step(dt / 4, { steer: 0, throttle: 0, brake: .6, hand: 1, kick: 0 }, 0); const l = track.locate(car.x, car.z, trackIdx); trackIdx = l.i; car.collide(track, l); }
    inpNow = { throttle: 0, brake: 1 };
  }
  if (screen !== 'pause' || driving()) {
    if (pv && pv.cat === 'smoke' && Math.random() < dt * 40 && smoke.length < 220) smoke.push({ x: car.x - Math.sin(car.yaw) * 1.8 + Math.random() - .5, y: .3, z: car.z - Math.cos(car.yaw) * 1.8 + Math.random() - .5, vx: Math.random() - .5, vy: .5 + Math.random(), vz: Math.random() - .5, t: 0, life: 1.5, s: .45, c: lin(item('smoke', pv.id)[2]).map(v => Math.pow(v, 1 / 2.2)), a: .3 });
    stepParticles(dt);
    vis.roll += (clamp(car.ay * .0045, -.07, .07) - vis.roll) * Math.min(1, dt * 7);
    vis.pitch += (clamp(-car.ax * .003, -.04, .04) - vis.pitch) * Math.min(1, dt * 6);
    vis.spin[0] = (vis.spin[0] + car.u / .355 * dt) % 6.283;
    vis.spin[1] = (vis.spin[1] + (car.u + (car.slip > .2 && inpNow.throttle ? 14 : 0)) / .355 * (screen === 'play' && inpNow.hand ? 0 : 1) * dt) % 6.283;
    time += dt; cam.shake = Math.max(0, cam.shake - dt * 1.8);
  }
  A.update(screen === 'play' ? car.speed : 0, screen === 'play' ? inpNow.throttle : 0, screen === 'play' ? car.slip : 0, save.opt.sound && screen === 'play');
}

function camera(dt) {
  const showcase = !['play', 'pause', 'crash', 'results'].includes(screen);
  let ex, ey, ez, tx, ty, tz, fov;
  if (showcase || screen === 'crash' || screen === 'results') {
    const portrait = innerWidth < innerHeight, garage = screen === 'garage' || screen === 'market';
    const a = car.yaw + .75 + Math.sin(time * .12) * .35 + (screen === 'crash' || screen === 'results' ? time * .2 : garage ? time * .1 : 0);
    const d = portrait ? 10.5 : 7.2;
    ex = car.x + Math.sin(a) * d; ez = car.z + Math.cos(a) * d; ey = portrait ? 2.8 : 1.9;
    /* shift the car away from the panel */
    const rx = Math.cos(a), rz = -Math.sin(a), off = portrait ? 0 : screen === 'menu' || screen === 'playmenu' ? -1.9 : screen === 'crash' || screen === 'results' ? 0 : -2.3;
    tx = car.x + rx * off; tz = car.z + rz * off; ty = portrait ? (screen === 'menu' || screen === 'playmenu' ? -.6 : -1.3) : .7; fov = portrait ? 1.0 : .72;
  } else {
    const mode = save.opt.cam, vel = car.speed > 6 && car.u > 0 ? car.yaw + car.beta * .65 : car.yaw;
    cam.dir += Math.atan2(Math.sin(vel - cam.dir), Math.cos(vel - cam.dir)) * Math.min(1, dt * 4.5);
    const portrait = innerWidth < innerHeight, sy = Math.sin(cam.dir + look.yaw), cy = Math.cos(cam.dir + look.yaw);
    const d = [6.8, 9.5, 14][mode] * (portrait ? 1.2 : 1), h = [2.3, 3.4, 9][mode] * (portrait ? 1.15 : 1);
    ex = car.x - sy * d; ez = car.z - cy * d; ey = Math.max(.7, h + look.pitch * d) + (hop ? hop.y * .6 : 0);
    tx = car.x + sy * 3.5; tz = car.z + cy * 3.5; ty = mode === 2 ? 0 : .9;
    fov = (portrait ? 1.2 : .95) + Math.min(.18, car.speed * .0028);
  }
  const s = cam.shake * .25;
  return { eye: [ex + (Math.random() - .5) * s, ey + (Math.random() - .5) * s, ez + (Math.random() - .5) * s], target: [tx, ty, tz], fov };
}

const lampBuf = new Float32Array(24);
function render(dt) {
  lookStep(dt);
  if (FLY.includes(screen)) return flight.render(screen);
  const theme = THEMES[mapId], c = camera(dt), ox = car.x, oz = car.z;
  const eye = [c.eye[0] - ox, c.eye[1], c.eye[2] - oz], tgt = [c.target[0] - ox, c.target[1], c.target[2] - oz];
  const draws = [];
  world.draws(draws, ox, oz, car.x, car.z, lampBuf);
  const night = !!sky(theme).night, braking = screen === 'play' && inpNow.brake > 0;
  const showPlane = screen === 'market' && tab === 'plane' && models[save.sel.plane];
  if (showPlane) {
    const k = { jet: .36, f104: .34, b747: .24 }[save.sel.plane] || .5, root = M.mul(M.mul(M.trans(car.x - ox, 0, car.z - oz), M.rotY(car.yaw)), [k,0,0,0, 0,k,0,0, 0,0,k,0, 0,0,0,1]), hub = showPlane.wheels[0];
    for (const p of showPlane.parts) draws.push({ mesh: p.mesh, model: p.spin ? M.mul(root, M.trans(hub[0], hub[1], hub[2])) : root, tex: p.tex, mr: p.mr, color: p.mat.color, rough: p.mat.rough, metal: Math.min(p.mat.metal, .6), car: true });
  } else carDraws(draws, [car.x - ox, car.z - oz], { yaw: car.yaw, pitch: vis.pitch - (hop ? clamp(hop.vy * .025, -.2, .25) : ride.tilt), roll: vis.roll, delta: screen === 'menu' || screen === 'playmenu' ? .35 : car.delta, spin: vis.spin, brake: braking, night, y: hop ? hop.y : ride.y });
  if (tow && Math.hypot(tow.x - car.x, tow.z - car.z) < 250) carDraws(draws, [tow.x - ox, tow.z - oz], { yaw: tow.yaw, pitch: tow.hooked ? -.07 : 0, roll: 0, delta: 0, spin: [0, 0], night, car: 'challenger', paint: tow.paint, rim: 'stock' });
  depotDraws(draws, ox, oz); policeDraws(draws, ox, oz, night); coinDraws(draws, ox, oz); rampDraws(draws, ox, oz);
  extrasDraws(draws, ox, oz, night);
  const view = M.look(eye, tgt), proj = M.persp(c.fov, canvas.width / canvas.height, .4, 900);
  remoteCars(draws, ox, oz, M.mul(proj, view), night);
  /* particles */
  const right = [view[0], view[4], view[8]], up = [view[1], view[5], view[9]];
  const quad = (arr, p, s, col, a) => { const x = p.x - ox, y = Math.max(p.y, s * .8), z = p.z - oz; const v = (i, j) => arr.push(x + (right[0] * i + up[0] * j) * s, y + (right[1] * i + up[1] * j) * s, z + (right[2] * i + up[2] * j) * s, i, j, col[0], col[1], col[2], a); v(-1,-1); v(1,-1); v(1,1); v(-1,-1); v(1,1); v(-1,1); };
  const sm = [], sk = [], sp = [];
  smoke.sort((a, b) => ((b.x - c.eye[0]) ** 2 + (b.z - c.eye[2]) ** 2) - ((a.x - c.eye[0]) ** 2 + (a.z - c.eye[2]) ** 2));
  const dim = theme.night ? .55 : 1;
  for (const p of smoke) { const k = p.t / p.life; quad(sm, p, p.s, p.c.map(v => v * .9 * dim), p.a * (1 - k) * Math.min(1, p.t * 9)); }
  for (const p of sparks) quad(sp, p, p.s, [1, .62, .18], 1 - p.t / p.life);
  for (const q of skids) { const v = (k, side) => sk.push(q[k] - ox, .02, q[k + 1] - oz, side, 0, .012, .012, .012, q[8]); v(0,-1); v(2,1); v(4,1); v(0,-1); v(4,1); v(6,-1); }
  const e = world.env(sky(theme)); e.uTime = time;
  const fwd = [Math.sin(car.yaw), -.09, Math.cos(car.yaw)], fl = Math.hypot(...fwd);
  const glow = item('glow', save.sel.glow)[2];
  R.frame({ env: e, draws, view, proj, cam: eye, shadowCenter: [0, 0, 0], lamps: lampBuf,
    head: night ? 2.6 : 0, headP: [Math.sin(car.yaw) * 1.6, 1.1, Math.cos(car.yaw) * 1.6], headD: fwd.map(v => v / fl),
    glow: glow ? [...lin(glow), night ? .7 : .6] : [0, 0, 0, 0], glowP: [0, 0, 0],
    smoke: new Float32Array(sm), sparks: new Float32Array(sp), skids: new Float32Array(sk) });
}

/* ---------- HUD ---------- */
let popTimer = 0;
function popup(text, bad) { const p = $('popup'); p.textContent = text; p.className = 'show' + (bad ? ' bad' : ''); clearTimeout(popTimer); popTimer = setTimeout(() => p.className = '', 900); }
const hudCache = {};
function txt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function hud() {
  txt('hSpeed', String(Math.round(car.speed * 3.6))); txt('hGear', car.u < -1 ? 'R' : String(A.gear));
  txt('hScore', fmt(score.total)); txt('hDist', run.dist < 1000 ? Math.round(run.dist) + ' m' : (run.dist / 1000).toFixed(2) + ' km');
  const on = score.chain > 0; $('combo').classList.toggle('show', on);
  if (on) { txt('hChain', fmt(score.chain)); txt('hMult', '×' + score.mult); txt('hAngle', Math.round(score.angle) + '°' + (score.near ? ' · BARİYER DİBİ ×2' : '')); $('hIdle').style.width = (100 - clamp(score.idle / 1.6, 0, 1) * 100) + '%'; }
  if (mp && mp.race) raceHud();
  $('rpm').style.width = clamp((A.rpm - 800) / 5800 * 100, 3, 100) + '%';
}
function cycleCam() { save.opt.cam = (save.opt.cam + 1) % 3; persist(); }

function startRun(race) {
  A.init(); newWorld(race); ramps = []; hop = null; ride = { y: 0, tilt: 0 }; coinsOnRoad = []; magnet = 0; nitro = 0; boost = 0; tow = (towMode && !race) || race?.mode === 'tow' ? newJob(0) : null; police = policeMode && !race ? { t: 0, d: -22, trail: [] } : null; run.count = 3; popup('3'); A.beep(520); pointers.clear(); refreshPads(); show('play');
}
function crash() {
  score.bank();
  const coins = Math.floor(score.total / 40) + Math.floor(run.dist / 12);
  earn(coins);
  const rec = score.total > save.best.score;
  save.best.score = Math.max(save.best.score, score.total); save.best.dist = Math.max(save.best.dist, Math.round(run.dist)); save.best.drift = Math.max(save.best.drift, score.longest);
  const done = progress(); persist();
  careerRun({ dist: run.dist, score: score.total, drift: score.longest, police: police?.t });
  $('cTitle').textContent = rec ? 'Yeni rekor!' : 'Çarptın';
  $('cScore').textContent = fmt(score.total); $('cDist').textContent = fmt(run.dist) + ' m'; $('cDrift').textContent = score.longest.toFixed(1) + ' sn'; $('cCoins').textContent = '+' + fmt(coins);
  $('cMission').textContent = done ? `${done} görev tamamlandı. Ödülünü Görevler ekranından al.` : '';
  if (daily && (!ghost || score.total > ghost.score)) try { localStorage.setItem(GKEY, JSON.stringify({ day: today(), score: score.total, car: carId(), path: rec.slice(0, 6000) })); } catch (e) {}
  if (!tow && !mp) { if (save.rank?.day !== today() || score.total > save.rank.score) save.rank = { day: today(), score: score.total }; persist(); setTimeout(sendScore); }
  if (daily) { lastScore = score.total; const d = today(); if (!save.dayBest || save.dayBest.day !== d || score.total > save.dayBest.score) { save.dayBest = { day: d, score: score.total }; persist(); } $('cMission').textContent = `Günün yolunda en iyin: ${fmt(save.dayBest.score)}`; }
  show('crash');
}
/* ---------- world ranking (optional, see config.js) ---------- */
const supa = (q, opt = {}) => fetch(`${SUPA.url}/rest/v1/scores${q}`, { ...opt, headers: { apikey: SUPA.key, Authorization: 'Bearer ' + SUPA.key, 'Content-Type': 'application/json' } }).then(r => { if (!r.ok) throw new Error(r.status); return r; });
const pid = () => save.pid || (save.pid = Math.random().toString(36).slice(2, 10), persist(), save.pid);
const myEntry = () => save.dayBest?.day === today() && save.dayBest.score > 0 ? { id: pid(), name: myName(), score: save.dayBest.score } : null;
let boardAll = false;
const entryFor = all => { const v = Math.round(all ? save.best.score : save.rank?.day === today() ? save.rank.score : 0); return v > 0 ? { id: pid(), name: myName(), score: v } : null; };
function sendScore() {
  if (window.SUPA?.url) { const e = entryFor(false); if (e) supa('', { method: 'POST', body: JSON.stringify({ day: today(), name: e.name, score: e.score }) }).catch(() => toast('Skor gönderilemedi')); return; }
  if (online) for (const all of [false, true]) { const e = entryFor(all); if (e) Net.board(all ? 'all' : today(), e).catch(() => toast('Skor gönderilemedi')); }
}
async function loadBoard() {
  const list = $('boardList'); list.textContent = '';
  if (!navigator.onLine) { list.textContent = 'Dünya sıralaması için internet gerekir.'; return; }
  if (!window.SUPA?.url && !online) { list.textContent = 'Sıralama bu sayfada çalışmaz, kendi sitende açılır.'; return; }
  const nm = el('input'); nm.value = save.name || ''; nm.maxLength = 14; nm.placeholder = 'Sıralamadaki adın'; nm.onchange = () => { save.name = nm.value; persist(); $('nameIn').value = nm.value; loadBoard(); };
  list.textContent = 'Yükleniyor…';
  try {
    const rows = window.SUPA?.url ? await (await supa(`?${boardAll ? '' : `day=eq.${today()}&`}select=name,score&order=score.desc&limit=100`)).json() : await Net.board(boardAll ? 'all' : today(), entryFor(boardAll)), seen = new Set();
    list.textContent = rows.length ? '' : 'Bugün henüz skor yok. İlk sen ol.';
    const tabs = el('div', 'seg');
    for (const [v, t] of [[false, 'Bugün'], [true, 'Tüm zamanlar']]) { const b = el('button', boardAll === v ? 'sel' : '', t); b.onclick = () => { boardAll = v; loadBoard(); }; tabs.append(b); }
    list.prepend(tabs, nm);
    for (const r of rows) { const who = r.id || r.name + ':' + r.score; if (seen.has(who) || seen.size >= 50) continue; seen.add(who); const row = el('div', 'row'); row.append(el('b', '', `${seen.size}. ${r.name}${r.id === save.pid ? ' (sen)' : ''}`), el('b', '', fmt(r.score))); list.append(row); }
  } catch (e) { list.textContent = 'Sıralama alınamadı. İnternetini kontrol et.'; }
}
function progress() {
  const val = { score: score.total, dist: run.dist, drift: score.longest, kicks: run.kicks, near: run.near, runs: 1 }; let done = 0;
  for (const s of missions()) { if (s.done) continue; const m = MISSIONS[s.m]; s.best = m.sum ? s.best + val[m.id] : Math.max(s.best, val[m.id]); if (s.best >= m.n[s.tier]) { s.done = true; done++; } }
  return done;
}


/* ---------- tow truck jobs ---------- */
function newJob(done, lives = 3, total = 0) {
  const duo = mp?.race?.mode === 'tow', i = duo ? Math.max(trackIdx + 40, 75 + done * 260) : trackIdx + 50 + (Math.random() * 40 | 0), p = track.get(i), side = (duo ? done % 2 : Math.random() < .5) ? -4.8 : 4.8;
  popup('Yeni çağrı!');
  return { i, done, lives, total, x: p.x + Math.cos(p.h) * side, z: p.z - Math.sin(p.h) * side, yaw: p.h, hooked: false, hold: 0, cond: 100, left: 45, paint: ['red', 'blue', 'yellow', 'white'][done % 4] };
}
function failJob(why) {
  const t = tow; depot = null;
  if (mp?.race) { tow = newJob(t.done + 1, t.lives, t.total); tow.got = t.got || 0; popup(why, true); return; }
  if (t.lives > 1) { tow = newJob(t.done, t.lives - 1, t.total); popup(why, true); return; }
  save.towBest = Math.max(save.towBest || 0, t.done); careerRun({ tow: t.done }); tow = null; score.bank();
  $('cTitle').textContent = 'Vardiya bitti'; $('cScore').textContent = fmt(score.total); $('cDist').textContent = fmt(run.dist) + ' m'; $('cDrift').textContent = score.longest.toFixed(1) + ' sn'; $('cCoins').textContent = '+' + fmt(t.total);
  $('cMission').textContent = `${t.done} teslimat yaptın. Rekorun: ${save.towBest}`; show('crash');
}
function towStep(dt) {
  const t = tow, dx = car.x - t.x, dz = car.z - t.z, d = Math.hypot(dx, dz) || 1;
  let msg;
  if (!t.hooked) {
    t.hold = d < 7 && car.speed < 3 ? t.hold + dt : 0;
    msg = t.hold ? `Bağlanıyor %${Math.min(100, Math.round(t.hold / 1.5 * 100))}` : `Arızalı araç ${Math.max(0, Math.round((t.i - trackIdx) * S.STEP))} m ileride. Yanında dur.`;
    if (t.hold >= 1.5) { t.hooked = true; t.goal = trackIdx + 100 + t.done * 15; depot = { i: t.goal }; t.left = (100 + t.done * 15) * S.STEP / Math.min(30, 14 + t.done * 2); A.beep(880); }
    else if (trackIdx > t.i + 15) { failJob('Aracı kaçırdın'); return; }
  } else {
    t.x = car.x - dx / d * 7.4; t.z = car.z - dz / d * 7.4; t.yaw = Math.atan2(dx, dz); t.left -= dt;
    msg = `Servise ${Math.max(0, (t.goal - trackIdx) * S.STEP)} m, araç sağlığı %${t.cond}, ${'süre ' + Math.ceil(t.left) + ' sn'}, hak ${t.lives}`;
    if (t.left <= 0 || t.cond <= 0) { failJob(t.cond <= 0 ? 'Araç hurda oldu' : 'Geç kaldın'); return; }
    if (trackIdx >= t.goal) {
      const pay = Math.round((250 + t.done * 50) * t.cond / 100) + 100;
      const won = Math.round(pay * bonus('garage')); earn(won); persist(); A.beep(1040); tow = newJob(t.done + 1, t.lives, t.total + won); tow.got = (t.got || 0) + 1;
      if (mp?.race && tow.got >= DUO_GOAL) { finishRace(); return; }
       popup(`Teslim edildi +${won} ◆`); return;
    }
  }
  txt('towBox', msg);
}
/* ---------- service building: x = away from the road, z = along it ---------- */
let depot = null, depotParts = null;
function buildDepot() {
  const g = () => new Geo(), wall = g(), roof = g(), trim = g(), dark = g(), glass = g(), lamp = g(), yard = g(), sign = g(), side = g();
  wall.box(2.2, 2.6, 0, 4, 5.2, 18); roof.box(2.1, 5.35, 0, 4.6, .3, 18.8); trim.box(.12, 4.05, 0, .2, .35, 18.1);
  for (const z of [-5.4, -.8, 3.8]) { dark.box(.16, 1.7, z, .1, 3.4, 3.8); for (let y = .5; y < 3.4; y += .55) wall.box(.08, y, z, .06, .07, 3.6); lamp.box(-.05, 3.65, z, .25, .16, 1.2); }
  glass.box(.15, 1.9, 7.3, .1, 2.2, 2.4);
  yard.quad([-3, .025, -10], [0, .025, -10], [0, .025, 10], [-3, .025, 10], [0, 0, 2, 8], [0, 1, 0]);
  sign.quad([-.1, 5.6, -5], [-.1, 5.6, 5], [-.1, 8.1, 5], [-.1, 8.1, -5], [0, 1, 1, 0], [-1, 0, 0]);
  trim.box(.6, 4, -10.5, .3, 8, .3);
  side.quad([2.8, 6.4, -10.7], [-1.2, 6.4, -10.7], [-1.2, 8.4, -10.7], [2.8, 8.4, -10.7], [0, 1, 1, 0], [0, 0, -1]);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#ff5a1f'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'italic 900 58px "Arial Black", Arial, sans-serif'; x.fillText('ÇEKİCİ SERVİS 7/24', 256, 66, 480);
  const tex = R.texture(c, true, false), part = (geo, o) => ({ mesh: geo.make(R), rough: .7, ...o });
  return [part(wall, { color: [.5, .52, .55, 1] }), part(roof, { color: [.05, .05, .06, 1] }), part(trim, { color: [.9, .1, .01, 1] }), part(dark, { color: [.04, .05, .07, 1], metal: .6, rough: .4 }),
    part(glass, { color: [.03, .1, .14, 1], metal: .8, rough: .15, emis: [1, .8, .5] }), part(lamp, { color: [1, .8, .5, 1], emis: [4, 3, 1.6] }), part(yard, { color: [.16, .16, .17, 1] }),
    part(sign, { tex, emis: [.35, .35, .35] }), part(side, { tex, emis: [.35, .35, .35] })];
}
function depotDraws(out, ox, oz) {
  if (!depot || trackIdx > depot.i + 60 || depot.i - trackIdx > 110) return;
  const p = track.get(depot.i), model = M.mul(M.trans(p.x + Math.cos(p.h) * 10.6 - ox, 0, p.z - Math.sin(p.h) * 10.6 - oz), M.rotY(p.h));
  for (const d of depotParts || (depotParts = buildDepot())) out.push({ ...d, model });
}

/* ---------- level and daily reward ---------- */
const level = () => 1 + Math.floor(Math.sqrt((save.xp || 0) / 500));
const RANKS = [[15, 'Efsane', 'gold'], [8, 'Usta', 'silver'], [4, 'Kalfa', 'blue'], [1, 'Çaylak']];
const rank = () => RANKS.find(r => level() >= r[0])[1];
function grantRanks() { for (const [l, , paint] of RANKS) if (paint && level() >= l && !save.own.paint.includes(paint)) save.own.paint.push(paint); }
function earn(c) { const before = level(); save.coins += c; save.xp = (save.xp || 0) + c; grantRanks(); if (level() > before) { save.coins += 500; toast(`Seviye ${level()}! +500 ◆`); } }
function dailyReward() {
  const day = today(); if (save.login === day) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  save.streak = save.login === y.getFullYear() * 10000 + (y.getMonth() + 1) * 100 + y.getDate() ? (save.streak || 0) + 1 : 1;
  const gift = 200 * Math.min(7, save.streak); save.login = day; save.coins += gift; persist();
  show('menu'); toast(`${save.streak}. gün serisi: +${fmt(gift)} ◆`);
}

/* ---------- multiplayer ---------- */
const online = !/claude|anthropic/.test(location.hostname) && location.protocol !== 'file:';
const num = (v, lim = 1e7) => Number.isFinite(v) ? clamp(v, -lim, lim) : 0;
const myName = () => (save.name || '').trim().slice(0, 14) || 'Sürücü ' + pid().slice(0, 4);
const hostId = () => { const c = [...mp.players].filter(([, p]) => p.owner).map(([id]) => id); if (mp.owner) return mp.net.id; return c[0] || [mp.net.id, ...mp.players.keys()].sort()[0]; };
const hello = () => mp && mp.net.send({ t: 'hi', name: myName(), car: carId(), plane: save.sel.plane, paint: save.sel.paint, rim: save.sel.rim, plate: save.plate || '', owner: mp.owner, racing: !!mp.race });
let joining = false;
async function joinRoom(code) {
  if (joining) return; joining = true; $('lobbyMsg').textContent = 'Bağlanıyor…';
  try {
    const net = await Net.open(code, onNet, () => { if (mp && mp.net === net) { leaveRoom(); newWorld(); show('lobby'); $('lobbyMsg').textContent = 'Bağlantı koptu. Tekrar katıl.'; } });
    mp = { net, owner: !code, players: new Map(), race: null, seq: 0, joined: performance.now() };
    hello(); mp.beat = setInterval(beat, 1000); $('lobbyMsg').textContent = '';
  } catch (e) { $('lobbyMsg').textContent = e.message; }
  joining = false; if (screen === 'lobby') renderLobby();
}
function leaveRoom() {
  if (!mp) return; clearInterval(mp.beat); clearInterval(mp.tx); mp.net.send({ t: 'bye' }); const n = mp.net; mp = null; setTimeout(() => n.close(), 150); $('tags').textContent = '';
}
function drop(id) { const p = mp.players.get(id); if (p) { p.tag.remove(); mp.players.delete(id); } }
function beat() {
  if (!mp) return; hello();
  const now = performance.now(); let changed = false;
  for (const [id, p] of mp.players) if (now - p.seen > 9000) { drop(id); changed = true; }
  if (screen === 'lobby') renderLobby(); if (changed && screen === 'results') renderResults();
}
function onNet(id, m) {
  if (!mp) return;
  let p = mp.players.get(id);
  if (m.t === 'bye') { if (p) { drop(id); if (screen === 'lobby') renderLobby(); } return; }
  if (!p) {
    if (m.t !== 'hi' || mp.players.size >= 12) return;
    p = { tag: el('div', 'tag3d'), states: [], score: 0, final: null }; $('tags').append(p.tag); mp.players.set(id, p); hello();
  }
  p.seen = performance.now();
  if (m.t === 'hi') {
    p.plane = Object.hasOwn(PLANES, m.plane) ? m.plane : 'cessna'; getModel(p.plane).catch(() => {});
    p.name = String(m.name || 'Sürücü').slice(0, 14); p.car = Object.hasOwn(CARS, m.car) ? m.car : 'challenger'; getModel(p.car).catch(() => {}); p.plate = String(m.plate || '').slice(0, 10); p.paint = String(m.paint); p.rim = String(m.rim); p.owner = !!m.owner; p.racing = !!m.racing;
    p.tag.textContent = p.name; if (screen === 'lobby') renderLobby();
  } else if (m.t === 'start') {
    if (id === hostId() && !mp.race && Array.isArray(m.ids) && m.ids.includes(mp.net.id) && Object.hasOwn(THEMES, m.map) && Object.hasOwn(MODES, m.mode)) { if (carMode(m.mode)) beginRace(m); else beginFlight(m); }
  } else if (m.t === 's') {
    p.states.push({ at: performance.now(), y: num(m.y, 2000), vy: num(m.vy, 200), x: num(m.x), z: num(m.z), yaw: num(m.a, 100), vx: num(m.vx, 120), vz: num(m.vz, 120), delta: num(m.d, 1.5), slip: num(m.k, 3) });
    if (p.states.length > 4) p.states.shift(); p.score = num(m.p, 1e9);
  } else if (m.t === 'end') { p.final = num(m.p, 1e9); p.score = p.final; if (mp.race?.mode === 'tow' && p.final >= DUO_GOAL * 1e4) { toast(`${p.name} ${DUO_GOAL} teslimatı tamamladı`); finishRace(); } if (screen === 'results') renderResults(); }
  else if (m.t === 'q' && QUICK[m.i]) popup(`${p.name}: ${QUICK[m.i]}`);
}
const MODES = { drift: 'Araba drift', race: 'Uçak yarışı', free: 'Uçak serbest', cargo: 'Uçak kargo', tow: 'İkili çekici' };
const carMode = m => m === 'drift' || m === 'tow';
const DUO_GOAL = 5, raceText = v => (mp?.race || mp?.last)?.mode === 'tow' ? `${Math.floor(v / 1e4)}/${DUO_GOAL} teslimat · ${fmt(v % 1e4)} ◆` : fmt(v);
const raceScore = () => mp.race.mode === 'tow' ? (tow ? (tow.got || 0) * 1e4 + Math.min(9999, tow.total) : 0) : Math.round(score.total + score.chain * score.mult);
async function openFlight(start) {
  A.init();
  if (!models.cessna) toast('Uçak indiriliyor…');
  try { if (save.sel.plane !== 'cessna') await getModel(save.sel.plane); await getModel('cessna', k => toast(`Uçak indiriliyor… %${Math.round(k * 100)}`)); } catch (e) { toast('Uçak indirilemedi, tekrar dene'); return false; }
  $('toast').hidden = true; start(); return true;
}
let lastSolo = 'free';
function flySolo(mode) { if (mode === 'airline' && !models.b747) { toast('Yolcu uçağı indiriliyor…'); getModel('b747').then(() => flySolo(mode)).catch(() => toast('Uçak indirilemedi')); return; } openFlight(() => { lastSolo = mode; flight.start({ mode, seed: (Math.random() * 1e6 | 0) + 1, slot: 0 }); show('fly'); }); }
function flightResult(title, rows) {
  $('fcTitle').textContent = title; const g = $('fcGrid'); g.textContent = '';
  for (const [k, v] of rows) { const d = el('div'); d.append(el('small', '', k), el('b', '', v)); g.append(d); }
  show('fcrash');
}
function mpFlightFinish(time, rings, coins) {
  clearInterval(mp.tx);
  mp.myFinal = time ? Math.round(1e7 - time * 100) : rings; mp.net.send({ t: 'end', p: mp.myFinal }); mp.last = mp.race; mp.race = null; hello();
  $('rCoins').textContent = `+${fmt(coins)} jeton kazandın`; show('results'); flight.show(); screen = 'results'; renderResults();
}
function beginFlight(m) {
  const ids = m.ids.slice(0, MAXP);
  mp.race = { mode: m.mode, seed: num(m.seed), map: m.map, ids, slot: Math.max(0, ids.indexOf(mp.net.id)), end: m.mode !== 'free' ? performance.now() + 363000 : Infinity };
  for (const p of mp.players.values()) { p.states = []; p.score = 0; p.final = null; p.fpos = null; }
  openFlight(() => {
    if (!mp || !mp.race) return;
    if (THEMES[m.map]) save.sel.map = m.map;
    flight.start({ mode: m.mode, seed: mp.race.seed, slot: mp.race.slot, mp: true }); show('fly');
    clearInterval(mp.tx); mp.tx = setInterval(sendState, 90); hello();
  });
}
function hostStart() {
  if (!mp || mp.race || hostId() !== mp.net.id) return;
  const ids = [mp.net.id, ...[...mp.players].filter(([, p]) => !p.racing).map(([i]) => i)].slice(0, MAXP);
  const msg = { t: 'start', mode: save.mpMode || 'drift', seed: (Math.random() * 1e6 | 0) + 1, map: save.sel.map, dur: save.raceDur || 120, ids };
  mp.net.send(msg); if (carMode(msg.mode)) beginRace(msg); else beginFlight(msg);
}
function beginRace(m) {
  const dur = clamp(num(m.dur) || 120, 30, 600), ids = m.ids.slice(0, MAXP);
  mp.race = { mode: m.mode === 'tow' ? 'tow' : 'drift', seed: num(m.seed), map: m.map, ids, slot: Math.max(0, ids.indexOf(mp.net.id)), end: performance.now() + (dur + 3) * 1000, dur };
  for (const p of mp.players.values()) { p.states = []; p.score = 0; p.final = null; }
  startRun(mp.race);
  clearInterval(mp.tx); mp.tx = setInterval(sendState, 90); hello();
}
function sendState() {
  if (!mp || !mp.race) return;
  if (!carMode(mp.race.mode)) { const s = flight.state(); for (const k in s) s[k] = Math.round(s[k] * 100) / 100; mp.net.send({ t: 's', ...s }); return; }
  const sy = Math.sin(car.yaw), cy = Math.cos(car.yaw), r = v => Math.round(v * 100) / 100;
  mp.net.send({ t: 's', x: r(car.x), z: r(car.z), a: r(car.yaw), vx: r(sy * car.u + cy * car.v), vz: r(cy * car.u - sy * car.v), d: r(car.delta), k: r(car.slip), p: raceScore() });
}
function respawn() {
  const p = track.get(trackIdx); car.x = p.x; car.z = p.z; car.yaw = p.h; car.u = car.v = car.r = 0; score.lose(); popup('ÇARPTIN', true);
  run.hitCd = 1; lastSkid = [null, null];
}
/* where a remote car is now, extrapolated from its last packet */
function remoteState(p, now) {
  const n = p.states.length; if (!n) return null;
  const s = p.states[n - 1], dt = Math.min(.35, (now - s.at) / 1000);
  const tx = s.x + s.vx * dt, tz = s.z + s.vz * dt;
  if (!p.pos || Math.hypot(tx - p.pos.x, tz - p.pos.z) > 15) p.pos = { x: tx, z: tz, yaw: s.yaw, t: now, spin: 0 };
  const k = 1 - Math.exp(-(now - p.pos.t) / 60); p.pos.t = now;
  p.pos.x += (tx - p.pos.x) * k; p.pos.z += (tz - p.pos.z) * k; p.pos.yaw += Math.atan2(Math.sin(s.yaw - p.pos.yaw), Math.cos(s.yaw - p.pos.yaw)) * k;
  p.pos.spin = (p.pos.spin + Math.hypot(s.vx, s.vz) / .365 * .016) % 6.283;
  return { x: p.pos.x, z: p.pos.z, yaw: p.pos.yaw, delta: s.delta, slip: s.slip, spin: p.pos.spin };
}
function remoteCars(draws, ox, oz, vp, night) {
  if (!mp || !mp.race) return;
  const now = performance.now();
  for (const [id, p] of mp.players) {
    const s = mp.race.ids.includes(id) ? remoteState(p, now) : null;
    if (!s) { p.tag.hidden = true; continue; }
    const x = s.x - ox, z = s.z - oz;
    if (Math.hypot(x, z) < 250) carDraws(draws, [x, z], { yaw: s.yaw, pitch: 0, roll: 0, delta: s.delta, spin: [s.spin, s.spin], night, car: p.car, paint: p.paint, rim: p.rim, plate: p.plate });
    if (s.slip > .2 && Math.random() < .5 && smoke.length < 220) smoke.push({ x: s.x - Math.sin(s.yaw) * 1.6, y: .3, z: s.z - Math.cos(s.yaw) * 1.6, vx: Math.random() - .5, vy: .8, vz: Math.random() - .5, t: 0, life: 1.2, s: .6, c: [.8, .8, .82], a: .18 });
    const w = vp[3] * x + vp[7] * 2.1 + vp[11] * z + vp[15];
    p.tag.hidden = w <= 0;
    if (w > 0) { p.tag.style.left = ((vp[0] * x + vp[4] * 2.1 + vp[8] * z + vp[12]) / w * .5 + .5) * 100 + '%'; p.tag.style.top = (.5 - (vp[1] * x + vp[5] * 2.1 + vp[9] * z + vp[13]) / w * .5) * 100 + '%'; }
  }
}
function ranking() {
  const rows = [{ name: myName(), score: mp.race ? raceScore() : mp.myFinal, me: true, done: true }];
  for (const [id, p] of mp.players) if ((mp.race || mp.last).ids.includes(id)) rows.push({ name: p.name, score: p.score, done: p.final != null });
  return rows.sort((a, b) => b.score - a.score);
}
function raceHud() {
  const left = Math.max(0, Math.ceil((mp.race.end - performance.now()) / 1000));
  txt('mpTime', `${Math.floor(Math.min(left, mp.race.dur) / 60)}:${String(Math.min(left, mp.race.dur) % 60).padStart(2, '0')}`);
  const text = ranking().map((r, i) => `${i + 1}. ${r.name}  ${raceText(r.score)}`).join('\n');
  txt('mpBoard', text);
}
function finishRace() {
  score.bank(); clearInterval(mp.tx);
  const final = raceScore(); mp.myFinal = final; mp.net.send({ t: 'end', p: final }); mp.last = mp.race; mp.race = null;
  const coins = Math.floor(score.total / 40) + Math.floor(run.dist / 12);
  save.coins += coins; save.best.score = Math.max(save.best.score, score.total); save.best.dist = Math.max(save.best.dist, Math.round(run.dist)); save.best.drift = Math.max(save.best.drift, score.longest);
  progress(); persist(); hello(); pointers.clear(); refreshPads();
  $('rCoins').textContent = `+${fmt(coins)} jeton kazandın`; show('results'); renderResults();
}
function renderResults() {
  const list = $('rList'); list.textContent = '';
  const cargo = mp && mp.last && mp.last.mode === 'cargo', air = cargo || (mp && mp.last && mp.last.mode === 'race'), show_ = v => !air ? raceText(v) : v > 1000 ? `${((1e7 - v) / 100).toFixed(1)} sn` : cargo ? `${v}/8 paket` : `${v}/${flight.RINGS} halka`;
  ranking().forEach((r, i) => { const row = el('div', 'row'); row.append(el('b', '', `${i + 1}. ${r.name}${r.me ? ' (sen)' : ''}`), el('b', '', r.done ? show_(r.score) : show_(r.score) + ' …')); list.append(row); });
}
function renderLobby() {
  const inRoom = !!mp;
  $('lobbyOff').hidden = online; $('lobbyJoin').hidden = !online || inRoom; $('lobbyRoom').hidden = !inRoom;
  if (!inRoom) return;
  $('roomCode').textContent = mp.net.code;
  const list = $('roomList'); list.textContent = '';
  const me = mp.net.id, host = hostId();
  const all = [[me, { name: myName(), racing: false }], ...mp.players];
  all.forEach(([id, p], i) => { const row = el('div', 'row'); row.append(el('b', '', p.name + (id === me ? ' (sen)' : '')), el('small', '', p.racing ? 'Yarışta' : id === host ? 'Oda sahibi' : i >= MAXP ? 'İzleyici' : 'Hazır')); list.append(row); });
  const isHost = host === me;
  document.querySelectorAll('[data-mode]').forEach(b => b.className = b.dataset.mode === (save.mpMode || 'drift') ? 'sel' : '');
  $('durRow').hidden = !carMode(save.mpMode || 'drift');
  $('hostBox').hidden = !isHost; $('waitMsg').hidden = isHost;
  const maps = $('raceMaps'), sig = save.own.map.join() + save.sel.map;
  if (maps.dataset.sig !== sig) { maps.dataset.sig = sig; maps.textContent = '';
  for (const k of save.own.map) { const b = el('button', save.sel.map === k ? 'sel' : '', THEMES[k].name); b.onclick = () => { if (save.sel.map === k) return; save.sel.map = k; persist(); newWorld(); renderLobby(); }; maps.append(b); } }
  document.querySelectorAll('[data-dur]').forEach(b => b.className = Number(b.dataset.dur) === (save.raceDur || 120) ? 'sel' : '');
}
$('nameIn').value = save.name || '';
$('nameIn').addEventListener('input', e => { save.name = e.target.value; persist(); });
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { save.mpMode = b.dataset.mode; persist(); renderLobby(); });
$('btnCreate').onclick = () => { A.init(); joinRoom(null); };
$('btnJoin').onclick = () => { A.init(); const c = $('codeIn').value.trim(); if (c) joinRoom(c); else $('lobbyMsg').textContent = 'Arkadaşının oda kodunu yaz.'; };
$('btnStart').onclick = () => hostStart();
$('btnLeave').onclick = () => { leaveRoom(); renderLobby(); };
document.querySelectorAll('[data-dur]').forEach(b => b.onclick = () => { save.raceDur = Number(b.dataset.dur); persist(); renderLobby(); });
$('btnCopy').onclick = () => {
  const link = location.origin + location.pathname + '?oda=' + mp.net.code;
  const shown = () => { const i = $('linkOut'); i.hidden = false; i.value = link; i.select(); };
  navigator.clipboard ? navigator.clipboard.writeText(link).then(() => toast('Bağlantı kopyalandı'), shown) : shown();
};
addEventListener('pagehide', () => { if (mp) mp.net.send({ t: 'bye' }); });

/* ---------- menus ---------- */
function show(name) {
  if (name !== 'market') endPreview();
  if (name === 'menu') { policeMode = false; police = null; towMode = false; daily = false; tow = null; $('mLvl').textContent = `${level()} ${rank()}`; }
  if (name === 'crash') $('btnDare').hidden = !daily;
  if (name === 'board') loadBoard();
  if (name === 'company') renderCompany();
  $('towBox').hidden = !(name === 'play' && (tow || police));
  if (name === 'career') renderCareer();
  screen = name;
  document.querySelectorAll('.screen').forEach(e => e.hidden = e.id !== name);
  $('hud').hidden = !(name === 'play');
  $('tags').hidden = !(name === 'play' || name === 'fly');
  $('fhud').hidden = name !== 'fly';
  if (name !== 'fly' && flight) flight.release();
  if (name === 'flymenu') { $('airBest').textContent = save.best.air ? `${save.best.air / 60 | 0}:${(save.best.air % 60).toFixed(1).padStart(4, '0')}` : '–'; }
  if (name === 'fpause') { const on = !!(mp && mp.race); $('fpTitle').textContent = on ? 'Oturum sürüyor' : 'Duraklatıldı'; $('fpRestart').hidden = on; }
  document.querySelectorAll('.coins').forEach(e => e.textContent = fmt(save.coins));
  if (name === 'menu') { $('mBest').textContent = fmt(save.best.score); $('mDist').textContent = fmt(save.best.dist) + ' m'; $('mMap').textContent = THEMES[save.sel.map].name; const n = missions().filter(m => m.done).length; $('mBadge').textContent = n; $('mBadge').hidden = !n; }
  if (name === 'garage') renderGarage();
  if (name === 'market') renderMarket();
  if (name === 'missions') renderMissions();
  if (name === 'settings') renderSettings();
  if (name === 'lobby') renderLobby();
  if (name === 'pause') { const racing = !!(mp && mp.race); $('pTitle').textContent = racing ? 'Yarış sürüyor' : 'Duraklatıldı'; $('pRestart').hidden = racing; $('pMenu').textContent = racing ? 'Yarıştan ayrıl' : 'Ana menü'; }
  if (name === 'play') { $('mpBox').hidden = !(mp && mp.race); run.acc = 0; hudCache.hSpeed = null; document.body.dataset.steer = save.opt.steer; $('btnGas').hidden = save.opt.autoGas; }
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function buy(cost) { if (save.coins < cost) { toast(`${fmt(cost - save.coins)} jeton daha gerekiyor`); return false; } save.coins -= cost; A.init(); A.beep(990); return true; }
let toastT = 0;
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 1800); }

function renderGarage() {
  const list = $('upList'); list.textContent = '';
  for (const [k, name, desc] of UPGRADES) {
    const lv = save.up[k], row = el('div', 'row'), info = el('div', 'info');
    info.append(el('b', '', name), el('small', '', desc));
    const bar = el('div', 'levels'); for (let i = 0; i < 5; i++) bar.append(el('i', i < lv ? 'on' : '')); info.append(bar);
    const b = el('button', 'buy', lv >= 5 ? 'Tam' : fmt(COST[lv]) + ' ◆'); b.disabled = lv >= 5;
    b.onclick = () => { if (!buy(COST[lv])) return; save.up[k]++; persist(); newSpec(); show('garage'); };
    row.append(info, b); list.append(row);
  }
  const s = S.carSpec(save.up, CARS[carId()].tune);
  $('specs').textContent = `${CARS[carId()].name} · ${Math.round(s.power / 745.7)} bg · ${Math.round(s.lock * 57.3)}° direksiyon açısı`;
}
function newSpec() { const spec = S.carSpec(save.up, CARS[carId()].tune), g = THEMES[save.sel.map].grip || 1; spec.gripF *= g; spec.gripR *= g; car.spec = spec; }

let tab = 'car';
async function useCar(id) {
  show('market');
  if (!models[id]) toast('Araba indiriliyor…');
  try { await getModel(id, k => { if (save.sel.car === id) toast(`Araba indiriliyor… %${Math.round(k * 100)}`); }); }
  catch (e) { toast('Araba indirilemedi, tekrar dene'); return; }
  if (save.sel.car === id) { newSpec(); toast(CARS[id].name + ' hazır'); }
}
function wear(cat, id) {
  const changed = save.sel[cat] !== id; save.sel[cat] = id; persist();
  if (cat === 'car') { useCar(id); return; }
  if (cat === 'plane') getModel(id).catch(() => toast('Uçak indirilemedi'));
  if (cat === 'map' && changed) newWorld();
  show('market');
}
function endPreview() {
  if (!pv) return; const { cat, old } = pv; save.sel[cat] = old; pv = null;
  if (cat === 'map') newWorld(); if (cat === 'car') newSpec();
}
function renderBuy() {
  const bar = $('pvBar'); bar.hidden = !pv; if (!pv) return;
  const it = item(pv.cat, pv.id); $('pvName').textContent = it[1];
  $('pvBuy').textContent = `Satın al ${fmt(it[3])} ◆`;
  $('pvBuy').onclick = () => { if (!buy(it[3])) return; save.own[pv.cat].push(pv.id); pv = null; persist(); show('market'); };
}
function renderMarket() {
  renderBuy();
  const tabs = $('tabs'); tabs.textContent = '';
  for (const k in SHOP) { const b = el('button', k === tab ? 'sel' : '', SHOP[k].title); b.onclick = () => { endPreview(); tab = k; show('market'); }; tabs.append(b); }
  const grid = $('shopGrid'); grid.textContent = '';
  for (const [id, name, color, price, sub] of SHOP[tab].items) {
    const owned = price === 0 || save.own[tab].includes(id), trying = pv && pv.cat === tab && pv.id === id;
    const sel = (pv && pv.cat === tab ? pv.old : save.sel[tab]) === id, b = el('button', 'card' + (sel || trying ? ' sel' : ''));
    if (tab !== 'map' && tab !== 'car' && tab !== 'plane') { const sw = el('span', 'swatch' + (color ? '' : ' none')); if (color) sw.style.background = '#' + color; b.append(sw); }
    b.append(el('b', '', name)); if (sub) b.append(el('small', '', sub));
    b.append(el('em', '', sel ? 'Takılı' : owned ? 'Kullan' : trying ? 'Önizleniyor' : fmt(price) + ' ◆'));
    b.onclick = () => { if (owned) { endPreview(); wear(tab, id); } else { endPreview(); pv = { cat: tab, id, old: save.sel[tab] }; wear(tab, id); } };
    grid.append(b);
  }
}
function renderMissions() {
  const list = $('misList'); list.textContent = '';
  const items = missions(), day = save.daily.day;
  $('misReset').textContent = `Yeni görevlere ${untilMidnight()}`;
  items.forEach(s => {
    const m = MISSIONS[s.m], goal = m.n[s.tier], row = el('div', 'row'), info = el('div', 'info');
    info.append(el('b', '', m.t(goal)), el('small', '', `${m.sum ? 'Toplam' : 'En iyin'}: ${fmt(Math.min(s.best, goal))} / ${fmt(goal)}`));
    const bar = el('div', 'bar'), fill = el('i'); fill.style.width = Math.min(100, s.best / goal * 100) + '%'; bar.append(fill); info.append(bar);
    const b = el('button', 'buy', s.claimed ? 'Alındı' : fmt(m.r[s.tier]) + ' ◆'); b.disabled = !s.done || s.claimed;
    b.onclick = () => { if (today() !== day) { show('missions'); return; } s.claimed = true; save.coins += m.r[s.tier]; A.init(); A.beep(990); persist(); show('missions'); };
    row.append(info, b); list.append(row);
  });
}
/* refresh the list and its countdown while it is open, including across midnight */
setInterval(() => { if (screen === 'missions') renderMissions(); }, 30000);
const OPTS = [['quality', 'Görüntü kalitesi', [['auto', 'Otomatik'], ['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek']]], ['sound', 'Ses', [[true, 'Açık'], [false, 'Kapalı']]], ['assist', 'Drift yardımı', [['low', 'Az'], ['mid', 'Orta'], ['high', 'Çok']]], ['steer', 'Dokunmatik direksiyon', [['buttons', 'Tuşlar'], ['drag', 'Kaydırma']]], ['autoGas', 'Otomatik gaz', [[true, 'Açık'], [false, 'Kapalı']]], ['cam', 'Kamera', [[0, 'Yakın'], [1, 'Uzak'], [2, 'Tepeden']]]];
/* touch buttons: positions are stored as a fraction of the screen (button centre), so rotating keeps them on screen */
const PADS = { car: [['left', '[data-pad=left]', '◀'], ['right', '[data-pad=right]', '▶'], ['hand', '#btnHand', 'EL FRENİ'], ['kick', '#btnKick', 'DEBRİYAJ'], ['brake', '#btnBrake', 'FREN'], ['gas', '#btnGas', 'GAZ']], fly: [['thr', '#throttle', 'GAZ KOLU'], ['fbrake', '#fBrake', 'FREN'], ['fdrop', '#fDrop', 'BIRAK']] };
function place(e, pos) { Object.assign(e.style, pos ? { position: 'fixed', left: pos[0] * 100 + '%', top: pos[1] * 100 + '%', right: 'auto', bottom: 'auto', margin: '0', translate: '-50% -50%' } : { position: '', left: '', top: '', right: '', bottom: '', margin: '', translate: '' }); }
function applyLayout() {
  for (const [k, sel] of [...PADS.car, ...PADS.fly]) {
    const e = document.querySelector(sel); if (e.dataset.css === undefined) e.dataset.css = e.getAttribute('style') || '';
    e.setAttribute('style', e.dataset.css); if (save.pads?.[k]) place(e, save.pads[k]);
  }
}
function defaultPos(k) {
  const W = innerWidth, H = innerHeight, s = Math.max(62, Math.min(92, Math.min(W, H) * .13)), th = Math.min(220, H * .46), low = H - 14 - s / 2, up = low - s - 10, r = W - 16 - s / 2;
  const [x, y] = { left: [16 + s / 2, low], right: [26 + s * 1.5, low], hand: [r - s - 10, up], kick: [r, up], brake: [r - s - 10, low], gas: [r, low], thr: [W - 48, H - 14 - th / 2], fbrake: [W - 98 - s / 2, low], fdrop: [W - 98 - s / 2, H - 120 - s / 2] }[k];
  return [x / W, y / H];
}
function editPads(group) {
  $('padEdit')?.remove();
  const box = el('div'); box.id = 'padEdit';
  const bar = el('div', 'bar2'), btn = (t, fn, sel) => { const b = el('button', sel ? 'sel' : '', t); b.onclick = fn; bar.append(b); };
  btn('Araba', () => editPads('car'), group === 'car'); btn('Uçak', () => editPads('fly'), group === 'fly');
  btn('Sıfırla', () => { for (const [k] of PADS[group]) delete save.pads?.[k]; persist(); applyLayout(); editPads(group); });
  btn('Bitti', () => box.remove());
  box.append(bar, el('p', '', 'Tuşu basılı tut ve istediğin yere sürükle.'));
  for (const [k, , label] of PADS[group]) {
    const d = el('div', 'pad' + (k === 'thr' ? ' lever' : ''), label); place(d, save.pads?.[k] || defaultPos(k)); box.append(d);
    d.onpointerdown = e => {
      e.preventDefault(); d.setPointerCapture(e.pointerId); d.classList.add('on');
      const r = d.getBoundingClientRect(), gx = e.clientX - r.left - r.width / 2, gy = e.clientY - r.top - r.height / 2;
      d.onpointermove = m => {
        const x = Math.max(r.width / 2, Math.min(innerWidth - r.width / 2, m.clientX - gx)), y = Math.max(r.height / 2, Math.min(innerHeight - r.height / 2, m.clientY - gy));
        (save.pads || (save.pads = {}))[k] = [x / innerWidth, y / innerHeight]; place(d, save.pads[k]);
      };
      d.onpointerup = d.onpointercancel = () => {
        d.onpointermove = null; d.classList.remove('on');
        /* pin the whole group, so moving one button never shifts the others */
        for (const [key] of PADS[group]) (save.pads || (save.pads = {}))[key] ||= defaultPos(key);
        persist(); applyLayout();
      };
    };
  }
  document.body.append(box);
}
function renderSettings() {
  setTimeout(() => { const row = el('div', 'row opt'), i = el('input'); i.value = save.plate || ''; i.maxLength = 10; i.placeholder = '34 ABC 123'; i.oninput = () => { save.plate = i.value.toLocaleUpperCase('tr'); persist(); }; row.append(el('b', '', 'Plaka yazısı'), i); $('optList').append(row); });
  const list = $('optList'); list.textContent = '';
  for (const [k, name, vals] of OPTS) {
    const row = el('div', 'row opt'), seg = el('div', 'seg'); row.append(el('b', '', name), seg);
    for (const [v, label] of vals) { const b = el('button', save.opt[k] === v ? 'sel' : '', label); b.onclick = () => { save.opt[k] = v; persist(); if (k === 'quality') resize(); renderSettings(); }; seg.append(b); }
    list.append(row);
  }
  const edit = el('button', 'buy', 'Tuşların yerini ayarla'); edit.onclick = () => editPads('car'); list.prepend(edit);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  A.init(); const go = b.dataset.go;
  if (go === 'flyfree' || go === 'flyrace' || go === 'flycargo') return flySolo({ flyfree: 'free', flyrace: 'race', flycargo: 'cargo' }[go]);
  if (go === 'flyairline') return flySolo('airline');
  if (go === 'frestart') return flySolo(lastSolo);
  if (go === 'fresume') return show('fly');
  if (go === 'fpausebtn') return show('fpause');
  if (go === 'fcambtn') return flight.cycleCam();
  if (go === 'flymenu') { if (mp && mp.race) leaveRoom(); openFlight(() => { flight.show(); show('flymenu'); }); return; }
  if (go === 'menu' && FLY.includes(screen)) { leaveRoom(); newWorld(); return show('menu'); }
  if (mp && (go === 'menu' || go === 'start' || go === 'garage')) { leaveRoom(); newWorld(); if (go === 'menu') { show('menu'); return; } }
  if (go === 'start' || go === 'restart') startRun();
  else if (go === 'resume') show('play');
  else if (go === 'pausebtn') show('pause');
  else if (go === 'cambtn') cycleCam();
  else if (go === 'menu') { if (screen === 'pause' || screen === 'crash') newWorld(); show('menu'); }
  else { if (screen === 'crash') newWorld(); show(go); }
});

/* ---------- boot ---------- */
let scale = 1;
/* phones and computers with little memory or few cores start on the low setting */
const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
const quality = () => save.opt.quality === 'auto' ? (weak ? 'low' : touch ? 'mid' : 'high') : save.opt.quality;
/* multiplayer and the world ranking need a connection; everything else works offline */
function netState() {
  const off = !navigator.onLine, b = document.querySelector('[data-go=lobby]');
  b.disabled = off; b.textContent = off ? 'Çok oyunculu (internet yok)' : 'Çok oyunculu';
  if (off && (mp || screen === 'lobby')) { if (mp) leaveRoom(); newWorld(); show('playmenu'); toast('İnternet kesildi, çok oyunculu kapandı'); }
}
addEventListener('offline', netState); addEventListener('online', () => { netState(); sendScore(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
function resize() {
  const q = quality();
  const dpr = Math.min(devicePixelRatio || 1, { low: .75, mid: 1.25, high: 2 }[q]) * scale;
  canvas.width = Math.max(2, Math.round(canvas.clientWidth * dpr)); canvas.height = Math.max(2, Math.round(canvas.clientHeight * dpr));
  if (R) R.setShadow({ low: 0, mid: 1024, high: 2048 }[q]);
}
addEventListener('resize', resize);
let last = 0, slow = 0;
function loop(now) {
  const raw = (now - last) / 1000 || .016; last = now; const dt = Math.min(.05, raw);
  /* lower the render resolution if the device cannot keep up */
  if (save.opt.quality === 'auto' && (screen === 'play' || screen === 'fly')) { slow = raw > 1 / 38 ? slow + 1 : Math.max(0, slow - 1); if (slow > 60 && scale > .45) { scale *= .85; slow = 0; resize(); } }
  update(dt); render(dt);
  requestAnimationFrame(loop);
}
(async function boot() {
  try {
    R = Renderer(canvas); resize();
    world = World(R);
    if (!Object.hasOwn(CARS, save.sel.car)) save.sel.car = 'challenger';
    await getModel('challenger', k => $('loadBar').style.width = k * 100 + '%');
    if (save.sel.car !== 'challenger') { $('loadText').textContent = 'Araban hazırlanıyor…'; await getModel(save.sel.car, k => $('loadBar').style.width = k * 100 + '%').catch(() => {}); }
    flight = Flight({ R, A, $, save, persist, keys, fmt, popup, result: flightResult, mpFinish: mpFlightFinish, mp: () => mp, tex: k => world.tex[k], planeModel: () => models[save.sel.plane] || models.cessna, modelOf: id => models[id] || models.cessna, look: () => look, lite: () => quality() === 'low', sky, bonus, wind: () => wxNow() === 'storm' ? 1 : 0 });
    newWorld(); show('menu'); netState(); dailyReward(); grantRanks(); applyLayout(); sendScore();
    $('btnPolice').onclick = () => { policeMode = true; towMode = false; daily = false; startRun(); };
    const wxLabel = () => { $('btnWx').textContent = 'Hava: ' + WX[save.weather || 'clear']; };
    $('btnWx').onclick = () => { const keys = Object.keys(WX); save.weather = keys[(keys.indexOf(save.weather || 'clear') + 1) % keys.length]; persist(); wxLabel(); toast(save.weather === 'clear' ? 'Açık hava' : 'Kötü havada kargo, çekici ve uçuş kazancı %25 fazla'); }; wxLabel();
    $('btnHorn').onclick = horn; $('btnNitro').onclick = useNitro;
    QUICK.forEach((t, i) => { const b = el('button', 'hudbtn', t); b.onclick = () => { if (mp?.race) { mp.net.send({ t: 'q', i }); popup(t); } }; $('quick').append(b); });
    $('btnDaily').onclick = () => { daily = true; towMode = false; startRun(); };
    $('btnDare').onclick = () => { const link = `${location.origin}${location.pathname}?gun=${today()}&hedef=${lastScore}`, text = `Sonsuz Viraj günün yolunda ${fmt(lastScore)} puan yaptım, geçebilir misin? ${link}`; (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text).then(() => toast('Kopyalandı'))).catch(() => {}); };
    const q = new URLSearchParams(location.search); if (Number(q.get('gun')) === today()) toast(`Arkadaşının hedefi: ${fmt(Number(q.get('hedef')) || 0)}. Günün yolunu sür!`);
    $('btnTow').onclick = () => { towMode = true; startRun(); };
    const invite = new URLSearchParams(location.search).get('oda');
    if (invite) { $('codeIn').value = invite.slice(0, 6).toUpperCase(); show('lobby'); }
    requestAnimationFrame(loop);
    window.__game = { get mp() { return mp; }, get flight() { return flight; }, show, startRun, get car() { return car; }, get score() { return score; }, get screen() { return screen; }, keys, save, newWorld, track: () => track, idx: () => trackIdx,
      sim(sec, fn) { for (let t = 0; t < sec; t += 1 / 60) { fn && fn(); update(1 / 60); } } };
  } catch (e) { console.error(e); fail('Oyun açılamadı: ' + e.message); }
})();
})();
