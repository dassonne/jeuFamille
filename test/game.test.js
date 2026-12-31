import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../docs/engine/room.js';
import { matches, near } from '../docs/engine/util.js';
import { CONTENT } from '../docs/content.js';
import { parseTune } from '../docs/ui.js';

function setup(n) {
  const room = new Room('TEST');
  const ps = Array.from({ length: n }, (_, i) => add(room, i));
  return { room, ps };
}
function add(room, i) {
  const ws = { readyState: 1, log: [], send(m) { this.log.push(JSON.parse(m)); }, close() {} };
  const { player } = room.join(ws, { token: `token-${i}`, name: `J${i}`, avatar: '🦊', family: `F${i % 5}` });
  return Object.assign(player, { last: () => ws.log.findLast((m) => m.t === 'state'), sock: ws });
}
const act = (room, p, a, more) => room.handle(p, { t: 'act', seq: room.seq, a, ...more });
const start = (room, p, game) => room.handle(p, { t: 'start', game });

test('chaque jeu va au bout avec 10 joueurs, sans fuite des réponses', () => {
  for (const type of ['quiz', 'blind', 'bluff', 'vote', 'dessin', 'imposteur']) for (const level of ['enfants', 'tous', 'adultes']) {
    const { room, ps } = setup(10);
    room.handle(ps[0], { t: 'settings', level });
    start(room, ps[0], type);
    let steps = 0;
    while (room.game && steps++ < 200) {
      const g = room.game, phase = g.phase, seq = room.seq;
      if (phase !== 'reveal') for (const p of ps) {
        const v = p.last().game;
        if (type === 'quiz' || type === 'blind') assert.equal(v.good, undefined);
        if (type === 'bluff' && phase === 'vote') assert.ok(v.options.every((o) => !('by' in o)));
        if (type === 'dessin' && phase === 'draw' && p.id !== g.drawer) assert.equal(v.word, undefined);
        if (type === 'imposteur' && g.bad.includes(p.id)) assert.equal(v.word, undefined);
      }
      for (const p of ps) {
        if (room.seq !== seq) break;
        if (phase === 'question') act(room, p, 'answer', { i: ps.indexOf(p) % 4 });
        if (phase === 'write') act(room, p, 'write', { text: `définition de ${p.name}` });
        if (phase === 'vote' && type === 'bluff') act(room, p, 'vote', { i: g.options.findIndex((o) => o.by === 'truth') });
        if (phase === 'vote' && type !== 'bluff') act(room, p, 'vote', { id: type === 'vote' ? ps[1].id : g.bad.find((x) => x !== p.id) ?? ps.find((x) => x !== p).id });
        if (phase === 'choose' && p.id === g.drawer) act(room, p, 'choose', { i: 0 });
        if (phase === 'draw') act(room, p, 'guess', { text: `un ${g.word}` });
        if (phase === 'guess' && g.caught.includes(p.id)) act(room, p, 'guess', { i: g.options.indexOf(g.word) });
      }
      if (room.seq === seq) room.handle(ps[0], { t: 'skip', seq });
    }
    assert.equal(room.game, null, type);
    assert.equal(room.results.type, type);
    assert.ok(ps.some((p) => p.score > 0), type);
    room.destroy();
  }
});

test('admin : droits, pause, transfert, animation sans jouer', () => {
  const { room, ps: [a, b, c] } = setup(4);
  start(room, b, 'quiz'); assert.equal(room.game, null);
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
  room.handle(a, { t: 'settings', custom: { vote: ['chanterait à table'] } });
  start(room, a, 'vote');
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
  room.handle(t, { t: 'stop' }); assert.equal(room.game, null);
  const copy = new Room('TEST'); copy.restore(JSON.parse(JSON.stringify(room.snapshot())));
  assert.equal(copy.key, room.key); assert.ok(copy.players.get(t.id).screen);
  room.destroy(); copy.destroy();
});
