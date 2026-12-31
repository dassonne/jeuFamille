// Jeux à un seul téléphone : tout se passe ici, même si la connexion coupe.
import { CONTENT, LEVELS } from './content.js';
import { esc, seg, toast, beep, unlockAudio } from './ui.js';

const shuffle = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
let draw = () => {}, quit = () => {}, tick, L = null;
const names = JSON.parse(localStorage.getItem('jf-local') || 'null') ?? { mime: ['Famille 1', 'Famille 2'], imposteur: ['', '', ''] };
let level = 'tous';
const deck = {};
const pull = (key) => {
  const k = key + level;
  if (!deck[k]?.length) deck[k] = shuffle(CONTENT[key][level]);
  return deck[k].pop();
};
export function openLocal(redraw, onQuit) { draw = redraw; quit = onQuit; L = { screen: 'menu' }; draw(); }
const top = (t) => `<div class="row between"><h2>${t}</h2><button class="btn alt sm" data-act="l-menu">Quitter</button></div>`;
const LIMITS = { mime: [2, 5], imposteur: [3, 10] };

export function viewLocal() {
  if (L.screen === 'menu') return `<div class="stack"><div class="row between"><h2>Un seul téléphone</h2><button class="btn alt sm" data-act="l-quit">Accueil</button></div>
    <div class="card stack tight"><h3>Pour qui ?</h3>${seg('l-level', LEVELS, level)}</div>
    <div class="games"><button class="game" style="--c:#8fd0b5" data-act="l-setup" data-v="mime"><span class="ico">🎭</span><b>Mimes</b><span>Famille contre famille, 60 secondes. De 2 à 5 équipes.</span></button>
    <button class="game" style="--c:#f39b86" data-act="l-setup" data-v="imposteur"><span class="ico">🕵️</span><b>L'imposteur</b><span>Le téléphone passe de main en main. De 3 à 10 joueurs.</span></button></div></div>`;
  if (L.screen === 'setup') {
    const list = names[L.game], [min, max] = LIMITS[L.game];
    return `<div class="stack">${top(L.game === 'mime' ? 'Mimes' : "L'imposteur")}<div class="card stack"><p>${L.game === 'mime'
      ? 'Une personne mime, son équipe devine. Un point par mot trouvé, trois manches.' : 'Tout le monde voit le mot secret, sauf l’imposteur. Chacun dit un indice, puis on vote.'}</p>
      ${list.map((n, i) => `<div class="row"><input class="grow" aria-label="Nom ${i + 1}" maxlength="16" placeholder="${L.game === 'mime' ? 'Famille' : 'Joueur'} ${i + 1}" data-change="l-name" data-i="${i}" data-key="${L.game}${i}" value="${esc(n)}">
        ${list.length > min ? `<button class="btn alt sm" aria-label="Retirer ${i + 1}" data-act="l-del" data-i="${i}">✕</button>` : ''}</div>`).join('')}
      ${list.length < max ? '<button class="btn alt" data-act="l-add">Ajouter</button>' : ''}<button class="btn" data-act="l-go">Commencer</button></div></div>`;
  }
  if (L.game === 'mime') {
    const team = esc(L.teams[L.turn % L.teams.length].name);
    const board = `<ol class="rank">${[...L.teams].sort((a, b) => b.score - a.score).map((t) => `<li>${esc(t.name)}<b>${t.score}</b></li>`).join('')}</ol>`;
    if (L.screen === 'ready') return `<div class="stack">${top(`Manche ${Math.floor(L.turn / L.teams.length) + 1} sur 3`)}<div class="card stack center"><h2>Au tour de ${team}</h2><p class="muted">Donnez le téléphone à la personne qui mime. Ni parole, ni bruitage !</p><button class="btn" data-act="l-start">C'est parti</button></div><div class="card">${board}</div></div>`;
    if (L.screen === 'play') return `<div class="stack"><div class="row between"><h3>${team}</h3><span class="secs">${L.left}</span></div><div class="card reel">${esc(L.word)}</div>
      <button class="btn" style="min-height:90px;font-size:24px" data-act="l-hit">Trouvé ! (${L.hits.length})</button><button class="btn alt" data-act="l-pass">Passer</button></div>`;
    if (L.screen === 'recap') return `<div class="stack">${top('Temps écoulé')}<div class="card stack center"><p class="big">${L.hits.length}</p><p>${L.hits.map(esc).join(', ') || 'Aucun mot cette fois.'}</p><button class="btn" data-act="l-next">Suite</button></div></div>`;
    return `<div class="stack">${top('Résultat')}<div class="card">${board}</div><button class="btn" data-act="l-go">Rejouer</button></div>`;
  }
  const who = esc(L.players[L.i]);
  if (L.screen === 'pass') return `<div class="stack">${top('Mot secret')}<div class="card stack center"><h2>Passe le téléphone à ${who}</h2>
    <button class="secret" data-hold><span>${L.shown ? (L.bad === L.i ? '<b class="word">Tu es l’imposteur</b><br>Fais semblant de connaître le mot.' : `Le mot est<br><b class="word">${esc(L.word)}</b>`) : 'Reste appuyé pour voir<br>sans le montrer aux autres'}</span></button>
    <button class="btn" data-act="l-seen" ${L.seen ? '' : 'disabled'}>${L.i + 1 < L.players.length ? "C'est vu, au suivant" : "C'est vu, on commence"}</button></div></div>`;
  if (L.screen === 'talk') return `<div class="stack">${top('Discussion')}<div class="card stack"><p><b>${esc(L.players[L.first])}</b> commence. Chacun dit un seul mot en rapport avec le mot secret, on fait deux tours, puis on accuse.</p><h3>Qui le groupe accuse-t-il ?</h3>
    <div class="opts two">${L.players.map((p, i) => `<button class="opt" data-act="l-accuse" data-i="${i}">${esc(p)}</button>`).join('')}</div></div></div>`;
  return `<div class="stack">${top('Verdict')}<div class="card stack center"><p class="big">${L.accused === L.bad ? '🎯' : '😈'}</p><h2>${L.accused === L.bad ? 'Démasqué !' : "L'imposteur gagne !"}</h2>
    <p>L'imposteur était <b>${esc(L.players[L.bad])}</b>.<br>Le mot était <b>${esc(L.word)}</b>.</p>${L.accused === L.bad ? '<p class="muted">Dernière chance : si l’imposteur avait deviné le mot avant de le lire ici, il gagne quand même.</p>' : ''}<button class="btn" data-act="l-go">Nouvelle manche</button></div></div>`;
}

