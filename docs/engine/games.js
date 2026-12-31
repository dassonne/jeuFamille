import { Loup } from './loup.js';
import { shuffle, clean, speedPoints, matches, near } from './util.js';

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
    if (this.options[m.i] === this.good) this.gains[p.id] = speedPoints(this.room.ratio());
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
  strokesFor() { return this.strokes; }
  choose(word) { this.word = word; this.phase = 'draw'; this.room.schedule(80000, () => this.reveal()); }
  action(p, m) {
    const isDrawer = p.id === this.drawer;
    if (this.phase === 'choose' && isDrawer && m.a === 'choose' && this.choices[m.i]) return this.choose(this.choices[m.i]);
    if (this.phase !== 'draw') return;
    if (isDrawer && m.a === 'draw') {
      const seg = segment(m.s);
      if (!seg || this.strokes.length > 8000) return false;
      this.strokes.push(seg);
      this.room.broadcast({ t: 'seg', s: seg }, p.id);
      return false; // rien d'autre à renvoyer
    }
    if (isDrawer && m.a === 'clear') { this.strokes = []; this.room.broadcast({ t: 'strokes', list: [] }); return false; }
    if (isDrawer || m.a !== 'guess' || this.found.includes(p.id)) return;
    const text = clean(m.text, 40);
    if (!text) return;
    if (matches(text, this.word)) {
      this.gains[p.id] = speedPoints(this.room.ratio());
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

// Vérifie un morceau de trait reçu d'un téléphone.
const segment = (s) => s && /^#[0-9a-f]{6}$/.test(s.c) && s.w > 0 && s.w <= 80 && Array.isArray(s.p) && s.p.length >= 2 && s.p.length <= 400
  && s.p.every(Number.isFinite) && { c: s.c, w: s.w, p: s.p };

// Téléphone dessiné : phrase → dessin → phrase… chaque carnet passe de main en main, puis on découvre tout.
class Chaine {
  static min = 3;
  constructor(room) {
    this.room = room; this.cast = shuffle(room.active().map((p) => p.id));
    this.steps = this.cast.length >= 5 ? 5 : 3;
    this.books = this.cast.map((id) => ({ owner: id, pages: [], idea: room.pick('chaine', 1)[0] }));
    this.step = -1;
  }
  start() { this.next(); }
  book(id) { const n = this.cast.length; return this.books[(this.cast.indexOf(id) - this.step + n * 9) % n]; }
  next() {
    if (++this.step >= this.steps) { this.b = 0; this.pg = -1; return this.turn(); }
    this.phase = this.step === 0 ? 'write' : this.step % 2 ? 'draw' : 'guess';
    this.work = new Map(this.cast.map((id) => [id, { text: '', strokes: [], done: false }]));
    for (const p of this.room.connected()) this.room.send(p, { t: 'strokes', list: this.strokesFor(p) });
    this.room.schedule({ write: 60000, draw: 80000, guess: 45000 }[this.phase], () => this.collect());
  }
  strokesFor(p) {
    if (this.phase === 'album') return this.page().strokes ?? [];
    if (!this.cast.includes(p.id)) return [];
    return this.phase === 'guess' ? this.book(p.id).pages.at(-1).strokes : this.work.get(p.id).strokes;
  }
  collect() {
    for (const id of this.cast) {
      const w = this.work.get(id), book = this.book(id);
      book.pages.push(this.phase === 'draw' ? { by: id, strokes: w.strokes } : { by: id, text: w.text || (this.phase === 'write' ? book.idea : '???') });
    }
    this.next();
  }
  page() { return this.books[this.b].pages[this.pg]; }
  turn() {
    if (++this.pg >= this.steps) { this.b++; this.pg = 0; }
    if (this.b >= this.books.length) return this.room.finish();
    this.phase = 'album'; this.likes = new Set(); this.kept = false;
    const page = this.page(), first = this.books[this.b].pages[0].text;
    // La phrase a survécu jusqu'au bout : tout le carnet gagne.
    if (this.pg === this.steps - 1 && (matches(page.text, first) || near(page.text, first))) {
      this.kept = true;
      for (const x of this.books[this.b].pages) this.room.award(x.by, 300);
    }
    this.room.broadcast({ t: 'strokes', list: page.strokes ?? [] });
    this.room.schedule(page.strokes ? 9000 : this.pg === this.steps - 1 ? 8000 : 5000, () => this.turn());
  }
  action(p, m) {
    if (this.phase === 'album') {
      if (m.a !== 'like' || this.likes.has(p.id) || this.page().by === p.id) return;
      this.likes.add(p.id); this.room.award(this.page().by, 50);
      return;
    }
    const w = this.work.get(p.id);
    if (!w || w.done) return;
    if (this.phase === 'draw') {
      if (m.a === 'draw') { const s = segment(m.s); if (s && w.strokes.length < 2500) w.strokes.push(s); return false; }
      if (m.a === 'clear') { w.strokes = []; this.room.send(p, { t: 'strokes', list: [] }); return false; }
      if (m.a !== 'done') return;
      if (!w.strokes.length) return this.room.toast(p, 'Dessine au moins un trait !');
    } else {
      if (m.a !== 'draft' && m.a !== 'done') return;
      w.text = clean(m.text, 80);
      if (m.a === 'draft') return false; // gardé si le temps s'écoule
      if (!w.text && this.phase === 'guess') return this.room.toast(p, 'Tente quelque chose !');
    }
    w.done = true;
    this.check();
  }
  check() {
    if (this.phase !== 'album' && this.room.active().filter((p) => this.cast.includes(p.id)).every((p) => this.work.get(p.id).done)) this.collect();
  }
  view(p) {
    if (this.phase === 'album') {
      const book = this.books[this.b], page = this.page();
      return { round: this.b + 1, total: this.books.length, phase: 'album', page: this.pg, pages: this.steps, owner: book.owner, by: page.by, text: page.text ?? null,
        before: book.pages.slice(0, this.pg).filter((x) => x.text).at(-1)?.text ?? null, first: book.pages[0].text,
        likes: this.likes.size, liked: this.likes.has(p.id), kept: this.kept, last: this.pg === this.steps - 1 };
    }
    const w = this.work.get(p.id), playing = !!w;
    return { round: this.step + 1, total: this.steps, phase: this.phase, cast: this.cast, playing, done: !!w?.done,
      answered: this.cast.filter((id) => this.work.get(id).done),
      ...(playing && this.phase === 'write' && { idea: this.book(p.id).idea }),
      ...(playing && this.phase === 'draw' && { prompt: this.book(p.id).pages.at(-1).text }) };
  }
}

// La bombe passe d'un téléphone à l'autre et explose à un moment que personne ne connaît.
class Bombe {
  static min = 2;
  constructor(room) { this.room = room; this.total = 6; this.items = room.pick('bombe', this.total); this.i = -1; this.holder = null; }
  get secretTimer() { return this.phase === 'bomb'; }
  start() { this.next(); }
  next() {
    if (++this.i >= this.total) return this.room.finish();
    this.phase = 'ready'; this.gains = {}; this.passes = 0;
    this.room.schedule(4500, () => this.light());
  }
  light() {
    this.phase = 'bomb'; this.move();
    this.room.schedule(18000 + Math.random() * 27000, () => this.boom());
  }
  move() {
    const others = this.room.active().filter((p) => p.id !== this.holder && p.id !== this.previous);
    const to = shuffle(others)[0] ?? this.room.active().find((p) => p.id !== this.holder);
    if (!to) return;
    this.previous = this.holder; this.holder = to.id; this.since = Date.now();
  }
  action(p, m) {
    // Un court délai évite de renvoyer la bombe sans répondre.
    if (this.phase !== 'bomb' || m.a !== 'pass' || p.id !== this.holder || Date.now() - this.since < 700) return;
    this.passes++; this.move();
  }
  check() { if (this.phase === 'bomb' && !this.room.active().some((p) => p.id === this.holder)) this.move(); }
  boom() {
    this.phase = 'reveal';
    for (const p of this.room.active()) if (p.id !== this.holder) { this.gains[p.id] = 200; this.room.award(p.id, 200); }
    this.room.schedule(7000, () => this.next());
  }
  view() {
    return { round: this.i + 1, total: this.total, phase: this.phase, theme: this.items[this.i], passes: this.passes,
      ...(this.phase !== 'ready' && { holder: this.holder }), ...(this.phase === 'reveal' && { gains: this.gains }) };
  }
}

/* Mini-défis de Panique !. make(difficile) renvoie { title, ms, data, good? } ; `good` reste dans le moteur. */
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const PAIRS = [['🐸', '🐢'], ['😀', '😃'], ['🍎', '🍅'], ['🐶', '🐻'], ['🌕', '🌝'], ['🦊', '🐱'], ['🍋', '🍌'], ['⚽', '🏀']];
const INKS = ['ROUGE', 'BLEU', 'VERT', 'JAUNE'];
const MICRO = {
  tap: (hard) => ({ title: `Tape ${hard ? 35 : 25} fois !`, ms: 9000, data: { n: hard ? 35 : 25 } }),
  freeze: () => ({ title: 'Ne touche à RIEN !', ms: 5000, data: {} }),
  stop: () => ({ title: 'Arrête à 5 secondes pile', ms: 9000, data: {} }),
  ink() {
    const [word, ink] = shuffle([0, 1, 2, 3]);
    return { title: 'De quelle couleur est ce mot ?', ms: 6000, data: { word: INKS[word], ink, options: INKS }, good: ink };
  },
  odd(hard) {
    const [a, b] = shuffle(PAIRS[int(0, PAIRS.length - 1)]), n = hard ? 35 : 25, good = int(0, n - 1);
    return { title: "Trouve l'intrus !", ms: 9000, data: { grid: Array.from({ length: n }, (_, i) => (i === good ? b : a)) }, good };
  },
  order: () => ({ title: 'Touche de 1 à 6, dans l’ordre', ms: 9000, data: { numbers: shuffle([1, 2, 3, 4, 5, 6]) } }),
  calc(hard) {
    const a = int(3, 9), b = int(3, 9), c = int(1, 9), r = hard ? a * b - c : a + b;
    const options = shuffle([r, r + 1, r - 1, r + 10]);
    return { title: hard ? `${a} × ${b} − ${c} = ?` : `${a} + ${b} = ?`, ms: 7000, data: { options }, good: options.indexOf(r) };
  },
  contrary() {
    const dir = int(0, 1);
    return { title: `Fais le CONTRAIRE\u00a0: touche ${dir ? 'la DROITE' : 'la GAUCHE'}`, ms: 4500, data: { options: ['GAUCHE', 'DROITE'] }, good: 1 - dir };
  },
  small() {
    const options = shuffle([...new Set([int(100, 299), int(300, 499), int(500, 699), int(700, 899)])]);
    return { title: 'Touche le plus PETIT nombre', ms: 5000, data: { options }, good: options.indexOf(Math.min(...options)) };
  },
};
class Panique {
  static min = 1;
  constructor(room) {
    this.room = room; this.total = 10; this.i = -1;
    const kinds = Object.keys(MICRO);
    this.list = [...shuffle(kinds), ...shuffle(kinds)].slice(0, this.total);
  }
  start() { this.next(); }
  next() {
    if (++this.i >= this.total) return this.room.finish();
    this.kind = this.list[this.i]; this.micro = MICRO[this.kind](this.room.level === 'adultes');
    this.out = new Map(); this.gains = {}; this.phase = 'ready';
    this.room.schedule(2800, () => { this.phase = 'play'; this.room.schedule(this.micro.ms, () => this.reveal()); });
  }
  action(p, m) {
    if (this.phase !== 'play' || m.a !== 'micro' || this.out.has(p.id)) return;
    const { good } = this.micro;
    if (this.kind === 'freeze') this.out.set(p.id, { ok: false });
    else if (this.kind === 'stop') { if (!(m.v >= 0 && m.v < 60000)) return; this.out.set(p.id, { ok: true, ms: Math.round(m.v) }); }
    else this.out.set(p.id, { ok: good === undefined ? m.v === true : m.v === good });
    this.check();
  }
  check() { if (this.phase === 'play' && this.room.active().every((p) => this.out.has(p.id))) this.reveal(); }
  reveal() {
    this.phase = 'reveal';
    if (this.kind === 'freeze') for (const p of this.room.active()) if (!this.out.has(p.id)) this.out.set(p.id, { ok: true });
    let ok = [...this.out].filter(([, o]) => o.ok);
    if (this.kind === 'stop') ok.sort((a, b) => Math.abs(a[1].ms - 5000) - Math.abs(b[1].ms - 5000));
    this.top = ok.map(([id]) => id);
    this.top.forEach((id, i) => { this.gains[id] = this.kind === 'freeze' ? 200 : Math.max(100, Math.round(1000 / 2 ** i)); this.room.award(id, this.gains[id]); });
    this.room.schedule(5000, () => this.next());
  }
  view(p) {
    return { round: this.i + 1, total: this.total, phase: this.phase, kind: this.kind, title: this.micro.title,
      ...(this.phase === 'play' && { data: this.micro.data }), answered: [...this.out.keys()], mine: this.out.get(p.id) ?? null,
      ...(this.phase === 'reveal' && { top: this.top, gains: this.gains, ...(this.kind === 'stop' && { times: Object.fromEntries([...this.out].map(([id, o]) => [id, o.ms])) }) }) };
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

export const GAMES = { chaine: Chaine, bombe: Bombe, panique: Panique, loup: Loup, imposteur: Imposteur, dessin: Dessin, blind: Blind, quiz: Quiz };
