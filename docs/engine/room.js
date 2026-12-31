import { GAMES } from './games.js';
import { CONTENT, LEVELS } from '../content.js';
import { shuffle, clean } from './util.js';

export const MAX_PLAYERS = 20;
export const MAX_SCREENS = 3;
const HOST_GRACE = 45000;
const PACES = { calme: 1.5, normal: 1, rapide: 0.7 };

const key = (x) => (Array.isArray(x) ? x[0] : x);

export class Room {
  constructor(code) {
    this.code = code; this.players = new Map(); this.host = null; this.owner = null; this.game = null; this.type = null;
    this.results = null; this.used = {}; this.seq = 0; this.touched = Date.now();
    // Clé secrète qui permet à une tablette de devenir écran de contrôle.
    this.key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    this.level = 'tous'; this.pace = 'normal'; this.paused = null; this.custom = { bombe: [], dessin: [] };
  }

  connected() { return [...this.players.values()].filter((p) => p.ws); }
  active() { return this.connected().filter((p) => p.plays); } // connectés et qui jouent

  isAdmin(p) { return p.id === this.host || !!p.screen; }
  // Appareil qui diffuse le son : la tablette si elle est là, sinon l'admin.
  sound() { return this.connected().find((p) => p.screen)?.id ?? this.host; }

  join(ws, { token, name, avatar, family, key }, trusted = {}) {
    if (key && key !== this.key) return { error: "Ce lien d'écran de contrôle n'est pas valide." };
    const screen = !!key || !!trusted.screen, count = (s) => [...this.players.values()].filter((x) => !!x.screen === s).length;
    let p = [...this.players.values()].find((x) => x.token === token);
    if (!p) {
      if (screen && count(true) >= MAX_SCREENS) return { error: 'Trop d’écrans de contrôle sont déjà reliés.' };
      if (!screen && count(false) >= MAX_PLAYERS) return { error: 'La partie est complète.' };
      p = { id: Math.random().toString(36).slice(2, 10).padEnd(8, '0'), token, score: 0, gameScore: 0, plays: true };
      this.players.set(p.id, p);
    } else if (p.ws && p.ws !== ws) p.ws.close(4001, 'replaced');
    if (screen) Object.assign(p, { screen: true, plays: false });
    const base = clean(name, 14) || 'Joueur';
    let unique = base;
    for (let n = 2; [...this.players.values()].some((x) => x !== p && x.name === unique); n++) unique = `${base} ${n}`;
    Object.assign(p, { ws, name: unique, avatar: [...clean(avatar, 8)].slice(0, 2).join('') || '🙂', family: this.familyName(family, p) });
    this.owner ??= p.id;
    // L'admin d'origine retrouve son rôle en revenant, même après une longue veille.
    if (p.id === this.owner || (!this.players.get(this.host)?.ws && !this.hostTimer)) this.host = p.id;
    if (this.host === p.id) { clearTimeout(this.hostTimer); this.hostTimer = null; }
    if (this.game?.strokesFor) this.send(p, { t: 'strokes', list: this.game.strokesFor(p) });
    this.update();
    return { player: p };
  }

  leave(p, ws) {
    if (p.ws !== ws) return; // déjà reconnecté ailleurs
    p.ws = null;
    if (p.id === this.host) {
      clearTimeout(this.hostTimer);
      this.hostTimer = setTimeout(() => { this.hostTimer = null; this.passHost(); this.update(); }, HOST_GRACE);
      this.hostTimer.unref?.();
    }
    if (!this.paused && this.active().length) this.game?.check();
    this.update();
  }

  passHost() { if (!this.players.get(this.host)?.ws) this.host = this.connected()[0]?.id ?? this.host; }

  remove(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    p.ws?.close(4002, 'removed');
    p.ws = null;
    if (this.owner === id) this.owner = null;
    if (this.host === id) { clearTimeout(this.hostTimer); this.hostTimer = null; this.passHost(); this.owner = this.host; }
    if (!this.paused && this.active().length) this.game?.check();
  }

  handle(p, m) {
    this.touched = Date.now();
    const admin = this.isAdmin(p);
    if (m.t === 'leave') this.remove(p.id);
    else if (m.t === 'act') {
      if (!this.game || this.paused || !p.plays || m.seq !== this.seq) return;
      if (this.game.action(p, m) === false) return;
    } else if (!admin) return;
    else if (m.t === 'start') {
      const G = Object.hasOwn(GAMES, m.game) && GAMES[m.game];
      if (!G || this.game) return;
      if (this.active().length < G.min) return this.toast(p, `Il faut être au moins ${G.min} pour ce jeu.`);
      for (const x of this.players.values()) x.gameScore = 0;
      this.results = null; this.type = m.game; this.game = new G(this);
      this.game.start();
    } else if (m.t === 'skip') { if (!this.game || this.paused || m.seq !== this.seq) return; this.fire(); }
    else if (m.t === 'stop') { if (this.game) this.finish(); }
    else if (m.t === 'lobby') this.results = null;
    else if (m.t === 'reset') for (const x of this.players.values()) x.score = 0;
    else if (m.t === 'pause') this.togglePause();
    else if (m.t === 'settings') this.settings(p, m);
    else if (m.t === 'player') this.editPlayer(m);
    else if (m.t === 'kick' && m.id !== p.id && m.id !== this.anchor) this.remove(m.id);
    else return;
    this.update();
  }

