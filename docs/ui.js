export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let hide;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(hide); hide = setTimeout(() => t.classList.remove('on'), 2600);
}
export const seg = (act, options, current) => `<div class="seg">${Object.entries(options).map(([k, v]) =>
  `<button data-act="${act}" data-v="${esc(k)}" aria-pressed="${k === current}">${esc(v)}</button>`).join('')}</div>`;

// Met à jour la page sans recréer ce qui n'a pas changé : le clavier reste ouvert et le dessin intact.
export function paint(root, html) {
  const next = root.cloneNode(false);
  next.innerHTML = html;
  morph(root, next);
}
function morph(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if (!o) return from.append(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || o.dataset?.key !== n.dataset?.key) return o.replaceWith(n);
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name) && name !== 'open' && !(name === 'style' && o.dataset.live)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value && !(name === 'open')) o.setAttribute(name, value);
    if (o.nodeName !== 'CANVAS' && o.nodeName !== 'TEXTAREA') morph(o, n);
  });
  a.slice(b.length).forEach((n) => n.remove());
}

// Petit synthétiseur pour le blind test et les signaux.
let ctx, spoke = false;
export function say(text) {
  if (!text || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR'; u.rate = 0.95;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  // iPhone n'autorise la voix qu'après un premier appel lancé par un toucher.
  if (!spoke && window.speechSynthesis) { spoke = true; speechSynthesis.speak(new SpeechSynthesisUtterance('')); }
}
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function parseTune(notes) {
  return notes.split(' ').map((t) => {
    const [, n, alt, low, d] = t.match(/^([A-Ga-g])([#b])?(,)?([\d.]+)?$/);
    const midi = 60 + SEMI[n.toUpperCase()] + (alt === '#' ? 1 : alt === 'b' ? -1 : 0) + (n > 'Z' ? 12 : 0) - (low ? 12 : 0);
    return { midi, beats: d ? Number(d) : 1 };
  });
}
let playing = [];
export function stopTune() { playing.forEach((o) => { try { o.stop(); } catch {} }); playing = []; }
export function playTune({ tempo, notes }) {
  unlockAudio(); stopTune();
  if (!ctx) return;
  let at = ctx.currentTime + 0.15;
  for (const { midi, beats } of parseTune(notes)) {
    const len = beats * 60 / tempo, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = 440 * 2 ** ((midi + 12 - 69) / 12);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.2, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.01, at + len * 0.95);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len * 0.96);
    playing.push(o); at += len;
  }
}
export const beep = () => { playTune({ tempo: 240, notes: 'c c c2' }); navigator.vibrate?.(400); };
export function blip(freq, len = 0.12) {
  if (!ctx || ctx.state !== 'running') return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'square'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
export function boom() {
  if (!ctx || ctx.state !== 'running') return;
  const len = 1.2, buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 700;
  s.connect(f).connect(ctx.destination); s.start();
}
