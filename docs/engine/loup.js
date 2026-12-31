import { shuffle } from './util.js';

const wolves = (n) => (n >= 16 ? 4 : n >= 12 ? 3 : n >= 7 ? 2 : 1);

// Loup-garou sans meneur. La nuit, chacun désigne quelqu'un sur son écran : impossible de repérer les loups au bruit.
export class Loup {
  static min = 5;
  constructor(room) {
    this.room = room; this.cast = shuffle(room.active().map((p) => p.id)); this.night = 0;
    const n = this.cast.length;
    const deck = [...Array(wolves(n)).fill('loup'), 'voyante', ...(n >= 6 ? ['sorciere'] : []), ...(n >= 7 ? ['chasseur'] : [])];
    this.roles = Object.fromEntries(this.cast.map((id, i) => [id, deck[i] ?? 'villageois']));
    this.cast = shuffle(this.cast);
    this.alive = new Set(this.cast); this.seen = {}; this.heal = this.poison = true;
  }
  is(role) { return this.cast.filter((id) => this.alive.has(id) && this.roles[id] === role); }
  here(ids) { return this.room.active().filter((p) => ids.includes(p.id)).map((p) => p.id); }
  enter(phase, ms, fn) { this.phase = phase; this.picks = new Map(); this.room.schedule(ms, fn); }

  start() { this.enter('role', 25000, () => this.dusk()); }
  dusk() { this.night++; this.victim = null; this.enter('night', 45000, () => this.nightEnds()); }
  nightEnds() {
    const count = {};
    for (const id of this.is('loup')) { const t = this.picks.get(id); if (t && this.alive.has(t)) count[t] = (count[t] ?? 0) + 1; }
    const top = Math.max(0, ...Object.values(count));
    this.victim = shuffle(Object.keys(count).filter((id) => count[id] === top))[0] ?? null;
    this.toPoison = null; this.saved = false;
    if (this.is('sorciere').length) this.enter('witch', 25000, () => this.dawn()); else this.dawn();
  }
  dawn() { this.announce('dawn', [this.saved ? null : this.victim, this.toPoison]); }
  announce(phase, ids, votes) {
    this.out = [...new Set(ids)].filter((id) => this.alive.has(id));
    this.out.forEach((id) => this.alive.delete(id));
    this.ballot = votes ?? null; this.from = phase === 'shot' ? this.from : phase;
    const hunter = this.out.find((id) => this.roles[id] === 'chasseur');
    this.enter(phase, 12000, () => {
      if (hunter && this.here([hunter]).length && this.alive.size) { this.hunter = hunter; this.enter('hunter', 25000, () => this.proceed()); } else this.proceed();
    });
  }
  winner() {
    const w = this.is('loup').length;
    return !w ? 'village' : w >= this.alive.size - w ? 'loups' : null;
  }
  proceed() {
    this.win = this.winner();
    if (this.win) return this.end();
    if (this.from === 'verdict') return this.dusk();
    this.enter('day', 45000 + this.alive.size * 12000, () => this.enter('vote', 45000, () => this.tally()));
  }
  tally() {
    const count = {};
    for (const t of this.picks.values()) count[t] = (count[t] ?? 0) + 1;
    const top = Math.max(0, ...Object.values(count)), first = Object.keys(count).filter((id) => count[id] === top);
    this.announce('verdict', first.length === 1 ? first : [], Object.fromEntries(this.picks));
  }
  end() {
    this.gains = {};
    for (const id of this.cast) if ((this.roles[id] === 'loup') === (this.win === 'loups')) {
      this.gains[id] = (this.win === 'loups' ? 1500 : 1000) + (this.alive.has(id) ? 300 : 0);
      this.room.award(id, this.gains[id]);
    }
    this.enter('reveal', 30000, () => this.room.finish());
  }

  action(p, m) {
    const id = p.id, role = this.roles[id], target = this.alive.has(m.id) ? m.id : null;
    if (this.phase === 'hunter') { if (id === this.hunter && m.a === 'pick' && target) this.announce('shot', [target]); return; }
    if (!this.alive.has(id)) return;
    if (this.phase === 'role' && m.a === 'ready') this.picks.set(id, true);
    else if (this.phase === 'night' && m.a === 'pick' && target && target !== id) {
      if (role === 'loup') { if (this.roles[target] === 'loup') return; } // un loup peut changer d'avis
      else if (this.picks.has(id)) return;
      this.picks.set(id, target);
      if (role === 'voyante') this.seen[target] = this.roles[target];
    } else if (this.phase === 'witch' && role === 'sorciere' && !this.picks.has(id)) {
      if (m.a === 'heal' && this.heal && this.victim) { this.heal = false; this.saved = true; }
      else if (m.a === 'pick' && this.poison && target && target !== id && target !== this.victim) { this.poison = false; this.toPoison = target; }
      else if (m.a !== 'pass') return;
      this.picks.set(id, true);
    } else if (this.phase === 'vote' && m.a === 'pick' && target && target !== id && !this.picks.has(id)) this.picks.set(id, target);
    else return;
    this.check();
  }
  check() {
    for (const id of this.alive) if (!this.room.players.has(id)) this.alive.delete(id); // retiré de la partie
    const all = this.here([...this.alive]).every((id) => this.picks.has(id));
    if (this.phase === 'role' && all) this.dusk();
    else if (this.phase === 'night' && all && new Set(this.here(this.is('loup')).map((id) => this.picks.get(id))).size <= 1) this.nightEnds();
    else if (this.phase === 'witch' && this.here(this.is('sorciere')).every((id) => this.picks.has(id))) this.dawn();
    else if (this.phase === 'vote' && all) this.tally();
    else if (this.phase === 'hunter' && !this.here([this.hunter]).length) this.proceed();
  }
  view(p) {
    const id = p.id, role = this.roles[id] ?? null, alive = this.alive.has(id), wolf = role === 'loup', over = this.phase === 'reveal';
    const show = ['dawn', 'verdict', 'shot'].includes(this.phase);
    return {
      round: this.night || 1, phase: this.phase, cast: this.cast, alive: [...this.alive], role, living: alive,
      dead: this.cast.filter((x) => !this.alive.has(x)).map((x) => ({ id: x, role: this.roles[x] })),
      // Pendant la nuit, les loups voient leurs choix ; pour les autres, seul « a joué » est visible.
      answered: this.phase === 'witch' ? [] : [...this.picks.keys()], mine: this.picks.get(id) ?? null,
      deck: Object.values(this.roles).reduce((o, r) => ({ ...o, [r]: (o[r] ?? 0) + 1 }), {}),
      ...(wolf && { mates: this.cast.filter((x) => x !== id && this.roles[x] === 'loup'),
        ...(this.phase === 'night' && { pack: Object.fromEntries([...this.picks].filter(([x]) => this.roles[x] === 'loup')) }) }),
      ...(role === 'voyante' && { seen: this.seen }),
      ...(this.phase === 'witch' && role === 'sorciere' && alive && { victim: this.victim, heal: this.heal, poison: this.poison }),
      ...(show && { out: this.out.map((x) => ({ id: x, role: this.roles[x] })), ballot: this.ballot }),
      ...(this.phase === 'hunter' && { hunter: this.hunter }),
      // Les éliminés deviennent des fantômes : ils savent tout, en silence. Sauf le chasseur, qui doit encore tirer.
      ...((over || (role && !alive && this.phase !== 'hunter' && !show)) && { roles: this.roles }),
      ...(over && { win: this.win, gains: this.gains }),
    };
  }
}
