import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../docs/engine/room.js';
import { matches, near, speedPoints } from '../docs/engine/util.js';
import { CONTENT } from '../docs/content.js';
import { parseTune } from '../docs/ui.js';

function setup(n) {
  const room = new Room('TEST');
  const ps = Array.from({ length: n }, (_, i) => add(room, i));
  return { room, ps };
}
function add(room, i) {
  const ws = { readyState: 1, log: [], send(m) { this.log.push(JSON.parse(m)); if (this.log.length > 20) this.log.shift(); }, close() {} };
  const { player } = room.join(ws, { token: `token-${i}`, name: `J${i}`, avatar: '🦊', family: `F${i % 5}` });
  return Object.assign(player, { last: () => ws.log.findLast((m) => m.t === 'state'), sock: ws });
}
const act = (room, p, a, more) => room.handle(p, { t: 'act', seq: room.seq, a, ...more });
const start = (room, p, game) => room.handle(p, { t: 'start', game });

test('chaque jeu va au bout avec 10 joueurs, sans fuite des réponses', () => {
  for (const type of ['quiz', 'blind', 'chaine', 'bombe', 'panique', 'dessin', 'imposteur']) for (const level of ['enfants', 'tous', 'adultes']) {
    const { room, ps } = setup(10);
    room.handle(ps[0], { t: 'settings', level });
    start(room, ps[0], type);
    let steps = 0;
    while (room.game && steps++ < 300) {
      const g = room.game, phase = g.phase, seq = room.seq;
      if (phase !== 'reveal') for (const p of ps) {
        const v = p.last().game;
        if (type === 'quiz' || type === 'blind') assert.equal(v.good, undefined);
        if (type === 'bombe' && phase === 'bomb') { assert.equal(v.left, undefined); assert.equal(v.duration, undefined); }
        if (type === 'panique') assert.equal(JSON.stringify(v).includes('"good"'), false);
        if (type === 'dessin' && phase === 'draw' && p.id !== g.drawer) assert.equal(v.word, undefined);
        if (type === 'imposteur' && g.bad.includes(p.id)) assert.equal(v.word, undefined);
      }
      for (const p of ps) {
        if (room.seq !== seq) break;
        if (phase === 'question') act(room, p, 'answer', { i: ps.indexOf(p) % 4 });
        if (type === 'chaine' && phase === 'draw') act(room, p, 'draw', { s: { c: '#22201c', w: 10, p: [1, 1, 50, 50] } });
        if (type === 'chaine' && phase !== 'album') act(room, p, 'done', { text: 'une vache au ski' });
        if (phase === 'bomb') { g.since = 0; act(room, p, 'pass'); }
        if (phase === 'play') act(room, p, 'micro', { v: g.kind === 'stop' ? 4000 + 100 * ps.indexOf(p) : g.micro.good ?? true });
        if (phase === 'vote') act(room, p, 'vote', { id: g.bad.find((x) => x !== p.id) ?? ps.find((x) => x !== p).id });
        if (phase === 'choose' && p.id === g.drawer) act(room, p, 'choose', { i: 0 });
        if (phase === 'draw') act(room, p, 'guess', { text: `un ${g.word}` });
        if (phase === 'guess' && g.caught?.includes(p.id)) act(room, p, 'guess', { i: g.options.indexOf(g.word) });
      }
      if (room.seq === seq) room.handle(ps[0], { t: 'skip', seq });
    }
    assert.ok(!room.game, type);
    assert.equal(room.results.type, type);
    assert.ok(ps.some((p) => p.score > 0), type);
    room.destroy();
  }
});

test('admin : droits, pause, transfert, animation sans jouer', () => {
  const { room, ps: [a, b, c] } = setup(4);
  start(room, b, 'quiz'); assert.ok(!room.game);
  room.handle(b, { t: 'player', id: b.id, add: 500 }); assert.equal(b.score, 0);
  room.handle(a, { t: 'settings', plays: false });
  start(room, a, 'quiz');
  room.handle(a, { t: 'pause' });
  act(room, b, 'answer', { i: 0 }); assert.equal(room.game.answers.size, 0);
  room.handle(a, { t: 'pause' });
  act(room, a, 'answer', { i: 0 }); assert.equal(room.game.answers.size, 0);
  act(room, b, 'answer', { i: 0 }); assert.equal(room.game.answers.size, 1);
  room.handle(a, { t: 'stop' });
  room.handle(a, { t: 'player', id: b.id, admin: true }); assert.equal(room.host, b.id);
  room.handle(b, { t: 'kick', id: c.id }); assert.equal(room.players.has(c.id), false);
  assert.equal(b.last().custom !== undefined && a.last().custom === undefined, true);
  room.destroy();
});

