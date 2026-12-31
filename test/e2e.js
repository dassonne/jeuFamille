// 10 « téléphones » isolés, reliés en vrai WebRTC, jouent à tous les jeux.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';
import { serve } from './serve.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const shots = process.env.SHOTS, N = 10, PORT = Number(process.env.E2E_PORT ?? 3111), URL_ = `http://localhost:${PORT}/jeuFamille/`;
// E2E_GAMES=loup,quiz limite les jeux testés (et saute la fin) : on peut lancer plusieurs parts en parallèle.
const ONLY = process.env.E2E_GAMES?.split(',');
const web = serve(PORT);
PeerServer({ port: PORT + 6000, host: '127.0.0.1', path: '/' });
const browser = await chromium.launch();
const errors = [];
async function phone(i, url = URL_) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((port) => { globalThis.JF_PEER = { host: 'localhost', port, path: '/', config: { iceServers: [] } }; }, PORT + 6000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`J${i} ${e.stack}`));
  p.on('dialog', (d) => d.accept());
  await p.goto(url);
  await p.fill('#name', `Joueur ${i}`); await p.fill('#family', ['Martin', 'Durand', 'Petit', 'Leroy', 'Moreau'][i % 5]);
  return p;
}
const shot = async (p, n) => {
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(wide <= 0, `${n} déborde de ${wide}px`);
  if (shots) await p.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
};
const click = (p, sel) => p.locator(sel).first().click({ timeout: 8000 });

const host = await phone(0);
await shot(host, '01-accueil');
await click(host, '[data-act=create]');
await host.waitForSelector('.code');
const code = await host.textContent('.code');
const guests = [];
for (let i = 1; i < N; i++) { const p = await phone(i, `${URL_}?code=${code}`); await click(p, '[data-act=join]'); await p.waitForSelector('.code'); guests.push(p); }
const all = [host, ...guests];
await host.waitForFunction((n) => document.querySelectorAll('.people .chip').length === n, N);
await shot(host, '02-salon');
console.log('10 joueurs connectés');

for (const type of ONLY ?? ['chaine', 'bombe', 'panique', 'loup', 'imposteur', 'dessin', 'blind', 'quiz']) {
  await click(host, `[data-act=start][data-v=${type}]`);
  const seen = new Set();
  for (let k = 0; k < (type === 'loup' ? 200 : 90) && !(await host.$('[data-act=lobby]')); k++) {
    await host.waitForTimeout(120);
    for (const [i, p] of all.entries()) {
      if (type === 'chaine') {
        const draws = await p.$('[data-act=drawn]'), line = await p.$('#line');
        if (draws) {
          const b = await p.locator('#cv').boundingBox();
          await p.mouse.move(b.x + 60, b.y + 60); await p.mouse.down(); await p.mouse.move(b.x + 250, b.y + 200 + 5 * i, { steps: 6 }); await p.mouse.up();
          if (!seen.has('cd')) { seen.add('cd'); await shot(p, 'chaine-dessin'); }
          await p.click('[data-act=drawn]', { timeout: 1000 }).catch(() => {});
        } else if (line) {
          const guess = await p.$('#cv');
          if (guess) assert.ok(await p.evaluate(() => document.querySelector('#cv').getContext('2d').getImageData(0, 0, 800, 800).data.some(Boolean)), 'dessin à deviner visible');
          await p.fill('#line', `un canard numéro ${i} en vacances`, { timeout: 1000 }).catch(() => {});
          if (!seen.has(`c${!!guess}`)) { seen.add(`c${!!guess}`); await shot(p, guess ? 'chaine-devine' : 'chaine-ecrit'); }
          await p.click('[data-act=line]', { timeout: 1000 }).catch(() => {});
        } else if (i && await p.$('[data-act=like]:enabled')) {
          if (await p.$('#cv') && !seen.has('al')) { seen.add('al'); await shot(p, 'chaine-album'); }
          await p.click('[data-act=like]', { timeout: 500 }).catch(() => {});
        }
        continue;
      }
      if (type === 'loup') {
        const act = await p.evaluate(() => {
          const b = [...document.querySelectorAll('[data-act=lg]:not(:disabled)')];
          if (!b.length || document.querySelector('.opt.mine')) return null;
          const x = b[Math.floor(Math.random() * b.length)], a = `${document.querySelector('h2, .word')?.textContent}`;
          x.click(); return a;
        });
        if (act && !seen.has(act) && seen.size < 12) { seen.add(act); await shot(p, `loup-${seen.size}`); }
        continue;
      }
      if (type === 'bombe') { if (await p.$('[data-act=pass]')) { if (!seen.has('b')) { seen.add('b'); await shot(p, 'bombe-porteur'); await p.waitForTimeout(750); } await p.click('[data-act=pass]', { timeout: 500, force: true }).catch(() => {}); seen.add('passee'); } continue; }
      if (type === 'panique') {
        const kind = await p.evaluate(() => document.querySelector('[data-act=mtap],[data-act=mstop],[data-act=morder],[data-act=mpick]')?.dataset.act);
        if (kind && !seen.has(kind)) { seen.add(kind); await shot(p, `panique-${kind}`); }
        if (kind === 'mtap') await p.evaluate(() => { for (let k = 0; k < 40; k++) document.querySelector('[data-act=mtap]')?.click(); });
        else if (kind === 'morder') await p.evaluate(() => { for (let k = 1; k < 7; k++) document.querySelector(`[data-act=morder][data-i="${k}"]`)?.click(); });
        else if (kind) await p.evaluate((a) => document.querySelector(`[data-act=${a}]`)?.click(), kind);
        continue;
      }
      if (type === 'dessin' && await p.$('.pal') && !seen.has('draw')) {
        seen.add('draw');
        const b = await p.locator('#cv').boundingBox();
        await p.mouse.move(b.x + 60, b.y + 60); await p.mouse.down();
        for (let a = 0; a <= 30; a++) await p.mouse.move(b.x + 170 + 90 * Math.cos(a / 4.7), b.y + 170 + 90 * Math.sin(a / 4.7));
        await p.mouse.up(); await p.waitForTimeout(300);
        const ink = (q) => q.evaluate(() => { const d = document.querySelector('#cv').getContext('2d').getImageData(0, 0, 800, 800).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j]) n++; return n; });
        const sizes = await Promise.all(all.map(ink));
        assert.ok(sizes.every((s) => s > 2000), `dessin reçu partout : ${sizes}`);
        const other = all.find((q) => q !== p);
        await other.fill('#guess', 'soucoupe'); await other.press('#guess', 'Enter'); await other.waitForTimeout(200);
        await shot(p, 'dessin-crayon'); await shot(other, 'dessin-deviner');
        const word = await p.textContent('.word');
        for (const q of all) if (q !== p) { await q.fill('#guess', word); await q.press('#guess', 'Enter'); }
        continue;
      }
      const o = p.locator('.opt:enabled');
      const n = await o.count().catch(() => 0);
      if (n && !(await p.$('.opt.mine'))) await o.nth(Math.floor(Math.random() * n)).click({ timeout: 500 }).catch(() => {});
    }
    const txt = await host.textContent('.admin .btn').catch(() => '');
    const tag = `${type}-${txt === 'Suite' ? 'resultat' : txt === 'Passer au vote' ? 'indices' : 'jeu'}`;
    if (txt && !seen.has(tag)) { seen.add(tag); await shot(host, tag); await shot(guests[0], `${tag}-invite`); }
    if (txt === 'Suite' || txt === 'Passer au vote' || (type === 'dessin' && seen.has('draw')) || (type === 'bombe' && seen.has('passee')) || (type === 'loup' && (await host.$('.big') || k % 6 === 5)) || (type === 'panique' && await host.getByText('Prêt ?').count()) || (type === 'chaine' && await host.$('[data-act=like]'))) await host.click('[data-act=skip]', { timeout: 500 }).catch(() => {});
  }
  await host.waitForSelector('[data-act=lobby]', { timeout: 5000 });
  if (type === 'quiz') await shot(host, 'podium');
  await click(host, '[data-act=lobby]');
  await guests[8].waitForSelector('.code');
  console.log(type, 'OK');
}
await shot(host, '03-salon-scores');
if (ONLY) { assert.deepEqual(errors, []); await browser.close(); process.exit(0); }

