import { $, esc, seg, toast, paint, playTune, stopTune, unlockAudio, say, blip, boom } from './ui.js';
import { LEVELS } from './content.js';
import { hostRoom, joinRoom, ownsRoom } from './net.js';
import qrcode from './vendor/qrcode.mjs';
import { openLocal, viewLocal, actLocal, holdLocal } from './local.js';

const AVATARS = [...'🦊🐸🐼🦁🐙🦄🐧🐯🐨🦉🐷🐝🦖🐳🦜🐢'];
const PACES = { calme: 'Calme', normal: 'Normal', rapide: 'Rapide' };
const GAMES = {
  chaine: { icon: '☎️', name: 'Téléphone dessiné', min: 3, color: '#f2b632', text: 'Écris, dessine, devine… et découvrez le désastre.' },
  bombe: { icon: '💣', name: 'La bombe', min: 2, color: '#ff8f6b', text: 'Réponds vite et refile-la. Elle va exploser !' },
  panique: { icon: '⚡', name: 'Panique !', min: 1, color: '#a9c7f5', text: 'Dix mini-défis de quelques secondes.' },
  loup: { icon: '🐺', name: 'Loup-garou', min: 5, color: '#b9b2e8', text: 'La nuit, les loups dévorent. Le jour, le village accuse.' },
  imposteur: { icon: '🕵️', name: "L'imposteur", min: 3, color: '#f39b86', text: 'Un traître ne connaît pas le mot secret. Démasquez-le.', rule: 'Chacun dit à voix haute un indice sur le mot secret. Trop précis, tu aides l’imposteur. Trop vague, on te soupçonne.' },
  dessin: { icon: '✏️', name: 'Dessine !', min: 2, color: '#8fd0b5', text: "L'un dessine sur son téléphone, les autres devinent." },
  blind: { icon: '🎵', name: 'Blind test', min: 1, color: '#d9b3ec', text: 'Reconnais l’air, version vieille console.' },
  quiz: { icon: '🧠', name: 'Quiz des familles', min: 1, color: '#f6d9a0', text: 'Plus tu réponds vite, plus les points explosent.' },
};
const COLORS = ['#22201c', '#c93c26', '#f28c28', '#f2d032', '#2b9a4b', '#2f6fdb', '#8a5a34', '#ffffff'];

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const token = () => { let t = store.get('jf-token'); if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); store.set('jf-token', t); } return t; };
const me = store.get('jf-me') ?? { name: '', family: '', avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)] };
let urlCode = (new URLSearchParams(location.search).get('code') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

const urlKey = new URLSearchParams(location.search).get('ctl') ?? '';
let screen = !!store.get('jf-screen'); // cet appareil est-il un écran de contrôle ?
const setScreen = (v) => { screen = v; store.set('jf-screen', v); };

let page = 'home', S = null, link = null, session = null, online = false, joining = false;
let deadline = 0, strokes = [], color = COLORS[0], width = 10, panel = false, tunePlayed = null, code = urlCode;

/* ---------- Connexion ---------- */
const BASE = location.origin + location.pathname;
function connect(target, resume, key) {
  link?.close();
  session = target; joining = true; draw();
  const mine = (fn) => (...args) => { if (link === null || link === self) fn(...args); };
  const options = {
    code: target, resume, screen, identity: { token: token(), ...(screen ? { name: 'Tablette', avatar: '📺', family: '' } : me), ...(key && { key }) }, onMessage: mine(receive),
    onStatus: mine((ok) => { online = ok; if (S) draw(); }),
    onFail: mine((text) => { toast(text); leave(true); }),
  };
  link = null;
  const self = target === null || resume ? hostRoom(options) : joinRoom(options);
  link = self;
}
function receive(m) {
  if (m.t === 'state') {
    if (S?.game && !m.game || S?.seq !== m.seq) stopTune();
    if (!S) { session = m.code; store.set('jf-session', m.code); history.replaceState(null, '', `?code=${m.code}`); }
    S = m; page = 'room'; joining = false;
    if (!m.admin) panel = false;
    deadline = Date.now() + (m.game?.left ?? 0);
    draw(); autoTune(); sounds(); narrate();
  } else if (m.t === 'strokes') { strokes = m.list; repaint(); }
  else if (m.t === 'seg') { strokes.push(m.s); segment(m.s); }
  else if (m.t === 'toast') toast(m.text);
  else if (m.t === 'error') { toast(m.text); leave(); }
  else if (m.t === 'bye') { toast({ 4001: 'Partie ouverte dans un autre onglet.', 4002: "L'admin t'a retiré de la partie.", 4003: "L'admin a fermé la partie." }[m.code] ?? 'Partie terminée.'); leave(m.code !== 4002); }
}
const send = (m) => { if (link?.send(m) === false) toast('Reconnexion en cours…'); };
const act = (a, more) => send({ t: 'act', seq: S.seq, a, ...more });
function leave(keep) {
  const old = link; link = null; session = null; S = null; joining = false; panel = false; page = 'home'; stopTune();
  if (!keep) store.set('jf-session', null);
  old?.close(!keep); history.replaceState(null, '', location.pathname); urlCode = keep ? urlCode : ''; draw();
}
let lock;
async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch {} }
window.addEventListener('beforeunload', (e) => { if (link?.host && S?.players.length > 1) e.preventDefault(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !session) return;
  awake();
  link?.wake();
});

/* ---------- Écrans ---------- */
const isHost = () => S.admin;
const onScreen = () => !!P(S.me)?.screen;
const P = (id) => S.players.find((p) => p.id === id);
const tag = (id) => { const p = P(id); return p ? `${esc(p.avatar)} ${esc(p.name)}` : 'Quelqu’un'; };
const tags = (ids) => ids.map(tag).join(', ');
const nb = (n) => n.toLocaleString('fr-FR');

