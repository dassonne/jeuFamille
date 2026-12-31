// Réseau : le téléphone qui crée la partie fait tourner le moteur (Room).
// Les autres s'y connectent directement en WebRTC. PeerJS ne sert qu'à la mise en relation.
import { Room } from './engine/room.js';
import { relayHost, relayJoin, RELAYS } from './relay.js';

const OPTIONS = globalThis.JF_PEER ?? {}; // remplacé par un serveur local dans les tests
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // sans voyelles : ni mots gênants, ni confusion O/0 ou I/1
const peerId = (code) => `jeu-de-familles-${code}`;
const SAVE = 'jf-room', SILENCE = 30000, PART = 4000;
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');

// WebRTC limite la taille des messages : on découpe. « + » = la suite arrive, « . » = fin.
function post(conn, msg) {
  if (!conn.open) return;
  const text = JSON.stringify(msg);
  for (let i = 0; i < text.length; i += PART) conn.send((i + PART < text.length ? '+' : '.') + text.slice(i, i + PART));
}
function reader(onMessage) {
  let buf = '';
  return (part) => {
    if (typeof part !== 'string') return;
    buf += part.slice(1);
    if (buf.length > 400000) buf = '';
    if (part[0] !== '.') return;
    const text = buf; buf = '';
    try { onMessage(JSON.parse(text)); } catch (e) { console.error(e); }
  };
}

const saved = () => { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } };
export const ownsRoom = (code) => saved()?.code === code;

/* ---------- Côté admin : le moteur ---------- */
export function hostRoom({ identity, screen, resume, onMessage, onStatus, onFail }) {
  const old = resume ? saved() : null;
  let code = old?.code ?? newCode(), room, relay, peer, me, closed = false, timer, tries = 0, last = Date.now();
  const guests = new Set();

  function begin() {
    room = new Room(code);
    if (old) room.restore(old);
    const loop = { readyState: 1, send: (t) => queueMicrotask(() => !closed && onMessage(JSON.parse(t))), close() {} };
    me = room.join(loop, identity, { screen }).player;
    relay = relayHost(code, welcome); // pour ceux que la liaison directe n'atteint pas
    room.anchor = me.id; // le moteur tourne ici : ce joueur ne peut pas être retiré
    save();
  }
  function save() { try { localStorage.setItem(SAVE, JSON.stringify(room.snapshot())); } catch {} }

  function open() {
    clearTimeout(timer);
    if (closed) return;
    const p = peer = new Peer(peerId(code), OPTIONS);
    const again = () => {
      if (closed || p !== peer) return;
      onStatus(false); p.destroy(); peer = null;
      timer = setTimeout(open, Math.min(8000, 700 * 2 ** tries++));
    };
    p.on('open', () => { tries = 0; if (!room) begin(); onStatus(true); });
    p.on('connection', welcome);
    p.on('disconnected', () => { if (!closed && p === peer && !p.destroyed) { onStatus(false); timer = setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { again(); } }, 1500); } });
    p.on('error', (e) => {
      if (closed || p !== peer) return;
      if (e.type === 'unavailable-id' && !room && !old) { code = newCode(); p.destroy(); return open(); } // code déjà pris
      if (['browser-incompatible', 'ssl-unavailable'].includes(e.type)) { closed = true; return onFail('Ce navigateur ne permet pas de jouer en réseau.'); }
      if (!room && !old && tries >= 3) { closed = true; p.destroy(); return onFail('Connexion impossible. Vérifie ton accès à Internet.'); }
      // Avec des joueurs encore reliés, on garde leurs connexions et on se reconnecte au serveur de rencontre.
      if (['network', 'webrtc', 'peer-unavailable'].includes(e.type) && room && guests.size) return;
      again();
    });
    // Après un rechargement, l'admin peut rejouer tout de suite, sans attendre le réseau.
    if (old && !room) begin();
  }

  function welcome(conn) {
    let player = null, gone = false;
    const sock = {
      get readyState() { return conn.open ? 1 : 3; },
      send: (t) => post(conn, JSON.parse(t)),
      close(c) { post(conn, { t: 'bye', code: c }); setTimeout(() => conn.close(), 400); bye(); },
    };
    const guest = { conn, seen: Date.now(), bye };
    function bye() { if (gone) return; gone = true; guests.delete(guest); if (player) room.leave(player, sock); save(); }
    guests.add(guest);
    conn.on('data', reader((m) => {
      guest.seen = Date.now();
      if (gone || !room || !m || typeof m !== 'object') return;
      if (m.t === 'ping') return post(conn, { t: 'pong' });
      if (player) { room.handle(player, m); return save(); }
      if (m.t !== 'join' || typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 64) return;
      const r = room.join(sock, m);
      if (r.error) post(conn, { t: 'error', text: r.error }); else player = r.player;
      save();
    }));
    conn.on('close', bye);
    conn.on('error', bye);
  }

  const sweep = setInterval(() => {
    const now = Date.now(), slept = now - last > 15000;
    last = now;
    // Au réveil du téléphone, tout le monde paraît silencieux : on laisse le temps de se manifester.
    for (const g of [...guests]) { if (slept) g.seen = now; else if (now - g.seen > SILENCE) { g.conn.close(); g.bye(); } }
  }, 5000);

  open();
  return {
    host: true,
    send(m) { if (!room) return; room.handle(me, m); save(); },
    wake() { if (!closed && peer?.disconnected && !peer.destroyed) try { peer.reconnect(); } catch {} },
    close(forget) {
      if (closed) return;
      closed = true; clearInterval(sweep); clearTimeout(timer);
      for (const g of guests) post(g.conn, { t: 'bye', code: 4003 });
      relay?.close();
      room?.destroy();
      if (forget) localStorage.removeItem(SAVE);
      const p = peer; setTimeout(() => p?.destroy(), 500);
    },
  };
}