test('déconnexion : on n’attend plus l’absent, et il retrouve ses points', () => {
  const { room, ps: [a, b] } = setup(2);
  a.score = 700;
  start(room, a, 'quiz');
  act(room, b, 'answer', { i: 0 });
  room.leave(a, a.sock);
  assert.equal(room.game.phase, 'reveal');
  const back = add(room, 0);
  assert.equal(back.id, a.id); assert.ok(back.score >= 700); assert.equal(room.host, a.id);
  assert.equal(room.players.size, 2);
  room.destroy();
});

test('un double appui sur « Passer » ne saute qu’une étape', () => {
  const { room, ps: [a] } = setup(1);
  start(room, a, 'quiz');
  const seq = room.seq;
  room.handle(a, { t: 'skip', seq }); room.handle(a, { t: 'skip', seq });
  assert.equal(room.game.i, 0); assert.equal(room.game.phase, 'reveal');
  room.destroy();
});

test('blagues de l’admin en priorité', () => {
  const { room, ps: [a] } = setup(3);
  room.handle(a, { t: 'settings', custom: { bombe: ['chanterait à table'] } });
  start(room, a, 'bombe');
  assert.ok(room.game.items.includes('chanterait à table'));
  room.destroy();
});

test('réponses tolérantes', () => {
  assert.ok(matches('Des ÉLÉPHANTS', 'éléphant')); assert.ok(matches('tour eiffel', 'tour Eiffel'));
  assert.ok(!matches('chaton', 'chat')); assert.ok(near('girage', 'girafe')); assert.ok(!near('chat', 'girafe'));
});

test('contenus valides', () => {
  for (const [k, levels] of Object.entries(CONTENT)) for (const list of Object.values(levels)) {
    const keys = list.map((x) => (Array.isArray(x) ? x[0] : x));
    assert.equal(new Set(keys).size, keys.length, k); assert.ok(keys.every(Boolean));
    if (k === 'quiz') for (const q of list) assert.equal(new Set(q).size, 5, q[0]);
    if (k === 'blind') for (const [t, , n] of list) assert.ok(parseTune(n).length > 7, t);
  }
});

test('la partie survit au rechargement du téléphone hôte', () => {
  const { room, ps: [a, b] } = setup(3);
  start(room, a, 'quiz'); room.handle(a, { t: 'stop' });
  room.handle(a, { t: 'player', id: b.id, add: 300 });
  const copy = new Room('TEST');
  copy.restore(JSON.parse(JSON.stringify(room.snapshot())));
  const a2 = add(copy, 0), b2 = add(copy, 1);
  assert.equal(copy.host, a2.id); assert.equal(b2.score, 300); assert.equal(copy.used.quiz.size, 8);
  room.destroy(); copy.destroy();
});

test('écran de contrôle : pilote sans jouer, avec la clé seulement', () => {
  const { room, ps: [a, b, c] } = setup(3);
  const link = (key, i) => { const ws = { readyState: 1, log: [], send(m) { this.log.push(JSON.parse(m)); }, close() {} }; return { ws, ...room.join(ws, { token: `tab-${i}`, name: 'Tablette', avatar: '📺', key }) }; };
  assert.ok(link('mauvaise', 1).error); assert.equal(room.players.size, 3);
  assert.equal(b.last().key, undefined); assert.equal(a.last().key, room.key);
  const { player: t, ws } = link(room.key, 2), last = () => ws.log.findLast((m) => m.t === 'state');
  assert.equal(room.host, a.id); assert.equal(last().admin, true); assert.equal(last().sound, t.id);
  room.handle(t, { t: 'settings', plays: true }); assert.equal(t.plays, false);
  start(room, t, 'imposteur');
  assert.ok(room.game && !room.game.cast.includes(t.id)); assert.equal(last().game.word, undefined);
  room.handle(t, { t: 'pause' }); assert.ok(room.paused); room.handle(a, { t: 'pause' }); assert.equal(room.paused, null);
  room.handle(b, { t: 'stop' }); assert.ok(room.game);
  room.handle(t, { t: 'stop' }); assert.ok(!room.game);
  const copy = new Room('TEST'); copy.restore(JSON.parse(JSON.stringify(room.snapshot())));
  assert.equal(copy.key, room.key); assert.ok(copy.players.get(t.id).screen);
  room.destroy(); copy.destroy();
});

test('téléphone dessiné : personne ne revoit un carnet, brouillons gardés, absents gérés', () => {
  const { room, ps } = setup(6);
  start(room, ps[0], 'chaine');
  const g = room.game;
  act(room, ps[1], 'draft', { text: 'mon brouillon' });
  room.handle(ps[0], { t: 'skip', seq: room.seq });
  assert.ok(g.books.some((b) => b.pages[0].text === 'mon brouillon'));
  assert.ok(g.books.every((b) => b.pages[0].text));
  room.leave(ps[5], ps[5].sock);
  while (g.phase !== 'album') room.handle(ps[0], { t: 'skip', seq: room.seq });
  for (const b of g.books) assert.equal(new Set(b.pages.map((x) => x.by)).size, 5);
  const by = room.players.get(g.page().by), fan = ps.find((p) => p !== by && p.ws), before = by.score;
  act(room, fan, 'like'); act(room, fan, 'like'); assert.equal(by.score, before + 50);
  room.destroy();
});