// Admin : pause visible chez tous
await click(host, '[data-act=start][data-v=quiz]'); await click(host, '[data-act=panel]'); await shot(host, 'admin');
await click(host, '[data-act=pause]'); await guests[3].getByRole('heading', { name: 'Pause' }).waitFor();
await click(host, '[data-act=pause]'); await guests[3].waitForSelector('.opt:enabled');
await click(host, '[data-act=panel]'); await click(host, '[data-act=stop]'); await click(host, '[data-act=lobby]');
console.log('admin OK');

// Un invité recharge, puis l'hôte recharge
await guests[2].reload(); await guests[2].waitForSelector('.code', { timeout: 15000 });
assert.equal(await host.locator('.people .chip').count(), N);
await host.reload(); await host.waitForSelector('.code', { timeout: 20000 });
await host.waitForFunction((n) => document.querySelectorAll('.people .chip:not(.off)').length === n, N, { timeout: 60000 });
assert.equal(await host.textContent('.code'), code);
console.log('rechargements OK');

// Téléphone unique
const solo = await phone(99); await click(solo, '[data-act=local]'); await shot(solo, 'local-menu');
await click(solo, '[data-v=imposteur]'); await shot(solo, 'local-noms'); await click(solo, '[data-act=l-go]');
for (let i = 0; i < 3; i++) {
  const b = await solo.locator('[data-hold]').boundingBox();
  await solo.mouse.move(b.x + 40, b.y + 40); await solo.mouse.down(); await solo.waitForSelector('.secret .word'); if (!i) await shot(solo, 'local-secret');
  await solo.mouse.up(); assert.equal(await solo.locator('.secret .word').count(), 0); await click(solo, '[data-act=l-seen]');
}
await click(solo, '[data-act=l-accuse]'); await click(solo, '[data-act=l-menu]');
await click(solo, '[data-v=mime]'); await click(solo, '[data-act=l-go]'); await click(solo, '[data-act=l-start]'); await click(solo, '[data-act=l-hit]'); await shot(solo, 'local-mime');
console.log('téléphone unique OK');
assert.deepEqual(errors, []);
await browser.close(); web.close(); process.exit(0);