function home() {
  if (urlKey && urlCode) return `<div class="stack"><h1>Écran de contrôle</h1><p>Cet appareil va piloter et afficher la partie ${esc(urlCode)}. Il ne joue pas.</p><button class="btn" data-act="pair">Relier cet écran</button></div>`;
  const last = store.get('jf-session');
  return `<div class="stack"><h1>Jeu de familles</h1><p>Des jeux de soirée qui font rire et crier. Chacun sur son téléphone, sans rien installer.</p>
  <div class="card stack"><label>Ton prénom <span class="muted">(ou celui de votre duo, si vous partagez un téléphone)</span><input id="name" maxlength="14" autocomplete="off" data-key="name" value="${esc(me.name)}"></label>
    <div class="avatars" role="group" aria-label="Avatar">${AVATARS.map((a) => `<button data-act="avatar" data-v="${a}" aria-label="Avatar ${a}" aria-pressed="${a === me.avatar}">${a}</button>`).join('')}</div>
    <label>Ta famille <span class="muted">(facultatif, pour le classement par familles)</span><input id="family" maxlength="18" autocomplete="off" data-key="family" value="${esc(me.family)}"></label>
    ${urlCode ? `<button class="btn" data-act="join">Rejoindre la partie ${esc(urlCode)}</button>` : `
    <button class="btn" data-act="create">Créer une partie</button>
    <div class="row"><input id="code" class="codein grow" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Code de la partie" placeholder="CODE" data-key="code" value="${esc(code)}"><button class="btn alt sm" style="min-height:58px" data-act="join">Rejoindre</button></div>`}
    ${last && last !== urlCode ? `<button class="btn alt" data-act="resume">Reprendre la partie ${esc(last)}</button>` : ''}</div>
  <button class="btn alt" data-act="local">Jouer avec un seul téléphone</button>
  ${urlCode ? '' : '<button class="btn alt" data-act="tablet">Utiliser cette tablette comme écran de contrôle</button>'}</div>`;
}

function ranking(key) {
  const list = S.players.filter((p) => p.plays).sort((a, b) => b[key] - a[key]);
  const fams = {};
  for (const p of list) if (p.family) (fams[p.family] ??= []).push(p[key]);
  const rows = Object.entries(fams).map(([n, l]) => [n, Math.round(l.reduce((a, b) => a + b, 0) / l.length)]).sort((a, b) => b[1] - a[1]);
  return `${rows.length > 1 ? `<h3>Familles <span class="muted">(moyenne par joueur)</span></h3><ol class="rank">${rows.map(([n, s]) => `<li>${esc(n)}<b>${nb(s)}</b></li>`).join('')}</ol><h3>Joueurs</h3>` : ''}
    <ol class="rank">${list.map((p) => `<li>${esc(p.avatar)} ${esc(p.name)}<b>${nb(p[key])}</b></li>`).join('')}</ol>`;
}

const qrCache = {};
const joinUrl = (code, key) => `${BASE}?code=${code}${key ? `&ctl=${key}` : ''}`;
function qr(code, key) {
  const url = joinUrl(code, key);
  if (!qrCache[url]) { const q = qrcode(0, 'M'); q.addData(url); q.make(); qrCache[url] = q.createDataURL(6, 12); }
  return qrCache[url];
}
function lobby() {
  const n = S.players.filter((p) => p.online && p.plays).length;
  const invite = `<img class="qr" src="${qr(S.code)}" alt="QR code pour rejoindre la partie ${S.code}"><button class="btn alt" data-act="share">Envoyer le lien</button>`;
  return `<div class="stack">${S.players.some((p) => p.score) ? `<details class="card center" data-key="inv"><summary>Inviter quelqu'un<br><span class="code">${S.code}</span></summary><div class="stack">${invite}</div></details>` : `<div class="card stack center"><p>Scanne le QR code, ou va sur <b>${esc(BASE.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</b> avec le code</p><p class="code">${S.code}</p>${invite}</div>`}
    <div class="people">${S.players.filter((p) => !p.screen).map((p) => `<span class="chip ${p.online ? '' : 'off'}">${esc(p.avatar)} ${esc(p.name)}${p.family ? ` · ${esc(p.family)}` : ''}${p.id === S.host ? ' 👑' : ''}</span>`).join('')}</div>
    ${isHost() ? `${onScreen() ? '' : `<div class="card stack tight"><h3>Pour qui ?</h3>${seg('level', LEVELS, S.level)}</div>`}${link?.host ? '<p class="muted">La partie tourne sur cet appareil : garde cette page ouverte et l’écran allumé.</p>' : ''}<h2>Choisis un jeu</h2>
    <div class="games">${Object.entries(GAMES).map(([k, g]) => `<button class="game" style="--c:${g.color}" data-act="start" data-v="${k}" ${n < g.min ? 'disabled' : ''}><span class="ico">${g.icon}</span><b>${g.name}</b><span>${n < g.min ? `À partir de ${g.min} joueurs` : g.text}</span></button>`).join('')}</div>`
    : `<p class="center">${tag(S.host)} choisit le prochain jeu…</p>`}
    ${S.players.some((p) => p.score) ? `<div class="card stack tight"><h2>Classement de la soirée</h2>${ranking('score')}</div>` : ''}
    <div class="row">${isHost() && !onScreen() ? '<button class="btn alt sm" data-act="panel">Réglages admin</button>' : ''}<button class="btn alt sm" data-act="leave">Quitter</button></div></div>`;
}

function results() {
  return `<div class="stack"><p class="big">🏆</p><h1 class="center">${GAMES[S.results.type].name}</h1><div class="card stack tight">${ranking('gameScore')}</div>
    ${isHost() ? '<button class="btn" data-act="lobby">Jeu suivant</button>' : `<p class="center">${tag(S.host)} va lancer la suite.</p>`}</div>`;
}

function admin() {
  return `<div class="stack"><div class="row between"><h2>${onScreen() ? 'Contrôle' : 'Réglages admin'}</h2>${onScreen() ? '' : '<button class="btn sm" data-act="panel">Fermer</button>'}</div>
    ${S.game ? `<div class="card stack tight"><h3>Partie en cours</h3><button class="btn" data-act="pause">${S.game.paused ? 'Reprendre' : 'Mettre en pause'}</button><button class="btn red" data-act="stop">Terminer ce jeu</button></div>` : ''}
    <div class="card stack tight"><h3>Pour qui ?</h3>${seg('level', LEVELS, S.level)}<h3>Rythme</h3>${seg('pace', PACES, S.pace)}
      ${onScreen() ? '' : `<h3>Mon rôle</h3>${S.game ? '<p class="muted">Modifiable entre deux jeux.</p>' : seg('plays', { true: 'Je joue', false: "J'anime seulement" }, String(P(S.me).plays))}`}</div>
    ${onScreen() ? (S.game ? `<div class="card stack tight"><h3>Classement de la soirée</h3>${ranking('score')}</div>` : '') : `<details class="card"><summary>Relier une tablette</summary><div class="stack"><p>Scanne ce code avec la tablette : elle affichera le jeu et pourra tout piloter. Ne le montre pas aux joueurs.</p><img class="qr" src="${qr(S.code, S.key)}" alt="QR code pour relier une tablette"><button class="btn alt" data-act="sharectl">Envoyer le lien</button></div></details>`}
    <div class="card stack"><h3>Vos blagues à vous</h3><p class="muted">Une idée par ligne. Elles passent en priorité.</p>
      <label>Thèmes pour La bombe<textarea id="c-bombe" data-key="cv" placeholder="une phrase que papi répète tout le temps">${esc(S.custom?.bombe.join('\n'))}</textarea></label>
      <label>Mots à dessiner<textarea id="c-dessin" data-key="cd" placeholder="la voiture de papi">${esc(S.custom?.dessin.join('\n'))}</textarea></label><button class="btn" data-act="custom">Enregistrer</button></div>
    <div class="card stack"><h3>Joueurs</h3>${S.players.filter((p) => !p.screen).map((p) => `<div class="stack tight pl" data-key="${p.id}"><div class="row between"><b>${esc(p.avatar)} ${esc(p.name)}${p.online ? '' : ' (déconnecté)'}</b><span>${nb(p.score)} pts</span></div>
      <input aria-label="Famille de ${esc(p.name)}" placeholder="Famille" maxlength="18" data-change="family" data-id="${p.id}" value="${esc(p.family)}">
      <div class="row"><button class="btn alt sm" data-act="pts" data-id="${p.id}" data-v="-100">−100</button><button class="btn alt sm" data-act="pts" data-id="${p.id}" data-v="100">+100</button>
      ${p.id !== S.me ? `${p.online ? `<button class="btn alt sm" data-act="give" data-id="${p.id}">Nommer admin</button>` : ''}${p.id === S.anchor ? '' : `<button class="btn alt sm" data-act="kick" data-id="${p.id}">Retirer</button>`}` : ''}</div></div>`).join('')}${S.players.filter((p) => p.screen && p.id !== S.me && p.id !== S.anchor).map((p) => `<div class="row between pl" data-key="${p.id}"><b>📺 ${esc(p.name)}${p.online ? '' : ' (déconnectée)'}</b><button class="btn alt sm" data-act="kick" data-id="${p.id}">Retirer</button></div>`).join('')}</div>
    <button class="btn alt" data-act="reset">Remettre les scores à zéro</button></div>`;
}

const waiting = (g) => `<div class="people">${S.players.filter((p) => p.online && p.plays && (!g.cast || g.cast.includes(p.id))).map((p) => `<span class="chip ${g.answered.includes(p.id) ? 'done' : ''}">${esc(p.avatar)} ${esc(p.name)}</span>`).join('')}</div>`;
const gain = (g) => (P(S.me).plays ? `<p class="gain">${g.gains[S.me] ? `+${nb(g.gains[S.me])} points` : 'Pas de point cette fois'}</p>` : '');
const voters = (g, v) => Object.keys(g.picks).filter((id) => g.picks[id] === v);

const tools = () => `<div class="pal">${COLORS.map((c) => `<button style="--k:${c}" data-act="color" data-v="${c}" aria-label="${c === '#ffffff' ? 'Gomme' : 'Couleur'}" aria-pressed="${c === color}">${c === '#ffffff' ? '🧽' : ''}</button>`).join('')}</div><div class="row"><button class="btn alt sm grow" data-act="width">Trait ${width > 10 ? 'épais' : 'fin'}</button><button class="btn alt sm grow" data-act="clear">Tout effacer</button></div>`;
const ROLES = {
  loup: { icon: '🐺', name: 'Loup-garou', text: 'Chaque nuit, dévore un villageois. Le jour, fais l’innocent.' },
  voyante: { icon: '🔮', name: 'Voyante', text: 'Chaque nuit, découvre la carte d’un joueur.' },
  sorciere: { icon: '🧪', name: 'Sorcière', text: 'Tu as une potion pour sauver et une pour tuer, à usage unique.' },
  chasseur: { icon: '🏹', name: 'Chasseur', text: 'Si tu es éliminé, tu emportes quelqu’un avec toi.' },
  villageois: { icon: '🧑‍🌾', name: 'Villageois', text: 'Observe, débats et trouve les loups.' },
};
const INK = ['#d2281e', '#2f6fdb', '#2b9a4b', '#f2d032'];
let micro = {};

const VIEWS = {
  quiz(g) {
    const done = g.phase === 'reveal', can = !done && g.mine === null && P(S.me).plays;
    return `<div class="card stack"><h2>${esc(g.q)}</h2>${g.tune ? (done ? '' : `<p class="muted">${S.sound === S.me ? 'Le son sort de cet appareil. Monte le volume !' : P(S.sound)?.screen ? 'Le son sort de la tablette.' : `Le son sort du téléphone de ${tag(S.sound)}.`}</p><button class="btn alt" data-act="tune">${S.sound === S.me ? 'Rejouer l’air' : 'Écouter aussi ici'}</button>`) : ''}
      <div class="opts">${g.options.map((o, i) => `<button class="opt ${g.mine === i ? 'mine' : ''} ${done ? (i === g.good ? 'good' : 'bad') : ''}" data-act="answer" data-i="${i}" ${can ? '' : 'disabled'}>${esc(o)}${done && voters(g, i).length ? `<small>${tags(voters(g, i))}</small>` : ''}</button>`).join('')}</div></div>${done ? gain(g) : waiting(g)}`;
  },
  blind(g) { return VIEWS.quiz(g); },
  chaine(g) {
    if (g.phase === 'album') {
      const canLike = !g.liked && g.by !== S.me;
      return `<div class="card stack center"><p class="muted">Le carnet de ${tag(g.owner)}, page ${g.page + 1}/${g.pages}</p>
        ${g.text === null ? `<p>${tag(g.by)} a dessiné <b>« ${esc(g.before)} »</b></p><canvas id="cv" width="800" height="800" data-key="al${g.round}-${g.page}"></canvas>`
        : `<p>${g.page ? `${tag(g.by)} y a vu` : `Au départ, ${tag(g.by)} voulait`}</p><p class="word">${esc(g.text)}</p>`}
        ${g.last && g.page ? (g.kept ? '<p><b>La phrase a survécu ! +300 pour tout le carnet</b></p>' : `<p>Au départ, c'était <b>« ${esc(g.first)} »</b></p>`) : ''}</div>
        <button class="btn alt" style="font-size:22px" data-act="like" ${canLike ? '' : 'disabled'}>😂 ${g.likes || ''}</button>`;
    }
    if (!g.playing) return `<div class="card stack center"><p class="big">☎️</p><h2>${{ write: 'Chacun écrit une phrase absurde', draw: 'Tout le monde dessine', guess: 'Tout le monde devine' }[g.phase]}</h2></div>${waiting(g)}`;
    if (g.done) return `<div class="card stack center"><p class="big">👌</p><h2>C'est envoyé !</h2><p>On attend les autres. Pas de spoiler.</p></div>${waiting(g)}`;
    if (g.phase === 'write') return `<div class="card stack"><h2>Écris une phrase absurde à dessiner</h2><textarea id="line" maxlength="80" data-key="w" aria-label="Ta phrase" placeholder="${esc(g.idea)}"></textarea><p class="muted">Pas d'idée ? Valide sans rien écrire, on prendra celle affichée en gris.</p><button class="btn" data-act="line">Valider</button></div>${waiting(g)}`;
    if (g.phase === 'draw') return `<div class="stack tight"><p class="center">Dessine</p><h2 class="center">${esc(g.prompt)}</h2><canvas id="cv" width="800" height="800" data-key="ch${g.round}"></canvas>${tools()}<button class="btn" data-act="drawn">J'ai fini</button></div>`;
    return `<div class="stack tight"><canvas id="cv" width="800" height="800" data-key="cg${g.round}"></canvas><label>Qu'est-ce que c'est ?<input id="line" maxlength="80" autocomplete="off" data-key="g${g.round}" placeholder="Décris la scène"></label><button class="btn" data-act="line">Valider</button></div>${waiting(g)}`;
  },
  bombe(g) {
    if (g.phase === 'ready') return `<div class="card stack center"><p class="muted">Cite à voix haute</p><p class="word">${esc(g.theme)}</p><p>Bombe sur ton écran ? Réponds, puis touche-la pour l’envoyer. Pas deux fois la même réponse !</p></div>`;
    const mine = g.holder === S.me;
    if (g.phase === 'reveal') return `<div class="card stack center"><p class="big">💥</p><p class="word">${mine ? 'BOUM ! C’est pour toi' : `BOUM ! ${tag(g.holder)}`}</p><p>La bombe a changé de main ${g.passes} fois.</p></div>${gain(g)}`;
    return mine ? `<button class="bomb" data-act="pass"><span>💣</span><b>${esc(g.theme)}</b>Réponds, puis touche !</button>`
      : `<div class="card stack center"><p class="muted">${esc(g.theme)}</p><p class="big">😰</p><h2>La bombe est chez ${tag(g.holder)}</h2></div>`;
  },
  panique(g) {
    const plays = P(S.me).plays, title = `<h2 class="center">${esc(g.title)}</h2>`;
    if (g.phase === 'ready') return `<div class="card stack center"><p class="muted">Prêt ?</p><p class="word">${esc(g.title)}</p></div>`;
    if (g.phase === 'reveal') return `<div class="card stack"><h2 class="center">${esc(g.title)}</h2>${g.top.length ? `<ol class="rank">${g.top.slice(0, 5).map((id) => `<li>${tag(id)}<b>${g.times ? `${(g.times[id] / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s` : `+${g.gains[id]}`}</b></li>`).join('')}</ol>` : '<p class="center">Personne ! La honte collective.</p>'}</div>${gain(g)}`;
    if (!plays) return `<div class="card stack center"><p class="word">${esc(g.title)}</p></div>${waiting(g)}`;
    if (g.mine) return `<div class="card stack center"><p class="big">${g.mine.ok ? '👌' : '💀'}</p><h2>${g.kind === 'stop' ? 'Réponse dans un instant…' : g.mine.ok ? 'Réussi !' : 'Raté !'}</h2></div>${waiting(g)}`;
    if (micro.seq !== S.seq) micro = { seq: S.seq, n: 0, at: performance.now() };
    const d = g.data, pick = (o, i, style = '') => `<button class="opt center" style="min-height:76px;font-size:22px;${style}" data-act="mpick" data-i="${i}">${esc(o)}</button>`;
    const body = {
      tap: () => `<button class="bomb calm" data-act="mtap"><span>👆</span><b>${d.n - micro.n}</b></button>`,
      freeze: () => '<p class="big">🧊</p><p class="center">Pas un doigt sur l’écran…</p>',
      stop: () => '<button class="bomb calm" data-act="mstop"><span>⏱️</span><b>STOP</b>Le chrono tourne déjà. Compte dans ta tête !</button>',
      ink: () => `<p class="word" style="font-size:52px;color:${INK[d.ink]};-webkit-text-stroke:1px #22201c">${d.word}</p><div class="opts two">${d.options.map((o, i) => pick(o, i)).join('')}</div>`,
      odd: () => `<div class="emo">${d.grid.map((e, i) => `<button data-act="mpick" data-i="${i}" aria-label="Case ${i + 1}">${e}</button>`).join('')}</div>`,
      order: () => `<div class="opts" style="grid-template-columns:repeat(3,1fr)">${d.numbers.map((n) => `<button class="opt center" style="min-height:84px;font-size:32px" data-act="morder" data-i="${n}" ${n <= micro.n ? 'disabled' : ''}>${n <= micro.n ? '✓' : n}</button>`).join('')}</div>`,
    }[g.kind] ?? (() => `<div class="opts two">${d.options.map((o, i) => pick(o, i, g.kind === 'contrary' ? 'min-height:150px' : '')).join('')}</div>`);
    return `<div class="card stack">${title}${body()}</div>`;
  },
  loup(g) {
    const R = (r) => `${ROLES[r].icon} ${ROLES[r].name}`, left = g.alive.length;
    const targets = (list, label = '') => `<div class="opts two">${list.map((id) => `<button class="opt ${g.mine === id ? 'mine' : ''}" data-act="lg" data-a="pick" data-id="${id}" ${g.phase !== 'hunter' && g.mine !== null && !(g.role === 'loup' && g.phase === 'night') ? 'disabled' : ''}>${tag(id)}${label}${Object.entries(g.pack ?? {}).filter(([, t]) => t === id).map(([w]) => `<small>${tag(w)}</small>`).join('')}</button>`).join('')}</div>`;
    const others = g.alive.filter((id) => id !== S.me);
    const card = g.role && g.living ? `<details class="card"><summary>Revoir ma carte (en cachette)</summary><p>Tu es <b>${R(g.role)}</b>.${g.mates?.length ? ` Avec toi : ${tags(g.mates)}.` : ''}${Object.entries(g.seen ?? {}).map(([id, r]) => `<br>${tag(id)} est ${R(r)}.`).join('')}</p></details>` : '';
    const ghost = g.roles && g.phase !== 'reveal' ? `<div class="card stack tight"><h3>👻 Tu es un fantôme : tu sais tout, mais chut !</h3><p>${g.cast.map((id) => `${tag(id)} : ${R(g.roles[id])}`).join('<br>')}</p></div>` : '';
    const village = `<div class="people">${g.alive.map((id) => `<span class="chip">${tag(id)}</span>`).join('')}${g.dead.map((d) => `<span class="chip off">${tag(d.id)} ${ROLES[d.role].icon}</span>`).join('')}</div>`;
    const chips = waiting({ ...g, cast: g.alive });
    if (g.phase === 'role') return !g.role ? `<div class="card stack center"><p class="big">🐺</p><h2>Chacun découvre sa carte</h2><p>${Object.entries(g.deck).map(([r, n]) => `${n} × ${R(r)}`).join('<br>')}</p></div>${chips}`
      : `<div class="card stack center"><p class="muted">Cache ton écran ! Tu es</p><p class="big">${ROLES[g.role].icon}</p><p class="word">${ROLES[g.role].name}</p><p>${ROLES[g.role].text}</p>${g.mates?.length ? `<p>Avec toi : <b>${tags(g.mates)}</b></p>` : ''}<button class="btn" data-act="lg" data-a="ready" ${g.mine ? 'disabled' : ''}>${g.mine ? 'On attend les autres…' : "J'ai vu ma carte"}</button></div><p class="muted">Dans ce village : ${Object.entries(g.deck).map(([r, n]) => `${n} × ${ROLES[r].name}`).join(', ')}.</p>`;
    if (g.phase === 'night') {
      if (!g.living) return `<div class="card stack center"><p class="big">🌙</p><h2>Nuit ${g.round}. Le village dort…</h2></div>${ghost}${chips}`;
      const q = { loup: 'Qui voulez-vous dévorer ?', voyante: 'De qui veux-tu voir la carte ?' }[g.role] ?? 'À ton avis, qui est un loup ?';
      return `<p class="muted center">🌙 Nuit ${g.round}. Silence, et cache ton écran.</p><div class="card stack"><h2>${q}</h2>${targets(others.filter((id) => !g.mates?.includes(id)))}<p class="muted">${g.role === 'loup' ? (g.mates.some((id) => g.alive.includes(id)) ? 'Mettez-vous d’accord : tu peux changer d’avis.' : 'Ton choix est définitif quand tous ont joué.') : g.role === 'voyante' ? (g.mine ? `<b>${tag(g.mine)} est ${R(g.seen[g.mine])}</b>` : 'Tu verras sa carte aussitôt.') : 'Ce choix ne compte pas : il sert à couvrir le bruit des loups.'}</p></div>${chips}`;
    }
    if (g.phase === 'witch') return 'heal' in g ? `<div class="card stack"><h2>🧪 Sorcière, à toi</h2>${g.mine ? '<p>C’est fait.</p>' : `<p>${g.victim ? `Les loups ont attaqué <b>${tag(g.victim)}</b>.` : 'Personne n’a été attaqué.'}</p>${g.victim && g.heal ? `<button class="btn" data-act="lg" data-a="heal">Sauver ${tag(g.victim)}</button>` : ''}<button class="btn alt" data-act="lg" data-a="pass">Ne rien faire</button>${g.poison ? `<h3>Ou empoisonner quelqu'un</h3>${targets(others.filter((id) => id !== g.victim))}` : '<p class="muted">Tu n’as plus de poison.</p>'}`}</div>`
      : `<div class="card stack center"><p class="big">🧪</p><h2>La sorcière réfléchit…</h2></div>${ghost}`;
    if (g.out) return `<div class="card stack center"><p class="big">${{ dawn: '🌅', verdict: '⚖️', shot: '🏹' }[g.phase]}</p>${g.out.length ? g.out.map((o) => `<h2>${tag(o.id)} ${g.phase === 'dawn' ? 'n’a pas survécu à la nuit' : g.phase === 'shot' ? 'est abattu par le chasseur' : 'est éliminé par le village'}</h2><p>Sa carte : <b>${R(o.role)}</b></p>`).join('') : `<h2>${g.phase === 'dawn' ? 'Personne n’est mort cette nuit !' : 'Égalité : personne n’est éliminé'}</h2>`}
      ${g.ballot ? `<div class="stack tight">${g.cast.filter((id) => Object.values(g.ballot).includes(id)).map((id) => `<p><b>${tag(id)}</b> : ${tags(Object.keys(g.ballot).filter((v) => g.ballot[v] === id))}</p>`).join('')}</div>` : ''}</div>${village}`;
    if (g.phase === 'hunter') return g.hunter === S.me ? `<div class="card stack"><h2>🏹 Chasseur, ta dernière flèche</h2><p>Qui emportes-tu avec toi ?</p>${targets(g.alive)}</div>` : `<div class="card stack center"><p class="big">🏹</p><h2>${tag(g.hunter)} était le chasseur, et va tirer…</h2></div>`;
    if (g.phase === 'day') return `<div class="card stack center"><p class="big">☀️</p><h2>Débattez : qui est un loup ?</h2><p>${left} survivants. Accusez, défendez-vous, mentez.</p></div>${village}${card}${ghost}`;
    if (g.phase === 'vote') return `<div class="card stack"><h2>Qui éliminer ?</h2>${g.living ? targets(others) : `<p>${g.role ? 'Les fantômes ne votent pas.' : 'Le village vote.'}</p>`}</div>${chips}${card}${ghost}`;
    return `<div class="card stack center"><p class="big">${g.win === 'loups' ? '🐺' : '🎉'}</p><h2>${g.win === 'loups' ? 'Les loups ont gagné !' : 'Le village a gagné !'}</h2><p>${g.cast.map((id) => `${tag(id)} : <b>${R(g.roles[id])}</b>`).join('<br>')}</p></div>${gain(g)}`;
  },
  imposteur(g) {
    const role = g.role === 'imposteur' ? `<p class="word">Tu es l'imposteur</p><p class="center">Tu ne connais pas le mot. Écoute, improvise, fais semblant.</p>` : g.role === 'innocent' ? `<p class="muted center">Le mot secret est</p><p class="word">${esc(g.word)}</p>` : '<p class="center">Tu regardes cette manche.</p>';
    if (g.phase === 'talk') return `<div class="card stack">${role}<p class="muted center">Cache ton écran !</p></div><p>${GAMES.imposteur.rule}</p><div class="card stack tight"><h3>Ordre de parole <span class="muted">(deux tours)</span></h3><p>${g.cast.map(tag).join(' → ')}</p>${g.nbBad > 1 ? '<p><b>Attention, il y a deux imposteurs.</b></p>' : ''}</div>`;
    if (g.phase === 'vote') return `<div class="card stack"><h2>Qui est l'imposteur ?</h2><div class="opts two">${g.cast.filter((id) => id !== S.me).map((id) => `<button class="opt ${g.mine === id ? 'mine' : ''}" data-act="pvote" data-id="${id}" ${g.mine === null && g.role !== 'spectateur' ? '' : 'disabled'}>${tag(id)}</button>`).join('')}</div></div>${waiting(g)}`;
    if (g.phase === 'guess') return `<div class="card stack"><h2>${tags(g.caught)} : démasqué !</h2>${g.options ? `<p>Dernière chance : quel était le mot ?</p><div class="opts two">${g.options.map((o, i) => `<button class="opt ${g.myGuess === i ? 'mine' : ''}" data-act="iguess" data-i="${i}" ${g.myGuess === null ? '' : 'disabled'}>${esc(o)}</button>`).join('')}</div>` : '<p>L’imposteur tente de deviner le mot secret…</p>'}</div>`;
    return `<div class="card stack center"><p class="big">${g.caught.length ? '🎯' : '😈'}</p><h2>${g.bad.length > 1 ? 'Les imposteurs étaient' : "L'imposteur était"} ${tags(g.bad)}</h2><p>Le mot était <b>${esc(g.word)}</b>.</p>
      ${Object.entries(g.guessed).map(([id, w]) => `<p>${tag(id)} a répondu « ${esc(w)} »${w === g.word ? ' et sauve 500 points !' : '.'}</p>`).join('')}
      <div class="stack tight">${g.cast.filter((id) => voters(g, id).length).map((id) => `<p><b>${tag(id)}</b> accusé par ${tags(voters(g, id))}</p>`).join('')}</div></div>${gain(g)}`;
  },
  dessin(g) {
    const mine = g.drawer === S.me;
    if (g.phase === 'choose') return `<div class="card stack center">${mine ? `<h2>Que vas-tu dessiner ?</h2><div class="opts">${g.choices.map((c, i) => `<button class="opt" data-act="choose" data-i="${i}">${esc(c)}</button>`).join('')}</div>` : `<p class="big">✏️</p><h2>${tag(g.drawer)} choisit un mot…</h2>`}</div>`;
    const done = g.phase === 'reveal', drawing = mine && !done, can = !mine && !done && !g.found.includes(S.me) && P(S.me).plays;
    return `<div class="stack tight" data-key="d${g.round}${drawing}"><p class="${g.word ? 'word' : 'blank'}" ${g.word ? '' : 'style="font-size:22px"'}>${esc(g.word ?? g.hint)}</p><canvas id="cv" width="800" height="800" data-key="cv${g.round}${drawing}"></canvas>
      ${drawing ? `${tools()}` : ''}
      ${can ? '<form class="row" data-submit="guess"><input id="guess" class="grow" maxlength="40" autocomplete="off" enterkeyhint="send" aria-label="Ta réponse" placeholder="Ta réponse"><button class="btn sm" style="min-height:50px">OK</button></form>' : ''}
      ${done ? gain(g) : `<div class="stack tight" aria-live="polite">${[...g.feed].reverse().map((f) => `<p>${tag(f.id)} ${f.ok ? '<b>a trouvé !</b>' : `: ${esc(f.text)}`}</p>`).join('') || `<p class="muted">${mine ? 'Ni lettres, ni chiffres !' : `${tag(g.drawer)} dessine.`}</p>`}</div>`}</div>`;
  },
};

function gameView() {
  const g = S.game, info = GAMES[g.type];
  return `<div class="stack"><div class="stack tight"><div class="row between"><h3>${info.icon} ${info.name} <span class="muted">${g.total ? `${g.round}/${g.total}` : `Nuit ${g.round}`}</span></h3><span class="secs" id="secs"></span></div><div class="bar" id="bar"><i data-live="1"></i></div></div>
    ${g.paused ? `<div class="card stack center"><p class="big">⏸️</p><h2>Pause</h2>${isHost() ? '<button class="btn" data-act="pause">Reprendre</button>' : ''}</div>` : VIEWS[g.type](g)}
    ${isHost() ? `<div class="row admin"><button class="btn sm grow" data-act="skip" ${g.paused ? 'disabled' : ''}>${g.phase === 'reveal' ? 'Suite' : g.phase === 'talk' || g.phase === 'day' ? 'Passer au vote' : 'Passer'}</button>${onScreen() ? '' : '<button class="btn alt sm" data-act="panel">Admin</button>'}</div>` : ''}</div>`;
}

function draw() {
  const had = $('#cv');
  let html;
  if (joining && page === 'home') html = '<div class="stack center"><p class="big">🃏</p><h2>Connexion à la partie…</h2><button class="btn alt" data-act="cancel">Annuler</button></div>';
  else if (page === 'home') html = home();
  else if (page === 'local') html = viewLocal();
  else html = `${online ? '' : `<p class="off-bar">${link?.host ? 'Réseau coupé : reconnexion…' : 'Reconnexion…'}</p>`}${panel ? admin() : S.game ? gameView() : S.results ? results() : lobby()}`;
  const view = page === 'room' ? `${panel}${S.game?.type}${S.game?.round}${S.game?.phase}${S.game?.page ?? ''}${!!S.results}` : page + joining;
  const wide = page === 'room' && onScreen();
  document.body.classList.toggle('wide', wide);
  // Une clé par écran : on repart d'une page neuve quand l'écran change.
  // Sur la tablette, le panneau de contrôle reste en place à côté du jeu.
  const body = `<div data-key="${esc(view)}">${html}</div>`;
  paint($('#app'), wide ? `<div class="ctl" data-key="ctl"><main>${body}</main><aside>${admin()}</aside></div>` : body);
  if (view !== draw.last) { draw.last = view; if (!$('#cv') && !wide) scrollTo(0, 0); }
  if ($('#cv') && $('#cv') !== had) { pen(); repaint(); }
  clock();
}
function clock() {
  const s = $('#secs');
  if (!s || !S?.game) return;
  if (S.game.duration === undefined) { s.textContent = '?'; $('#bar i').style.width = '100%'; $('#bar').classList.add('low'); return; }
  const left = S.game.paused ? S.game.left : Math.max(0, deadline - Date.now());
  s.textContent = Math.ceil(left / 1000);
  $('#bar').classList.toggle('low', left < 6000);
  $('#bar i').style.width = `${100 * left / S.game.duration}%`;
}
setInterval(clock, 200);
function autoTune() {
  const g = S.game;
  if (g?.type === 'blind' && g.phase === 'question' && !g.paused && S.sound === S.me && tunePlayed !== S.seq) { tunePlayed = S.seq; playTune(g.tune); }
}

// Voix du meneur de jeu, sur l'appareil principal seulement. Elle ne dit que ce qui est public.
let told = '';
function narrate() {
  const g = S.game, at = g?.type === 'loup' ? `${S.seq}` : '';
  if (at === told) return;
  told = at;
  if (!at || g.paused || S.sound !== S.me) return;
  const names = (g.out ?? []).map((o) => `${P(o.id)?.name ?? ''}, ${ROLES[o.role].name}`).join(', et ');
  say({ role: 'Découvrez votre carte en secret.', night: 'La nuit tombe. Tout le monde regarde son écran, en silence.', witch: 'La sorcière se réveille.',
    dawn: names ? `Le jour se lève. Cette nuit, le village a perdu ${names}.` : 'Le jour se lève. Personne n’est mort cette nuit !',
    day: 'Débattez. Qui est un loup garou ?', vote: 'Il est temps de voter.', verdict: names ? `Le village a éliminé ${names}.` : 'Égalité. Personne n’est éliminé.',
    hunter: 'Le chasseur tire sa dernière flèche.', shot: `Le chasseur emporte ${names}.`, reveal: g.win === 'loups' ? 'Les loups ont gagné !' : 'Le village a gagné !' }[g.phase]);
}

// Bruitages de la bombe : tic-tac sur l'appareil principal, alerte chez celui qui la reçoit, explosion partout.
let bombAt = '';
function sounds() {
  const g = S.game, now = g?.type === 'bombe' ? `${g.round}${g.phase}${g.holder}` : '';
  if (now === bombAt) return;
  bombAt = now;
  if (!now || g.paused) return;
  if (g.phase === 'reveal') { boom(); navigator.vibrate?.(g.holder === S.me ? [500, 80, 500] : 150); }
  else if (g.holder === S.me) { blip(880); navigator.vibrate?.(120); }
}
setInterval(() => { const g = S?.game; if (g?.type === 'bombe' && g.phase === 'bomb' && !g.paused && S.sound === S.me) blip(1400, 0.03); }, 500);

/* ---------- Dessin ---------- */
function segment({ c, w, p }) {
  const x = $('#cv')?.getContext('2d');
  if (!x) return;
  Object.assign(x, { strokeStyle: c, fillStyle: c, lineWidth: w, lineCap: 'round', lineJoin: 'round' });
  x.beginPath(); x.moveTo(p[0], p[1]);
  if (p.length < 4) { x.arc(p[0], p[1], w / 2, 0, 7); return x.fill(); }
  for (let i = 2; i + 1 < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
  x.stroke();
}
function repaint() { const c = $('#cv'); if (!c) return; c.getContext('2d').clearRect(0, 0, 800, 800); strokes.forEach(segment); }
function pen() {
  const c = $('#cv');
  if (S.game?.phase !== 'draw' || !(S.game.drawer === S.me || S.game.playing)) return;
  let buf = null, last = null, sent = 0;
  const at = (e) => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 800 / r.width), Math.round((e.clientY - r.top) * 800 / r.height)]; };
  const flush = () => { if (!buf || buf.length < 2) return; const s = { c: color, w: color === '#ffffff' ? 40 : width, p: buf }; strokes.push(s); act('draw', { s }); buf = [...last]; sent = Date.now(); };
  c.onpointerdown = (e) => { if (last) return; c.setPointerCapture(e.pointerId); last = at(e); buf = [...last]; segment({ c: color, w: color === '#ffffff' ? 40 : width, p: buf }); flush(); };
  c.onpointermove = (e) => {
    if (!last) return;
    const n = at(e);
    segment({ c: color, w: color === '#ffffff' ? 40 : width, p: [...last, ...n] });
    buf.push(...n); last = n;
    if (Date.now() - sent > 50 || buf.length > 300) flush();
  };
  c.onpointerup = c.onpointercancel = () => { if (!last) return; if (buf.length > 2) flush(); buf = last = null; };
}