  settings(p, m) {
    if (Object.hasOwn(LEVELS, m.level ?? '')) this.level = m.level;
    if (Object.hasOwn(PACES, m.pace ?? '')) this.pace = m.pace;
    if (typeof m.plays === 'boolean' && !this.game && !p.screen) p.plays = m.plays;
    for (const key of ['bombe', 'dessin']) {
      if (Array.isArray(m.custom?.[key])) this.custom[key] = m.custom[key].slice(0, 60).map((x) => clean(x, key === 'bombe' ? 80 : 30)).filter(Boolean);
    }
  }
  editPlayer(m) {
    const p = this.players.get(m.id);
    if (!p) return;
    if (Number.isFinite(m.add)) p.score = Math.max(0, p.score + Math.max(-1000, Math.min(1000, Math.round(m.add))));
    if (typeof m.family === 'string') p.family = this.familyName(m.family, p);
    if (m.admin && p.ws) { clearTimeout(this.hostTimer); this.hostTimer = null; this.host = this.owner = p.id; }
  }
  // On regroupe « martin » et « Martin » dans la même famille.
  familyName(raw, p) {
    const fam = clean(raw, 18);
    return [...this.players.values()].find((x) => x !== p && x.family?.toLowerCase() === fam.toLowerCase())?.family ?? fam;
  }
  togglePause() {
    if (!this.game) return;
    if (this.paused) { const left = this.paused; this.paused = null; this.arm(left); this.game.check(); }
    else { this.paused = Math.max(1000, this.deadline - Date.now()); clearTimeout(this.timer); }
  }

  // Sauvegarde locale, pour survivre au rechargement de la page qui héberge la partie.
  snapshot() {
    const { code, key: secret, owner, level, pace, custom } = this;
    return { code, key: secret, owner, level, pace, custom, used: Object.fromEntries(Object.entries(this.used).map(([k, v]) => [k, [...v].map(key)])),
      players: [...this.players.values()].map(({ ws, ...p }) => p) };
  }
  restore(d) {
    Object.assign(this, { key: d.key ?? this.key, owner: d.owner, host: d.owner, level: d.level, pace: d.pace, custom: { ...this.custom, ...d.custom } });
    for (const p of d.players) this.players.set(p.id, { ...p, ws: null });
    this.used = Object.fromEntries(Object.entries(d.used ?? {}).filter(([k]) => CONTENT[k]).map(([k, v]) => [k, new Set(this.pool(k).filter((x) => v.includes(key(x))))]));
  }

  // Une seule échéance à la fois ; `seq` identifie la phase en cours.
  schedule(ms, fn) {
    this.seq++; this.duration = ms * PACES[this.pace]; this.fn = fn;
    this.arm(this.duration);
  }
  arm(ms) {
    clearTimeout(this.timer);
    this.deadline = Date.now() + ms;
    this.timer = setTimeout(() => { this.fire(); this.update(); }, ms);
  }
  fire() { const fn = this.fn; this.fn = null; clearTimeout(this.timer); fn?.(); }
  ratio() { return Math.max(0, (this.deadline - Date.now()) / this.duration); }

  finish() {
    clearTimeout(this.timer); this.fn = null; this.seq++; this.paused = null;
    this.results = { type: this.type }; this.game = null;
  }
  destroy() { clearTimeout(this.timer); clearTimeout(this.hostTimer); for (const p of this.connected()) p.ws.close(4003, 'closed'); }

  award(id, pts) { const p = this.players.get(id); if (p) { p.score += pts; p.gameScore += pts; } }

  // Tire n éléments en évitant ceux déjà vus dans la soirée.
  pool(name) { return [...new Set([...(this.custom[name] ?? []), ...CONTENT[name][this.level]])]; }
  pick(name, n) {
    const used = (this.used[name] ??= new Set()), list = this.pool(name);
    if (list.filter((x) => !used.has(x)).length < n) list.forEach((x) => used.delete(x));
    // Les ajouts de l'admin passent en priorité : ce sont les plus drôles.
    const own = new Set(this.custom[name]);
    const fresh = shuffle(list.filter((x) => !used.has(x)));
    const out = shuffle([...fresh.filter((x) => own.has(x)), ...fresh.filter((x) => !own.has(x))].slice(0, n));
    out.forEach((x) => used.add(x));
    return out;
  }

  send(p, msg) { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  toast(p, text) { this.send(p, { t: 'toast', text }); }
  broadcast(msg, except) { for (const p of this.connected()) if (p.id !== except) this.send(p, msg); }
  update() {
    const players = [...this.players.values()].map(({ id, name, avatar, family, score, gameScore, plays, screen, ws }) =>
      ({ id, name, avatar, family, score, gameScore, plays, screen: !!screen, online: !!ws }));
    for (const p of this.connected()) {
      this.send(p, {
        t: 'state', code: this.code, me: p.id, host: this.host, anchor: this.anchor, admin: this.isAdmin(p), sound: this.sound(), players, seq: this.seq, results: this.results, level: this.level, pace: this.pace,
        ...(this.isAdmin(p) && { custom: this.custom, key: this.key }),
        game: this.game && { type: this.type, paused: !!this.paused, ...(!this.game.secretTimer && { left: this.paused ?? Math.max(0, this.deadline - Date.now()), duration: this.duration }), ...this.game.view(p) },
      });
    }
  }
}