/* ---------- Côté invité ---------- */
export function joinRoom({ code, identity, onMessage, onStatus, onFail }) {
  let peer, conn, mode = 0, closed = false, // mode 0 : direct ; 1, 2… : relais
    timer, watch, tries = 0, entered = false, seen = 0;
  function again() {
    clearTimeout(timer); clearTimeout(watch);
    if (closed) return;
    const p = peer, c = conn; peer = conn = null; p?.destroy(); if (c?.relay) { c.close(); c.abort(); }
    mode = (mode + 1) % (RELAYS + 1);
    if (!entered && tries >= RELAYS * 2 + 1) { closed = true; clearInterval(beat); return onFail("Connexion impossible. Vérifie que l'appareil de l'admin est allumé, page ouverte."); }
    onStatus(false);
    timer = setTimeout(open, entered ? Math.min(4000, 300 * 2 ** tries) : 100);
    tries++;
  }
  function wireUp(c, mine) {
    c.on('open', () => { if (mine()) post(c, { t: 'join', ...identity }); });
    c.on('data', reader((m) => {
      if (!mine()) return;
      seen = Date.now();
      if (m.t === 'state' && (!entered || tries || watch)) { clearTimeout(watch); watch = null; entered = true; tries = 0; onStatus(true); }
      if (m.t !== 'pong') onMessage(m);
    }));
    c.on('close', () => mine() && again());
    c.on('error', () => mine() && again());
  }
  function open() {
    clearTimeout(timer);
    if (closed) return;
    if (mode) {
      const c = conn = relayJoin(code, mode - 1), mine = () => c === conn && !closed;
      watch = setTimeout(() => mine() && again(), 10000);
      return wireUp(c, mine);
    }
    const p = peer = new Peer(OPTIONS), mine = () => p === peer && !closed;
    // En direct, tout se joue en 1 à 3 secondes : au-delà, on passe par le relais.
    watch = setTimeout(() => mine() && again(), 7000);
    p.on('open', () => {
      if (!mine() || conn) return;
      const c = conn = p.connect(peerId(code), { reliable: true, serialization: 'raw' });
      wireUp(c, mine);
    });
    p.on('error', (e) => {
      if (!mine()) return;
      if (e.type === 'peer-unavailable' && !entered) { closed = true; clearInterval(beat); p.destroy(); return onFail('Aucune partie ouverte avec ce code.'); }
      if (conn?.open) return; // la partie continue sans le serveur de rencontre
      again();
    });
  }
  const beat = setInterval(() => {
    if (!entered || !conn?.open) return;
    if (Date.now() - seen > 25000) return again();
    post(conn, { t: 'ping' });
  }, 8000);
  open();
  return {
    host: false,
    send(m) { if (conn?.open) { post(conn, m); return true; } return false; },
    wake() { if (closed || !entered) return; seen = Math.max(seen, Date.now() - 19000); if (conn?.open) post(conn, { t: 'ping' }); else { tries = 0; again(); } },
    close() { if (closed) return; closed = true; clearInterval(beat); clearTimeout(timer); clearTimeout(watch); const p = peer, c = conn; if (c?.relay) c.close(); setTimeout(() => p?.destroy(), 300); },
  };
}