/* ---------- Actions ---------- */
function identity() {
  me.name = $('#name').value.trim(); me.family = $('#family').value.trim();
  store.set('jf-me', me);
  if (!me.name) { toast('Il manque ton prénom.'); $('#name').focus(); return false; }
  unlockAudio(); awake();
  return true;
}
const lines = (id) => $(id).value.split('\n').map((x) => x.trim()).filter(Boolean);
async function shareLink(url, text) {
  try { if (navigator.share) await navigator.share({ title: 'Jeu de familles', text, url }); else { await navigator.clipboard.writeText(url); toast('Lien copié.'); } }
  catch (e) { if (e.name !== 'AbortError') toast(url); }
}
const ACTIONS = {
  avatar(d) { me.avatar = d.v; store.set('jf-me', me); draw(); },
  create() { if (identity()) { setScreen(false); connect(null); } },
  tablet() { unlockAudio(); awake(); setScreen(true); connect(null); },
  pair() { unlockAudio(); awake(); setScreen(true); connect(urlCode, false, urlKey); },
  join() {
    if (!identity()) return;
    const c = (urlCode || $('#code').value).trim().toUpperCase();
    if (c.length !== 4) return toast('Le code fait 4 lettres.');
    if (c !== store.get('jf-session')) setScreen(false);
    connect(c, ownsRoom(c));
  },
  resume() { const c = store.get('jf-session'); if (screen || identity()) { unlockAudio(); awake(); connect(c, ownsRoom(c)); } },
  local() { page = 'local'; openLocal(draw, () => { page = 'home'; draw(); }); },
  leave() { if (confirm(link?.host ? 'Fermer la partie pour tout le monde ?' : 'Quitter la partie ? Tes points seront perdus.')) { if (!link?.host) send({ t: 'leave' }); leave(); } },
  cancel() { leave(true); },
  share() { return shareLink(joinUrl(S.code), `Rejoins la partie ${S.code}`); },
  sharectl() { return shareLink(joinUrl(S.code, S.key), 'Écran de contrôle'); },
  start(d) { unlockAudio(); send({ t: 'start', game: d.v }); },
  skip() { send({ t: 'skip', seq: S.seq }); },
  stop() { if (confirm('Terminer ce jeu maintenant ?')) { panel = false; send({ t: 'stop' }); } },
  pause() { panel = false; send({ t: 'pause' }); },
  lobby() { send({ t: 'lobby' }); },
  panel() { panel = !panel; draw(); },
  level(d) { send({ t: 'settings', level: d.v }); },
  pace(d) { send({ t: 'settings', pace: d.v }); },
  plays(d) { send({ t: 'settings', plays: d.v === 'true' }); },
  custom() { send({ t: 'settings', custom: { bombe: lines('#c-bombe'), dessin: lines('#c-dessin') } }); toast('Enregistré.'); },
  pts(d) { send({ t: 'player', id: d.id, add: Number(d.v) }); },
  give(d) { if (confirm(`Nommer ${P(d.id).name} admin à ta place ?`)) send({ t: 'player', id: d.id, admin: true }); },
  kick(d) { if (confirm(`Retirer ${P(d.id).name} de la partie ?`)) send({ t: 'kick', id: d.id }); },
  reset() { if (confirm('Remettre tous les scores à zéro ?')) send({ t: 'reset' }); },
  tune() { playTune(S.game.tune); },
  answer(d) { act('answer', { i: Number(d.i) }); },
  lg(d) { act(d.a, d.id ? { id: d.id } : {}); },
  line() { act('done', { text: $('#line').value }); },
  drawn() { act('done'); },
  like() { act('like'); },
  pass() { act('pass'); },
  mpick(d) { act('micro', { v: Number(d.i) }); },
  mtap() { if (++micro.n === S.game.data.n) act('micro', { v: true }); draw(); },
  mstop() { act('micro', { v: performance.now() - micro.at }); },
  morder(d) {
    if (Number(d.i) !== micro.n + 1) return act('micro', { v: false });
    if (++micro.n === 6) act('micro', { v: true });
    draw();
  },
  pvote(d) { act('vote', { id: d.id }); },
  iguess(d) { act('guess', { i: Number(d.i) }); },
  choose(d) { act('choose', { i: Number(d.i) }); },
  color(d) { color = d.v; draw(); },
  width() { width = width > 10 ? 10 : 26; draw(); },
  clear() { act('clear'); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act.startsWith('l-')) actLocal(b.dataset.act, b.dataset);
  else ACTIONS[b.dataset.act]?.(b.dataset);
});
// Brouillon : si le temps s'écoule, ce qui est déjà écrit compte.
document.addEventListener('input', (e) => { if (e.target.id === 'line' && S?.game?.type === 'chaine') act('draft', { text: e.target.value }); });
document.addEventListener('pointerdown', (e) => {
  const g = S?.game;
  if (g?.kind === 'freeze' && g.phase === 'play' && !g.mine && !g.paused && P(S.me).plays && !e.target.closest('.admin')) act('micro', { v: false });
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const i = $('#guess');
  if (i?.value.trim()) { act('guess', { text: i.value }); i.value = ''; }
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset;
  if (d.change === 'l-name') actLocal('l-name', d, e.target.value);
  if (d.change === 'family') send({ t: 'player', id: d.id, family: e.target.value });
});
document.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-hold]')) holdLocal(true); });
for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { if (page === 'local') holdLocal(false); });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); });

draw();
if (urlCode && !urlKey && (me.name || screen) && store.get('jf-session') === urlCode) { awake(); connect(urlCode, ownsRoom(urlCode)); }
