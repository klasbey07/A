/* Track, vehicle physics and scoring. No DOM: also runs under node for tests. */
(function (G) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const STEP = 4, HALF = 7.5, WALL = 9.6, HMAX = 1.35;

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  class Track {
    constructor(seed) {
      this.r = rng(seed); this.pts = [{ x: 0, z: -60, h: 0, k: 0 }]; this.base = 0;
      this.queue = []; for (let i = 0; i < 40; i++) this.queue.push(0);
      this.k = 0; this.ensure(200);
    }
    plan() {
      const r = this.r, last = this.pts[this.pts.length - 1];
      let h = last.h; for (const k of this.queue) h += k * STEP;
      if (r() < 0.25) { const n = 4 + (r() * 8 | 0); for (let i = 0; i < n; i++) this.queue.push(0); return; }
      let dir = h > 0.45 ? -1 : h < -0.45 ? 1 : (r() < 0.5 ? -1 : 1);
      const R = 32 + r() * 55, ang = Math.min(0.6 + r() * 1.7, HMAX - dir * h);
      const n = Math.max(3, Math.round(ang * R / STEP)), ease = Math.min(3, n >> 1), k = dir * ang / ((n - ease) * STEP);
      for (let i = 0; i < n; i++) this.queue.push(k * Math.min(1, (i + 0.5) / ease, (n - i - 0.5) / ease));
    }
    ensure(upto) {
      while (this.base + this.pts.length <= upto) {
        if (!this.queue.length) this.plan();
        const k = this.queue.shift(), p = this.pts[this.pts.length - 1];
        const h = clamp(p.h + k * STEP, -HMAX - 0.1, HMAX + 0.1), m = (p.h + h) / 2;
        this.pts.push({ x: p.x + Math.sin(m) * STEP, z: p.z + Math.cos(m) * STEP, h, k });
      }
    }
    get(i) { this.ensure(i + 1); return this.pts[clamp(i - this.base, 0, this.pts.length - 1)]; }
    trim(before) { while (this.base < before && this.pts.length > 2) { this.pts.shift(); this.base++; } }
    /* nearest point on the centreline, searching around index hint */
    locate(x, z, hint) {
      let best = 1e18, out = null;
      for (let i = Math.max(this.base, hint - 6); i < hint + 10; i++) {
        const a = this.get(i), b = this.get(i + 1);
        const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
        const px = a.x + dx * t, pz = a.z + dz * t, d = (x - px) ** 2 + (z - pz) ** 2;
        if (d < best) {
          best = d; const len = Math.hypot(dx, dz), lx = dz / len, lz = -dx / len; /* left normal */
          out = { i, t, d: (x - px) * lx + (z - pz) * lz, lx, lz, h: a.h + (b.h - a.h) * t, s: (i + t) * STEP };
        }
      }
      return out;
    }
  }

  function carSpec(up, tune = {}) { // upgrade levels 0..5, tune = per-car multipliers
    const k = n => tune[n] || 1;
    return {
      mass: 1700 * k('mass'), power: 430000 * (1 + up.engine * 0.11) * k('power'), force: 10500 * (1 + up.turbo * 0.09) * k('force'),
      gripF: (1.22 + up.tyres * 0.045) * k('gripF'), gripR: (1.12 + up.tyres * 0.035) * k('gripR'),
      lock: (0.72 + up.steering * 0.055) * k('lock'), crash: 8 + up.chassis * 1.5
    };
  }

  class Car {
    constructor(spec) {
      this.spec = spec; this.x = 0; this.z = 0; this.yaw = 0; this.u = 0; this.v = 0; this.r = 0;
      this.steer = 0; this.delta = 0; this.kick = 0; this.kickCd = 0; this.slip = 0; this.beta = 0; this.ax = 0; this.ay = 0;
    }
    get speed() { return Math.hypot(this.u, this.v); }
    step(dt, inp, assist) {
      const s = this.spec, m = s.mass, Iz = 2900 * m / 1700, a = 1.47, b = 1.47, g = 9.81;
      const speed = this.speed, u = this.u;
      this.steer += clamp(inp.steer - this.steer, -dt * 5.5, dt * 5.5);
      this.beta = speed > 3 && u > 0 ? Math.atan2(this.v, u) : 0;
      const drifting = clamp((Math.abs(this.beta) - 0.08) / 0.25, 0, 1);
      const range = s.lock * (drifting * 0.75 + (1 - drifting) * clamp(1 - (speed - 12) / 55, 0.32, 1));
      this.delta = clamp(this.steer * range + assist * this.beta * 0.95, -s.lock, s.lock);
      this.kickCd -= dt; this.kick = Math.max(0, this.kick - dt);
      if (inp.kick && this.kickCd <= 0 && speed > 7) {
        this.kick = 0.55; this.kickCd = 1.1;
        this.r += (Math.abs(this.steer) > 0.1 ? Math.sign(this.steer) : Math.sign(this.r) || 0) * 0.55;
      }
      const thr = inp.throttle, brk = inp.brake;
      let Fx = thr * Math.min(s.force, s.power / Math.max(8, Math.abs(u)));
      if (brk) Fx += u > 1 ? -15000 * brk : u > -9 ? -5000 * brk : 0;
      const Nf = m * g * b / (a + b), Nr = m * g * a / (a + b);
      let muR = s.gripR, muF = s.gripF;
      const spin = clamp((thr * s.force) / 11000, 0, 1.3);
      muR *= 1 - 0.2 * spin * (0.35 + 0.65 * clamp(Math.abs(this.steer) + drifting, 0, 1));
      if (this.kick > 0) muR *= 0.55;
      if (inp.hand) { muR *= 0.48; Fx = u > 1 ? -3500 : 0; }
      const curve = al => Math.sin(1.35 * Math.atan(9 * al));
      const au = Math.max(Math.abs(u), 4), dir = u < -0.5 ? -1 : 1;
      const alF = Math.atan2(this.v + a * this.r, au) - this.delta * dir;
      const alR = Math.atan2(this.v - b * this.r, au);
      const Fyf = -muF * Nf * curve(alF), Fyr = -muR * Nr * curve(alR);
      const drag = 0.55 * u * Math.abs(u) + 220 * Math.sign(u) * Math.min(1, Math.abs(u));
      const cd = Math.cos(this.delta), sd = Math.sin(this.delta);
      /* slide compensation keeps momentum through a drift so long slides stay alive */
      const carry = drifting * thr * (inp.hand ? 0 : 1) * 5200;
      const du = (Fx + carry - Fyf * sd * 0.35 - drag) / m + this.v * this.r;
      const dv = (Fyf * cd + Fyr) / m - u * this.r;
      let dr = (a * Fyf * cd - b * Fyr) / Iz - this.r * 0.55;
      const over = Math.abs(this.beta) - (0.55 + (1 - assist) * 0.5 + (inp.hand ? 0.35 : 0));
      if (over > 0) dr += -this.r * over * 7 * assist + this.beta * over * 14 * assist;
      dr += (this.steer * 1.0 - this.r) * drifting * assist * 1.1; /* driver aid: yaw follows the stick while sliding */
      this.ax = du - this.v * this.r; this.ay = dv + u * this.r;
      this.u += du * dt; this.v += dv * dt; this.r += dr * dt;
      const low = clamp(1 - (speed - 1) / 6, 0, 1);
      if (low > 0) {
        this.r += (this.u * Math.tan(this.delta) / (a + b) - this.r) * Math.min(1, low * dt * 10);
        this.v *= 1 - Math.min(1, low * dt * 8);
      }
      if (speed < 0.4 && !thr && !brk) { this.u = this.v = this.r = 0; }
      this.yaw += this.r * dt;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      this.x += (sy * this.u + cy * this.v) * dt; this.z += (cy * this.u - sy * this.v) * dt;
      this.slip = speed > 4 ? Math.max(Math.abs(alR), inp.hand || this.kick > 0 ? 0.3 : 0) + (thr && speed < 11 ? 0.2 : 0) : 0;
    }
    /* returns impact speed into the wall (0 = no contact) */
    collide(track, loc) {
      let hit = 0, side = 0, pen = 0;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      for (const off of [1.75, 0, -1.75]) {
        const px = this.x + sy * off, pz = this.z + cy * off, l = track.locate(px, pz, loc.i);
        const p = Math.abs(l.d) + 1.0 - WALL;
        if (p > pen) { pen = p; side = Math.sign(l.d); hit = { l, off }; }
      }
      this.clear = WALL - Math.abs(loc.d) - 1.0;
      if (!hit) return 0;
      const nx = hit.l.lx * side, nz = hit.l.lz * side;
      let vx = sy * this.u + cy * this.v, vz = cy * this.u - sy * this.v;
      const vn = vx * nx + vz * nz;
      this.x -= nx * pen; this.z -= nz * pen;
      if (vn <= 0) return 0.01;
      vx -= nx * vn * 1.25; vz -= nz * vn * 1.25; const keep = 1 - Math.min(0.25, vn * 0.025);
      vx *= keep; vz *= keep;
      this.u = vx * sy + vz * cy; this.v = vx * cy - vz * sy;
      const along = Math.atan2(Math.sin(hit.l.h - this.yaw), Math.cos(hit.l.h - this.yaw));
      this.r = this.r * 0.4 + along * 1.2;
      return vn;
    }
  }

  class Score {
    constructor() { this.total = 0; this.chain = 0; this.mult = 1; this.time = 0; this.idle = 0; this.best = 0; this.near = 0; this.longest = 0; this.angle = 0; }
    step(dt, car) {
      const ang = Math.abs(car.beta) * 57.3, kmh = car.speed * 3.6;
      this.angle = ang; this.near = 0; let banked = 0;
      if (ang > 12 && kmh > 30 && car.u > 0) {
        this.idle = 0; this.time += dt; this.longest = Math.max(this.longest, this.time);
        this.near = car.clear !== undefined && car.clear < 1.8 ? 1 : 0;
        this.chain += dt * Math.min(ang, 60) * kmh * 0.022 * (this.near ? 2 : 1);
        this.mult = Math.min(8, 1 + Math.floor(this.time / 2.5));
      } else if (this.chain > 0) {
        this.idle += dt; if (this.idle > 1.6) banked = this.bank();
      }
      return banked;
    }
    bank() { const v = Math.round(this.chain * this.mult); this.total += v; this.best = Math.max(this.best, v); this.chain = 0; this.mult = 1; this.time = 0; return v; }
    lose() { this.chain = 0; this.mult = 1; this.time = 0; }
  }

  G.Sim = { Track, Car, Score, carSpec, clamp, rng, STEP, HALF, WALL };
})(typeof window !== 'undefined' ? window : globalThis);