test('bombe : seul le porteur la passe, et elle quitte un joueur déconnecté', () => {
  const { room, ps } = setup(4);
  start(room, ps[0], 'bombe'); room.handle(ps[0], { t: 'skip', seq: room.seq });
  const g = room.game, h = g.holder, other = ps.find((p) => p.id !== h);
  g.since = 0; act(room, other, 'pass'); assert.equal(g.holder, h);
  const holder = room.players.get(h);
  room.leave(holder, holder.sock); assert.notEqual(g.holder, h);
  room.destroy();
});

test('une ancienne sauvegarde avec des jeux retirés se recharge', () => {
  const room = new Room('TEST');
  room.restore({ owner: null, level: 'tous', pace: 'normal', custom: { vote: ['x'], dessin: [] }, used: { vote: ['y'] }, players: [] });
  assert.deepEqual(room.custom.bombe, []);
  room.destroy();
});

test('loup-garou : 300 parties au hasard se terminent, sans fuite de rôle', () => {
  const wins = {};
  for (let k = 0; k < 300; k++) {
    const { room, ps } = setup(5 + (k % 12));
    start(room, ps[0], 'loup');
    const g = room.game;
    let steps = 0;
    while (room.game && steps++ < 400) {
      const seq = room.seq, phase = g.phase;
      if (steps === 6 && k % 5 === 0) room.leave(ps[1], ps[1].sock);
      if (steps === 9 && k % 7 === 0) room.handle(ps[0], { t: 'kick', id: ps[2].id });
      for (const p of ps) {
        if (!room.game || room.seq !== seq) break;
        if (!p.ws) continue;
        const v = p.last().game, wolf = g.roles[p.id] === 'loup';
        if (g.alive.has(p.id) && phase !== 'reveal') { assert.equal(v.roles, undefined); if (!wolf) { assert.equal(v.mates, undefined); assert.equal(v.pack, undefined); } }
        if (phase === 'witch' && g.roles[p.id] !== 'sorciere') assert.equal('victim' in v, false);
        const pool = [...g.alive].filter((x) => x !== p.id && !(wolf && g.roles[x] === 'loup')), id = pool[Math.floor(Math.random() * pool.length)];
        if (phase === 'role') act(room, p, 'ready');
        else if (phase === 'witch') act(room, p, ['heal', 'pass', 'pick'][k % 3], { id });
        else act(room, p, 'pick', { id });
      }
      if (room.game && room.seq === seq) room.handle(ps[0], { t: 'skip', seq });
    }
    assert.ok(!room.game, `partie ${k} bloquée en ${g.phase}, vivants ${g.alive.size}, hôte connecté ${!!room.players.get(room.host)?.ws}`);
    wins[g.win] = (wins[g.win] ?? 0) + 1;
    room.destroy();
  }
  assert.ok(wins.village > 30 && wins.loups > 30, JSON.stringify(wins));
});

test('loup-garou : la potion sauve, le chasseur tire', () => {
  const { room, ps } = setup(8);
  start(room, ps[0], 'loup');
  const g = room.game, by = (r) => ps.filter((p) => g.roles[p.id] === r);
  ps.forEach((p) => act(room, p, 'ready'));
  const [witch] = by('sorciere'), [hunter] = by('chasseur'), pack = by('loup');
  const night = () => ps.forEach((p) => g.alive.has(p.id) && act(room, p, 'pick', { id: pack.includes(p) ? hunter.id : ps.find((x) => x !== p && g.alive.has(x.id)).id }));
  night(); assert.equal(g.phase, 'witch'); assert.equal(g.victim, hunter.id);
  act(room, witch, 'heal'); assert.equal(g.phase, 'dawn'); assert.equal(g.out.length, 0);
  const skip = () => room.handle(ps[0], { t: 'skip', seq: room.seq });
  while (g.phase !== 'night') skip();
  night(); act(room, witch, 'pass'); assert.deepEqual(g.out, [hunter.id]);
  skip(); assert.equal(g.phase, 'hunter');
  act(room, hunter, 'pick', { id: pack[0].id });
  assert.equal(g.phase, 'shot'); assert.ok(!g.alive.has(pack[0].id));
  room.destroy();
});

test('rapidité : barème exponentiel, de 2000 à 100', () => {
  assert.equal(speedPoints(1), 2000); assert.equal(speedPoints(0), 100);
  // Chaque quart de temps perdu coûte moins que le précédent.
  const [a, b, c, d, e] = [1, 0.75, 0.5, 0.25, 0].map(speedPoints);
  assert.ok(a - b > 2 * (b - c) && b - c > 2 * (c - d) && c - d > 2 * (d - e));
});
