import { shuffle, clean, normalize, matches, near } from './util.js';

/* Chaque jeu fournit :
   start()              démarre la partie
   action(player, msg)  traite une action (les actions périmées sont déjà filtrées par le salon)
   view(player)         ce que ce joueur a le droit de voir
   check()              avance si tout le monde a joué (aussi appelé quand quelqu'un se déconnecte) */

class Quiz {
  static min = 1;
  constructor(room) { this.room = room; this.total = 8; this.i = -1; }
  start() { this.items ??= this.room.pick('quiz', this.total); this.next(); }
  next() {
    if (++this.i >= this.total) return this.room.finish();
    this.load(this.items[this.i]);
    this.answers = new Map(); this.gains = {}; this.phase = 'question';
    this.room.schedule(20000, () => this.reveal());
  }
  load([q, good, ...bad]) { this.q = q; this.good = good; this.options = shuffle([good, ...bad]); }
  action(p, m) {
    if (this.phase !== 'question' || m.a !== 'answer' || this.answers.has(p.id) || !this.options[m.i]) return;
    this.answers.set(p.id, m.i);
    if (this.options[m.i] === this.good) this.gains[p.id] = 500 + Math.round(500 * this.room.ratio());
    this.check();
  }
  check() { if (this.phase === 'question' && this.room.active().every((p) => this.answers.has(p.id))) this.reveal(); }
  reveal() {
    this.phase = 'reveal';
    for (const [id, pts] of Object.entries(this.gains)) this.room.award(id, pts);
    this.room.schedule(8000, () => this.next());
  }
  view(p) {
    const done = this.phase === 'reveal';
    return {
      round: this.i + 1, total: this.total, phase: this.phase, q: this.q, options: this.options,
      mine: this.answers.get(p.id) ?? null, answered: [...this.answers.keys()],
      ...(done && { good: this.options.indexOf(this.good), gains: this.gains, picks: Object.fromEntries(this.answers) }),
    };
  }
}

// Même mécanique que le quiz, mais la question est un air joué par le téléphone de l'admin.
class Blind extends Quiz {
  constructor(room) { super(room); this.items = room.pick('blind', this.total); }
  load([title, tempo, notes]) {
    this.q = 'Quel est cet air ?'; this.good = title; this.tune = { tempo, notes };
    const others = this.room.pool('blind').map(([t]) => t).filter((t) => t !== title);
    this.options = shuffle([title, ...shuffle(others).slice(0, 3)]);
  }
  view(p) { return { ...super.view(p), tune: this.tune }; }
}

