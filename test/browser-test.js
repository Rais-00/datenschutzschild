// Test-Roboter: öffnet den Selbsttest in einem Browser mit iPhone-Größe und prüft das Ergebnis.
// Aufruf: node test/browser-test.js webkit|chromium [adresse]
const pw = require('playwright');
const art = process.argv[2] || 'webkit';
const adresse = process.argv[3] || 'http://localhost:8080/';
(async () => {
  const browser = await pw[art].launch();
  const geraet = art === 'webkit' ? pw.devices['iPhone 15'] : { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true };
  const ctx = await browser.newContext({ ...geraet });
  const page = await ctx.newPage();
  const meldungen = [];
  page.on('console', m => { if (/error|warn/.test(m.type())) meldungen.push('[' + m.type() + '] ' + m.text().slice(0, 300)); });
  page.on('pageerror', e => meldungen.push('[Seitenfehler] ' + e.message));
  page.on('crash', () => meldungen.push('[ABSTURZ]'));
  // 1) App-Startseite: lädt sie ohne Fehler, wird das Leseprogramm bereit?
  await page.goto(adresse);
  await page.waitForFunction(() => /ok|fehler/.test(document.querySelector('#status').className), null, { timeout: 240000 }).catch(() => { });
  const status = await page.$eval('#status', e => e.className + ' | ' + e.textContent);
  console.log('App-Start:', status);
  await page.screenshot({ path: 'test-' + art + '-start.png' });
  // 2) Selbsttest
  await page.goto(adresse + 'selbsttest.html?auto=1');
  await page.waitForFunction(() => window.__ergebnis, null, { timeout: 900000, polling: 1000 });
  const erg = await page.evaluate(() => window.__ergebnis);
  await page.screenshot({ path: 'test-' + art + '-selbsttest.png', fullPage: true });
  for (const f of erg.faelle) console.log((f.ok ? 'OK    ' : 'FEHLER') + ' ' + f.name + (f.ms ? ' (' + (f.ms / 1000).toFixed(1) + ' s)' : '') + (f.fehler && f.fehler.length ? ' -> ' + f.fehler.join(' | ') : '') + (f.info ? ' [' + f.info.join('; ') + ']' : ''));
  if (erg.log && erg.log.length) console.log('Protokoll:\n' + erg.log.join('\n'));
  if (meldungen.length) console.log('Browser-Meldungen:\n' + meldungen.slice(0, 40).join('\n'));
  console.log(erg.ok && /ok/.test(status) ? 'ALLES BESTANDEN (' + erg.sekunden + ' s)' : 'NICHT BESTANDEN');
  await browser.close();
  process.exit(erg.ok && /ok/.test(status) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
