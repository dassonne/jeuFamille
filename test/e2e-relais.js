// Joueur que la liaison directe n'atteint jamais (comme en 5G) : il doit entrer et jouer par le relais.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';
import { Aedes } from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { serve } from './serve.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const LIVE = process.env.LIVE; // LIVE=1 : utilise le vrai relais public
const U = 'http://localhost:3113/jeuFamille/';
serve(3113); PeerServer({ port: 9113, host: '127.0.0.1', path: '/' });
const mq = await Aedes.createBroker(), http = createServer().listen(9213);
new WebSocketServer({ server: http, handleProtocols: () => 'mqtt' }).on('connection', (ws) => { const s = createWebSocketStream(ws); s.on('error', () => {}); mq.handle(s); });
const browser = await chromium.launch(LIVE ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}), errors = [];
async function phone(name, url, blocked) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 700 } });
  await ctx.addInitScript(({ blocked, live }) => {
    globalThis.JF_PEER = { host: 'localhost', port: 9113, path: '/', config: { iceServers: [], iceTransportPolicy: blocked ? 'relay' : 'all' } };
    if (!live) globalThis.JF_RELAYS = [{ url: 'ws://localhost:9999' }, { url: 'ws://localhost:9213' }]; // le premier est en panne
  }, { blocked, live: LIVE });
  const p = await ctx.newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errors.push(e.stack)); p.on('dialog', (d) => d.accept());
  await p.goto(url); await p.fill('#name', name); return p;
}
const h = await phone('Papa', U); await h.click('[data-act=create]'); await h.waitForSelector('.code');
const code = await h.textContent('.code'), t0 = Date.now();
const far = await phone('Loin5G', `${U}?code=${code}`, true), near = await phone('Proche', `${U}?code=${code}`);
await Promise.all([far, near].map(async (p) => { await p.click('[data-act=join]'); await p.waitForSelector('.code'); }));
console.log(`relais : entré en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await h.waitForFunction(() => document.querySelectorAll('.people .chip:not(.off)').length === 3);
await h.click('[data-v=chaine]'); await Promise.all([h, far, near].map(async (p) => { await p.waitForSelector('#line'); await p.fill('#line', 'une vache à ski'); await p.click('[data-act=line]'); }));
for (const p of [h, far, near]) {
  await p.waitForSelector('.pal'); const b = await p.locator('#cv').boundingBox();
  await p.mouse.move(b.x + 40, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 260, b.y + 200, { steps: 25 }); await p.mouse.up(); await p.click('[data-act=drawn]');
}
for (const p of [h, far, near]) { await p.waitForSelector('#line'); await p.waitForFunction(() => document.querySelector('#cv').getContext('2d').getImageData(0, 0, 800, 800).data.some(Boolean)); }
console.log('téléphone dessiné par le relais OK');
await far.reload(); await far.waitForSelector('#cv');
await h.waitForTimeout(1000);
await h.click('[data-act=panel]'); await h.click('[data-act=stop]'); await h.click('[data-act=lobby]'); await far.waitForSelector('.people');
assert.equal(await h.locator('.people .chip').count(), 3);
console.log('rechargement par le relais OK');
const lost = await phone('Perdu', `${U}?code=ZZZZ`); await lost.click('[data-act=join]'); await lost.waitForFunction(() => document.querySelector('#toast').textContent.includes('Aucune partie'));
assert.deepEqual(errors, []); console.log('OK'); await browser.close(); process.exit(0);
