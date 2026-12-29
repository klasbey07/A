(function (G) {
'use strict';
let ctx, master, o1, o2, o3, engF, engG, whine, whineG, sqG, sqF, gear = 1, rpm = 1000;
function noise() { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; }
const A = {
  volume: .7, get rpm() { return rpm; }, get gear() { return gear; },
  sleep() { if (ctx) ctx.suspend(); }, wake() { if (ctx) ctx.resume(); },
  init() {
    if (ctx) { ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const shaper = ctx.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); } shaper.curve = curve;
    engF = ctx.createBiquadFilter(); engF.type = 'lowpass'; engF.Q.value = 2; engG = ctx.createGain();
    const mix = ctx.createGain(); mix.gain.value = .5; mix.connect(shaper); shaper.connect(engF); engF.connect(engG); engG.connect(master);
    const osc = (type, g, dest) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; a.gain.value = g; o.connect(a); a.connect(dest); o.start(); return o; };
    o1 = osc('sawtooth', .6, mix); o2 = osc('square', .35, mix); o3 = osc('sawtooth', .3, mix);
    whineG = ctx.createGain(); whineG.gain.value = 0; whineG.connect(master); whine = osc('sine', 1, whineG);
    sqF = ctx.createBiquadFilter(); sqF.type = 'bandpass'; sqF.Q.value = 7; sqG = ctx.createGain(); sqG.gain.value = 0; noise().connect(sqF); sqF.connect(sqG); sqG.connect(master);
  },
  update(speed, throttle, slip, active) {
    const tops = [0, 17, 29, 42, 55, 70, 95], v = Math.abs(speed);
    if (v > tops[gear] * .96 && gear < 6) gear++; else if (gear > 1 && v < tops[gear - 1] * .72) gear--;
    let target = 1100 + 5400 * Math.min(1, v / tops[gear]);
    if (slip > .15 && throttle) target = Math.min(6600, target + 1500);
    rpm += (target - rpm) * .12;
    if (!ctx) return;
    const t = ctx.currentTime, f = rpm / 60 * 2;
    master.gain.setTargetAtTime(active ? A.volume : 0, t, .08);
    o1.frequency.setTargetAtTime(f, t, .03); o2.frequency.setTargetAtTime(f * .5, t, .03); o3.frequency.setTargetAtTime(f * 1.012 * 1.5, t, .03);
    engF.frequency.setTargetAtTime(350 + rpm * (.16 + throttle * .28), t, .05); engG.gain.setTargetAtTime(.1 + throttle * .13, t, .05);
    whine.frequency.setTargetAtTime(rpm * .55, t, .05); whineG.gain.setTargetAtTime(throttle * .018 * (rpm / 6500), t, .08);
    sqF.frequency.setTargetAtTime(850 + v * 9 + Math.random() * 120, t, .04); sqG.gain.setTargetAtTime(Math.min(.32, Math.max(0, slip - .12) * .7), t, .06);
  },
  /* propeller drone: pitch follows throttle and airspeed */
  plane(throttle, speed, active) {
    if (!ctx) return; const t = ctx.currentTime, f = 48 + throttle * 46 + speed * .25;
    master.gain.setTargetAtTime(active ? A.volume : 0, t, .08);
    o1.frequency.setTargetAtTime(f, t, .08); o2.frequency.setTargetAtTime(f * .5, t, .08); o3.frequency.setTargetAtTime(f * 2.02, t, .08);
    engF.frequency.setTargetAtTime(320 + throttle * 700, t, .1); engG.gain.setTargetAtTime(.09 + throttle * .11, t, .1);
    whineG.gain.setTargetAtTime(0, t, .1); sqF.frequency.setTargetAtTime(500, t, .1); sqG.gain.setTargetAtTime(Math.min(.14, speed * .0016), t, .1);
  },
  hit(k) {
    if (!ctx) return; const t = ctx.currentTime, s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 500 + k * 1500; g.gain.setValueAtTime(Math.min(1, .25 + k), t); g.gain.exponentialRampToValueAtTime(.001, t + .25 + k * .5);
    s.connect(f); f.connect(g); g.connect(master); s.stop(t + 1);
  },
  beep(freq = 660) { if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g); g.connect(ctx.destination); o.start(); o.stop(t + .2); }
};
G.Audio3 = A;
})(window);