class Dessin {
  static min = 2;
  constructor(room) { this.room = room; this.order = shuffle(room.active().map((p) => p.id)); this.total = this.order.length; this.i = -1; }
  start() { this.next(); }
  next() {
    this.i++;
    while (this.i < this.total && !this.room.active().some((p) => p.id === this.order[this.i])) this.i++;
    if (this.i >= this.total || this.room.active().length < 2) return this.room.finish();
    this.drawer = this.order[this.i]; this.word = null; this.found = []; this.feed = []; this.gains = {};
    this.strokes = []; this.phase = 'choose'; this.choices = this.room.pick('dessin', 3);
    this.room.broadcast({ t: 'strokes', list: [] });
    this.room.schedule(15000, () => this.choose(this.choices[0]));
  }
  choose(word) { this.word = word; this.phase = 'draw'; this.room.schedule(80000, () => this.reveal()); }
  action(p, m) {
    const isDrawer = p.id === this.drawer;
    if (this.phase === 'choose' && isDrawer && m.a === 'choose' && this.choices[m.i]) return this.choose(this.choices[m.i]);
    if (this.phase !== 'draw') return;
    if (isDrawer && m.a === 'draw') {
      const s = m.s;
      if (!s || !/^#[0-9a-f]{6}$/.test(s.c) || !(s.w > 0 && s.w <= 80) || !Array.isArray(s.p) || s.p.length < 2 || s.p.length > 400
        || !s.p.every(Number.isFinite) || this.strokes.length > 8000) return;
      const seg = { c: s.c, w: s.w, p: s.p };
      this.strokes.push(seg);
      this.room.broadcast({ t: 'seg', s: seg }, p.id);
      return false; // rien d'autre à renvoyer
    }
    if (isDrawer && m.a === 'clear') { this.strokes = []; this.room.broadcast({ t: 'strokes', list: [] }); return false; }
    if (isDrawer || m.a !== 'guess' || this.found.includes(p.id)) return;
    const text = clean(m.text, 40);
    if (!text) return;
    if (matches(text, this.word)) {
      this.gains[p.id] = 300 + Math.round(700 * this.room.ratio());
      this.found.push(p.id);
      this.feed.push({ id: p.id, ok: true });
      this.check();
    } else {
      this.feed.push({ id: p.id, text });
      if (near(text, this.word)) this.room.toast(p, 'Tout près !');
    }
    this.feed = this.feed.slice(-6);
  }
  check() {
    if (this.phase === 'draw' && this.room.active().every((p) => p.id === this.drawer || this.found.includes(p.id))) this.reveal();
  }
  reveal() {
    this.phase = 'reveal';
    const others = Math.max(1, this.room.active().filter((p) => p.id !== this.drawer).length, this.found.length);
    if (this.found.length) this.gains[this.drawer] = Math.round(800 * this.found.length / others);
    for (const [id, pts] of Object.entries(this.gains)) this.room.award(id, pts);
    this.room.schedule(8000, () => this.next());
  }
  view(p) {
    const drawing = p.id === this.drawer;
    return {
      round: this.i + 1, total: this.total, phase: this.phase, drawer: this.drawer, found: this.found, feed: this.feed,
      ...(this.word && { hint: this.word.replace(/[^\s'-]/g, '_') }),
      ...(this.phase === 'choose' && drawing && { choices: this.choices }),
      ...((drawing || this.phase === 'reveal' || this.found.includes(p.id)) && { word: this.word }),
      ...(this.phase === 'reveal' && { gains: this.gains }),
    };
  }
}

const tidy = (s) => { const t = clean(s, 120).replace(/[.\s]+$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };

class Bluff {
  static min = 2;
  constructor(room) { this.room = room; this.total = 5; this.items = room.pick('bluff', this.total); this.i = -1; }
  start() { this.next(); }
  next() {
    if (++this.i >= this.total) return this.room.finish();
    [this.word, this.truth] = this.items[this.i];
    this.texts = new Map(); this.votes = new Map(); this.options = []; this.gains = {}; this.phase = 'write';
    this.room.schedule(75000, () => this.vote());
  }
  action(p, m) {
    if (this.phase === 'write' && m.a === 'write' && !this.texts.has(p.id)) {
      const text = tidy(m.text);
      if (text.length < 3) return this.room.toast(p, 'Un peu plus long !');
      if ([this.truth, ...this.texts.values()].some((t) => normalize(t) === normalize(text)))
        return this.room.toast(p, 'Déjà proposé, trouve autre chose !');
      this.texts.set(p.id, text);
      this.check();
    } else if (this.phase === 'vote' && m.a === 'vote' && !this.votes.has(p.id)) {
      const o = this.options[m.i];
      if (!o || o.by === p.id) return;
      this.votes.set(p.id, m.i);
      this.check();
    }
  }
  check() {
    const done = this.phase === 'write' ? this.texts : this.phase === 'vote' ? this.votes : null;
    if (done && this.room.active().every((p) => done.has(p.id))) this.phase === 'write' ? this.vote() : this.reveal();
  }
  vote() {
    const list = [{ text: this.truth, by: 'truth' }, ...[...this.texts].map(([by, text]) => ({ by, text }))];
    // À peu de joueurs, on complète avec de fausses définitions.
    const decoys = shuffle(this.room.pool('bluff').filter(([w]) => w !== this.word));
    while (list.length < 4) list.push({ text: decoys.pop()[1], by: 'decoy' });
    this.options = shuffle(list);
    this.phase = 'vote';
    this.room.schedule(40000, () => this.reveal());
  }
  reveal() {
    this.phase = 'reveal';
    const add = (id, n) => { this.gains[id] = (this.gains[id] ?? 0) + n; };
    for (const [id, i] of this.votes) {
      const { by } = this.options[i];
      if (by === 'truth') add(id, 1000);
      else if (by !== 'decoy') add(by, 500);
    }
    for (const [id, pts] of Object.entries(this.gains)) this.room.award(id, pts);
    this.room.schedule(20000, () => this.next());
  }
  view(p) {
    const done = this.phase === 'reveal';
    return {
      round: this.i + 1, total: this.total, phase: this.phase, word: this.word,
      mine: this.texts.get(p.id) ?? null, myVote: this.votes.get(p.id) ?? null,
      answered: [...(this.phase === 'write' ? this.texts : this.votes).keys()],
      options: this.options.map((o) => (done ? o : { text: o.text, own: o.by === p.id })),
      ...(done && { picks: Object.fromEntries(this.votes), gains: this.gains }),
    };
  }
}

class Vote {
  static min = 3;
  constructor(room) { this.room = room; this.total = 8; this.items = room.pick('vote', this.total); this.i = -1; }
  start() { this.next(); }
  next() {
    if (++this.i >= this.total) return this.room.finish();
    this.votes = new Map(); this.gains = {}; this.phase = 'vote';
    this.room.schedule(30000, () => this.reveal());
  }
  action(p, m) {
    if (this.phase !== 'vote' || m.a !== 'vote' || this.votes.has(p.id) || !this.room.players.get(m.id)?.plays) return;
    this.votes.set(p.id, m.id);
    this.check();
  }
  check() { if (this.phase === 'vote' && this.room.active().every((p) => this.votes.has(p.id))) this.reveal(); }
  reveal() {
    this.phase = 'reveal';
    const count = {};
    for (const id of this.votes.values()) count[id] = (count[id] ?? 0) + 1;
    const top = Math.max(0, ...Object.values(count));
    this.winners = top > 1 ? Object.keys(count).filter((id) => count[id] === top) : [];
    for (const [id, choice] of this.votes) if (this.winners.includes(choice)) { this.gains[id] = 500; this.room.award(id, 500); }
    this.room.schedule(12000, () => this.next());
  }
  view(p) {
    return {
      round: this.i + 1, total: this.total, phase: this.phase, q: this.items[this.i],
      mine: this.votes.get(p.id) ?? null, answered: [...this.votes.keys()],
      ...(this.phase === 'reveal' && { picks: Object.fromEntries(this.votes), winners: this.winners, gains: this.gains }),
    };
  }
}

class Imposteur {
  static min = 3;
  constructor(room) { this.room = room; this.total = 3; this.i = -1; }
  start() { this.next(); }
  next() {
    if (++this.i >= this.total || this.room.active().length < 3) return this.room.finish();
    const ids = shuffle(this.room.active().map((p) => p.id));
    this.cast = ids; // ordre de parole
    this.bad = shuffle(ids).slice(0, ids.length >= 8 ? 2 : 1);
    [this.word] = this.room.pick('imposteur', 1);
    this.options = shuffle([this.word, ...shuffle(this.room.pool('imposteur').filter((w) => w !== this.word)).slice(0, 5)]);
    this.votes = new Map(); this.guesses = new Map(); this.gains = {}; this.caught = []; this.phase = 'talk';
    this.room.schedule(60000 + ids.length * 15000, () => this.vote());
  }
  vote() { this.phase = 'vote'; this.room.schedule(45000, () => this.tally()); }
  here(ids) { return this.room.active().filter((p) => ids.includes(p.id)); }
  action(p, m) {
    if (!this.cast.includes(p.id)) return;
    if (this.phase === 'vote' && m.a === 'vote' && !this.votes.has(p.id) && m.id !== p.id && this.cast.includes(m.id)) this.votes.set(p.id, m.id);
    else if (this.phase === 'guess' && m.a === 'guess' && this.caught.includes(p.id) && !this.guesses.has(p.id) && this.options[m.i]) this.guesses.set(p.id, m.i);
    else return;
    this.check();
  }
  check() {
    if (this.phase === 'vote' && this.here(this.cast).every((p) => this.votes.has(p.id))) this.tally();
    else if (this.phase === 'guess' && this.here(this.caught).every((p) => this.guesses.has(p.id))) this.reveal();
  }
  tally() {
    const count = {};
    for (const id of this.votes.values()) count[id] = (count[id] ?? 0) + 1;
    // Les plus accusés sont démasqués ; une égalité qui dépasse le nombre d'imposteurs les sauve.
    const top = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, this.bad.length);
    this.caught = top.filter((id) => this.bad.includes(id) && Object.keys(count).filter((x) => count[x] >= count[id]).length <= this.bad.length);
    if (!this.caught.length) return this.reveal();
    this.phase = 'guess'; this.room.schedule(20000, () => this.reveal());
  }
  reveal() {
    this.phase = 'reveal';
    for (const id of this.bad) {
      if (!this.caught.includes(id)) this.gains[id] = 1000;
      else if (this.options[this.guesses.get(id)] === this.word) this.gains[id] = 500;
    }
    for (const [id, to] of this.votes) if (!this.bad.includes(id) && this.bad.includes(to)) this.gains[id] = 500;
    for (const [id, pts] of Object.entries(this.gains)) this.room.award(id, pts);
    this.room.schedule(20000, () => this.next());
  }
  view(p) {
    const playing = this.cast.includes(p.id), bad = this.bad.includes(p.id), done = this.phase === 'reveal';
    return {
      round: this.i + 1, total: this.total, phase: this.phase, cast: this.cast, nbBad: this.bad.length,
      role: !playing ? 'spectateur' : bad ? 'imposteur' : 'innocent', mine: this.votes.get(p.id) ?? null,
      answered: [...(this.phase === 'vote' ? this.votes : this.guesses).keys()],
      ...((playing && !bad || done) && { word: this.word }),
      ...((this.phase === 'guess' || done) && { caught: this.caught }),
      ...(this.phase === 'guess' && this.caught.includes(p.id) && { options: this.options, myGuess: this.guesses.get(p.id) ?? null }),
      ...(done && { bad: this.bad, picks: Object.fromEntries(this.votes), gains: this.gains,
        guessed: Object.fromEntries([...this.guesses].map(([id, i]) => [id, this.options[i]])) }),
    };
  }
}

export const GAMES = { imposteur: Imposteur, bluff: Bluff, vote: Vote, dessin: Dessin, blind: Blind, quiz: Quiz };
