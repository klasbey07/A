/* Multiplayer rooms over free public MQTT brokers (WebSocket). No account or server of our own. */
(function (G) {
'use strict';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const enc = new TextEncoder(), dec = new TextDecoder();
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body) { const len = []; let n = body.length; do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; len.push(d); } while (n); return new Uint8Array([type, ...len, ...body]); }

/* just enough MQTT 3.1.1: connect, subscribe, publish (QoS 0), ping */
function mqtt(url, filter, onMsg, onClose) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0), ping = 0, ready = false;
    const to = setTimeout(() => { ws.close(); no(new Error('zaman aşımı')); }, 7000);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str('sv' + Math.random().toString(36).slice(2, 12))]));
    ws.onerror = () => {};
    ws.onclose = () => { clearTimeout(to); clearInterval(ping); if (ready) onClose(); else no(new Error('bağlanılamadı')); };
    ws.onmessage = e => {
      const chunk = new Uint8Array(e.data), all = new Uint8Array(buf.length + chunk.length); all.set(buf); all.set(chunk, buf.length); buf = all;
      for (;;) {
        let len = 0, mul = 1, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128 && i < 5);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.subarray(i, i + len); buf = buf.slice(i + len);
        if (type === 2) { if (body[1] !== 0) { ws.close(); return; } ws.send(packet(0x82, [0, 1, ...str(filter), 0])); }
        else if (type === 9) {
          clearTimeout(to); ready = true; ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 20000);
          ok({ publish(topic, text, keep) { if (ws.readyState === 1) ws.send(packet(keep ? 0x31 : 0x30, [...str(topic), ...enc.encode(text)])); }, close() { ready = false; ws.close(); } });
        } else if (type === 3 && len < 2000) { const tl = (body[0] << 8) | body[1]; onMsg(dec.decode(body.subarray(2, 2 + tl)), dec.decode(body.subarray(2 + tl))); }
      }
    };
  });
}

async function open(code, onMsg, onClose) {
  const id = Math.random().toString(36).slice(2, 10);
  let order = [0, 1], suffix = '';
  if (code) { code = code.toUpperCase(); const b = Number(code[0]) - 1; if (!BROKERS[b] || code.length !== 6 || [...code.slice(1)].some(c => !ABC.includes(c))) throw new Error('Oda kodu geçersiz'); order = [b]; }
  else for (let i = 0; i < 5; i++) suffix += ABC[Math.random() * ABC.length | 0];
  for (const b of order) {
    const room = code || (b + 1) + suffix, prefix = `sonsuzviraj/v1/${room}/`;
    try {
      const c = await mqtt(BROKERS[b], prefix + '+', (topic, text) => {
        const from = topic.slice(prefix.length); if (from === id || !/^[a-z0-9]{4,12}$/.test(from)) return;
        let m; try { m = JSON.parse(text); } catch (e) { return; } if (m && typeof m === 'object') onMsg(from, m);
      }, onClose);
      return { id, code: room, send: m => c.publish(prefix + id, JSON.stringify(m)), close: () => c.close() };
    } catch (e) {}
  }
  throw new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
}
/* daily ranking without an account: each player leaves one retained message on the public broker */
async function board(day, entry) {
  const prefix = `sonsuzviraj/v1/board/${day}/`, rows = new Map();
  /* both free brokers, so a player whose network blocks one of them still sees the others */
  const res = await Promise.allSettled(BROKERS.map(async url => {
    const c = await mqtt(url, prefix + '+', (topic, text) => {
      try {
        const m = JSON.parse(text), id = topic.slice(prefix.length);
        if (typeof m.name === 'string' && Number.isFinite(m.score) && m.score > 0 && m.score <= 5e6 && !(rows.get(id)?.score >= m.score)) rows.set(id, { id, name: m.name.slice(0, 14), score: Math.round(m.score) });
      } catch (e) {}
    }, () => {});
    if (entry) c.publish(prefix + entry.id, JSON.stringify(entry), true);
    await new Promise(r => setTimeout(r, 3500)); c.close();
  }));
  if (res.every(r => r.status === 'rejected')) throw new Error('bağlanılamadı');
  return [...rows.values()].sort((a, b) => b.score - a.score);
}
G.Net = { open, board };
})(window);