export function holdLocal(on) { if (L?.screen === 'pass' && L.shown !== on) { L.shown = on; if (on) L.seen = true; draw(); } }

export function actLocal(act, d, value) {
  const list = names[L.game];
  const save = () => localStorage.setItem('jf-local', JSON.stringify(names));
  if (act === 'l-quit') { clearInterval(tick); L = null; return quit(); }
  if (act === 'l-menu') { clearInterval(tick); L = { screen: 'menu' }; }
  if (act === 'l-level') level = d.v;
  if (act === 'l-setup') L = { screen: 'setup', game: d.v };
  if (act === 'l-name') { list[d.i] = value.trim(); save(); return; }
  if (act === 'l-add') { list.push(''); save(); }
  if (act === 'l-del') { list.splice(d.i, 1); save(); L.game = L.game; draw(); document.querySelectorAll('[data-change=l-name]').forEach((e, i) => { e.value = list[i]; }); return; }
  if (act === 'l-go') {
    unlockAudio();
    const full = list.map((n, i) => n || `${L.game === 'mime' ? 'Famille' : 'Joueur'} ${i + 1}`);
    if (new Set(full.map((n) => n.toLowerCase())).size < full.length) return toast('Deux noms sont identiques.');
    if (L.game === 'mime') L = { game: 'mime', screen: 'ready', turn: 0, teams: full.map((name) => ({ name, score: 0 })) };
    else { const r = () => Math.floor(Math.random() * full.length); L = { game: 'imposteur', screen: 'pass', players: full, i: 0, bad: r(), first: r(), word: pull('imposteur') }; }
  }
  if (act === 'l-start') {
    unlockAudio();
    const end = Date.now() + 60000;
    Object.assign(L, { screen: 'play', hits: [], word: pull('mime'), left: 60 });
    clearInterval(tick);
    tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left === L.left) return;
      L.left = left;
      if (!left) { clearInterval(tick); beep(); L.teams[L.turn % L.teams.length].score += L.hits.length; L.screen = 'recap'; }
      draw();
    }, 200);
  }
  if (act === 'l-hit') { L.hits.push(L.word); L.word = pull('mime'); }
  if (act === 'l-pass') L.word = pull('mime');
  if (act === 'l-next') { L.turn++; L.screen = L.turn >= L.teams.length * 3 ? 'end' : 'ready'; }
  if (act === 'l-seen') { L.i++; L.shown = L.seen = false; if (L.i >= L.players.length) L.screen = 'talk'; }
  if (act === 'l-accuse') { L.accused = Number(d.i); L.screen = 'verdict'; }
  draw();
}
