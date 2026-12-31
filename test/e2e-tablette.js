// Écran de contrôle : tablette hôte, puis tablette reliée à la partie d'un téléphone.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';
import { serve } from './serve.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS, U = 'http://localhost:3112/jeuFamille/';
const web = serve(3112);
PeerServer({ port: 9112, host: '127.0.0.1', path: '/' });
const browser = await chromium.launch(), errors = [];
async function device(url, width = 375, height = 700) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  await ctx.addInitScript(() => { globalThis.JF_PEER = { host: 'localhost', port: 9112, path: '/', config: { iceServers: [] } }; });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errors.push(e.stack)); p.on('dialog', (d) => d.accept());
  await p.goto(url); return p;
}
const shot = async (p, n) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} déborde`);
  if (shots) await p.screenshot({ path: `${shots}/${n}.png` });
};
const join = async (code, name) => { const p = await device(`${U}?code=${code}`); await p.fill('#name', name); await p.click('[data-act=join]'); await p.waitForSelector('.code'); return p; };

// 1. La tablette crée la partie
const tab = await device(U, 1180, 820);
await tab.click('[data-act=tablet]'); await tab.waitForSelector('.ctl .code');
const code = await tab.textContent('.code');
const ps = await Promise.all(['Léa', 'Tom', 'Mamie'].map((n) => join(code, n)));
await tab.waitForFunction(() => document.querySelectorAll('main .chip').length === 3);
await shot(tab, 'tab-salon');
for (const type of ['imposteur', 'dessin', 'quiz']) {
  await tab.click(`main [data-act=start][data-v=${type}]`);
  await ps[0].waitForSelector('#secs');
  if (type === 'imposteur') assert.ok((await tab.textContent('main')).includes('Tu regardes'));
  if (type === 'dessin') {
    const artist = (await Promise.all(ps.map(async (p) => ((await p.$('[data-act=choose]')) ? p : null)))).find(Boolean);
    await artist.click('[data-act=choose]'); await artist.waitForSelector('.pal');
    const b = await artist.locator('#cv').boundingBox();
    await artist.mouse.move(b.x + 50, b.y + 50); await artist.mouse.down(); await artist.mouse.move(b.x + 250, b.y + 250, { steps: 8 }); await artist.mouse.up();
    await tab.waitForFunction(() => document.querySelector('#cv').getContext('2d').getImageData(0, 0, 800, 800).data.some(Boolean));
    assert.equal(await tab.locator('main .word').count(), 0);
  }
  // Une saisie dans le panneau survit au changement d'étape
  await tab.fill('#c-bombe', 'brouillon'); await tab.click('main [data-act=skip]'); await tab.waitForTimeout(200);
  assert.equal(await tab.inputValue('#c-bombe'), 'brouillon');
  await shot(tab, `tab-${type}`);
  await tab.click('aside [data-act=pause]'); await ps[1].getByRole('heading', { name: 'Pause' }).waitFor(); await tab.click('aside [data-act=pause]');
  await tab.click('aside [data-act=stop]'); await tab.click('[data-act=lobby]'); await ps[0].waitForSelector('.code');
}
await tab.reload(); await tab.waitForSelector('.ctl .code');
await tab.waitForFunction(() => document.querySelectorAll('main .chip:not(.off)').length === 3, null, { timeout: 30000 });
console.log('tablette hôte OK');

// 2. Une tablette se relie à la partie d'un téléphone, avec le lien réservé à l'admin
const host = await device(U); await host.fill('#name', 'Papa'); await host.click('[data-act=create]'); await host.waitForSelector('.code');
await host.evaluate(() => { navigator.share = async (d) => { window.shared = d.url; }; });
await host.click('[data-act=panel]'); await host.click('details summary'); await shot(host, 'tab-relier'); await host.click('[data-act=sharectl]');
const tab2 = await device(await host.evaluate(() => window.shared), 820, 1180);
await tab2.click('[data-act=pair]'); await tab2.waitForSelector('.ctl .code');
await host.click('[data-act=panel]');
await tab2.click('main [data-act=start][data-v=blind]'); await host.waitForSelector('.opt:enabled');
assert.ok((await host.textContent('.card')).includes('Le son sort de la tablette'));
await shot(tab2, 'tab-portrait');
await tab2.reload(); await tab2.waitForSelector('.ctl #secs');
await host.click('[data-act=skip]'); await tab2.waitForSelector('.opt.good');
console.log('tablette reliée OK');
assert.deepEqual(errors, []);
await browser.close(); web.close(); process.exit(0);
