export const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// Points de rapidité, de 2000 (instantané) à 100 (dernière seconde), en décroissance exponentielle.
// `left` est la part de temps restante, entre 0 et 1.
export const speedPoints = (left) => 100 + Math.round(1900 * (Math.exp(4 * left) - 1) / (Math.exp(4) - 1));
export const clean = (v, max) => String(v ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, max).trim();
export const normalize = (s) => String(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();
// Une réponse est bonne si elle contient le mot (au pluriel près).
export const matches = (guess, word) => {
  const n = (s) => ` ${normalize(s).split(' ').map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)).join(' ')} `;
  return n(guess).includes(n(word));
};
export const near = (guess, word) => {
  const a = normalize(guess), b = normalize(word);
  if (b.length < 4 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length] <= (b.length > 6 ? 2 : 1);
};
