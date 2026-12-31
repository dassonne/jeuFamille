// Relais de secours : quand deux appareils ne peuvent pas se joindre directement (4G/5G, Wi-Fi d'invités),
// les messages passent par un service MQTT public. Ils sont chiffrés avec une clé tirée du code de la partie.
const BROKERS = globalThis.JF_RELAYS ?? [
  { url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' },
  { url: 'wss://broker.emqx.io:8084/mqtt' },
];
export const RELAYS = BROKERS.length;
const enc = new TextEncoder(), dec = new TextDecoder();
const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

const secrets = new Map();
function secret(code) {
  if (!secrets.has(code)) secrets.set(code, (async () => {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('jeu-de-familles'), iterations: 200000 }, base, 384));
    return { topic: `jeudefamilles/${Array.from(bits.slice(32), (b) => b.toString(16).padStart(2, '0')).join('')}`, key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  })());
  return secrets.get(code);
}

/* ---------- Client MQTT 3.1.1 minimal (QoS 0) ---------- */
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, head, payload = new Uint8Array()) {
  let n = head.length + payload.length;
  const size = [];
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; size.push(b); } while (n);
  const out = new Uint8Array(1 + size.length + head.length + payload.length);
  out.set([type, ...size]); out.set(head, 1 + size.length); out.set(payload, 1 + size.length + head.length);
  return out;
}
// Ouvre une liaison au relais, abonnée à `topic`. Rappels : onOpen, onMessage(octets), onClose.
function mqtt({ url, user, pass }, topic, { onOpen, onMessage, onClose }) {
  let ws, ping, over = false, buf = new Uint8Array();
  const end = () => { if (over) return; over = true; clearInterval(ping); clearTimeout(late); try { ws?.close(); } catch {} onClose(); };
  const late = setTimeout(end, 9000);
  try { ws = new WebSocket(url, 'mqtt'); } catch { setTimeout(end); return { publish() {}, close() {} }; }
  ws.binaryType = 'arraybuffer';
  ws.onclose = ws.onerror = end;
  ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2 | (user ? 0xc0 : 0), 0, 40, ...str(`jdf-${rnd(8)}`), ...(user ? [...str(user), ...str(pass)] : [])]));
  ws.onmessage = ({ data }) => {
    const add = new Uint8Array(data), all = new Uint8Array(buf.length + add.length);
    all.set(buf); all.set(add, buf.length); buf = all;
    for (;;) {
      let n = 0, i = 1, shift = 0, b;
      do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) << shift; shift += 7; } while (b & 128);
      if (buf.length < i + n) return;
      const type = buf[0] >> 4, body = buf.slice(i, i + n);
      buf = buf.slice(i + n);
      if (type === 2) { if (body[1]) return end(); ws.send(packet(0x82, [0, 1, ...str(topic), 0])); }
      else if (type === 9) { clearTimeout(late); ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 20000); onOpen(); }
      else if (type === 3) onMessage(body.slice(2 + (body[0] << 8 | body[1])));
    }
  };
  return { publish(to, bytes) { if (!over && ws.readyState === 1) ws.send(packet(0x30, str(to), bytes)); }, close: end };
}

// Chiffre et déchiffre en gardant l'ordre des messages.
function lane(key, work) { let last = Promise.resolve(); return (v) => { last = last.then(() => work(v)).catch(() => {}); }; }
const seal = async (key, obj) => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; };
const unseal = async (key, bytes) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))));

// Liaison qui se comporte comme une DataConnection de PeerJS.
function wire(push, onEnd) {
  const on = { data: [], close: [], error: [], open: [] };
  return {
    open: false, relay: true,
    on(name, fn) { on[name].push(fn); },
    emit(name, v) { on[name].forEach((fn) => fn(v)); },
    send(d) { if (this.open) push({ d }); },
    close() { if (!this.open) return; push({ x: 1 }); this.open = false; onEnd?.(); this.emit('close'); },
  };
}

/* ---------- Côté admin : écoute sur tous les relais ---------- */
export function relayHost(code, welcome) {
  let closed = false;
  const links = BROKERS.map((broker) => {
    const wires = new Map();
    let line, timer, tries = 0;
    async function open() {
      const { topic, key } = await secret(code);
      if (closed) return;
      const push = (id) => lane(key, async (m) => line.publish(`${topic}/${id}`, await seal(key, m)));
      const take = lane(key, async (bytes) => {
        const m = await unseal(key, bytes);
        if (typeof m.i !== 'string' || !/^[0-9a-f]{16}$/.test(m.i)) return;
        let w = wires.get(m.i);
        if (!w) {
          if (m.x || !m.n || wires.size >= 60) return; // `n` : nouvelle liaison
          w = wire(push(m.i), () => wires.delete(m.i)); w.open = true;
          wires.set(m.i, w); welcome(w); w.send('');
        }
        if (m.x) { w.open = false; wires.delete(m.i); w.emit('close'); } else if (typeof m.d === 'string' && m.d) w.emit('data', m.d);
      });
      line = mqtt(broker, `${topic}/hote`, { onOpen() { tries = 0; }, onMessage: take, onClose() { if (!closed) timer = setTimeout(open, Math.min(20000, 1000 * 2 ** tries++)); } });
    }
    open();
    return { close() { clearTimeout(timer); [...wires.values()].forEach((w) => w.close()); setTimeout(() => line?.close(), 400); } };
  });
  return { close() { links.forEach((l) => l.close()); closed = true; } };
}

/* ---------- Côté invité ---------- */
export function relayJoin(code, index) {
  const id = rnd(8);
  let line, topic, key, ended = false;
  const w = wire((m) => out(m), () => { ended = true; setTimeout(() => line?.close(), 300); });
  let out = () => {};
  secret(code).then((s) => {
    ({ topic, key } = s);
    if (ended) return;
    out = lane(key, async (m) => line.publish(`${topic}/hote`, await seal(key, { ...m, i: id })));
    line = mqtt(BROKERS[index % BROKERS.length], `${topic}/${id}`, {
      onOpen: () => out({ n: 1 }),
      onMessage: lane(key, async (bytes) => {
        const m = await unseal(key, bytes);
        if (!w.open && !ended) { w.open = true; w.emit('open'); }
        if (m.x) { w.open = false; w.emit('close'); } else if (m.d) w.emit('data', m.d);
      }),
      onClose() { const was = !ended; ended = true; w.open = false; if (was) w.emit('close'); },
    });
  }).catch(() => w.emit('error'));
  return Object.assign(w, { abort() { ended = true; w.open = false; line?.close(); } });
}
