// Unscharfe Seiten, fehlende Seiten, Auswahl offen. Aufruf: node test/schutz-test.js [chromium|webkit] [Adresse]
const pw = require('playwright'), fs = require('fs'), path = require('path');
const art = process.argv[2] || 'chromium', url = process.argv[3] || 'http://localhost:8091/';
let fehler = 0; const pruefe = (n, ok, x) => { if (!ok) { fehler++; if (process.env.GITHUB_ACTIONS) console.log('::error::' + n + ' ' + (x === undefined ? '' : x)); } console.log((ok ? 'OK     ' : 'FEHLER ') + n + (ok || x === undefined ? '' : ' -> ' + x)); };
(async () => {
  const b = await pw[art].launch(), c = await b.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true }), p = await c.newPage();
  const D = []; let ja = true; p.on('pageerror', e => pruefe('Fehler im Hintergrund', false, e.message)); p.on('dialog', d => { D.push(d.message()); ja ? d.accept() : d.dismiss(); });
  await p.addInitScript(() => { if (!localStorage.getItem('dss3-liste')) localStorage.setItem('dss3-liste', JSON.stringify({ namen: 'Max Mustermann', geburt: '', adressen: 'Musterstraße 12, 45130 Essen', nummern: '55555555', sonstiges: '' })); });
  await p.goto(url); await p.waitForFunction(() => window.__dss);
  const gut = fs.readFileSync(path.join(__dirname, 'foto-mahnung.jpg'));
  const unscharf = Buffer.from(await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const k = document.createElement('canvas'); k.width = 45; k.height = 60; k.getContext('2d').drawImage(i, 0, 0, 45, 60); const c = document.createElement('canvas'); c.width = 1200; c.height = 1600; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(k, 0, 0, 1200, 1600); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }, 'data:image/jpeg;base64,' + gut.toString('base64')), 'base64');
  const f = (name, buffer) => ({ name, mimeType: 'image/jpeg', buffer }), ruhig = () => p.waitForFunction(() => __dss.seiten().length && document.querySelector('#arbeit').hidden, null, { timeout: 120000 }).then(() => p.waitForTimeout(400));
  const fertig = () => p.evaluate(() => !document.querySelector('#ergebnis').hidden);

  await p.setInputFiles('#inFoto', [f('1.jpg', gut), f('2.jpg', unscharf), f('3.jpg', Buffer.from('kaputt'))]); await ruhig();
  pruefe('Fehlende Seite wird deutlich gemeldet', D.length === 1 && /Nur 2 von 3 Seiten/.test(D[0]), D.join(' | '));
  pruefe('Nicht alles gefunden: kein Grün', await p.evaluate(() => !document.querySelector('#btnGefunden').classList.contains('gut') && /2 von 3/.test(document.querySelector('#gefText').textContent)));
  D.length = 0; await p.click('#btnFertig'); await p.waitForTimeout(300);
  pruefe('„Fertig“ blättert zur unscharfen Seite', !(await fertig()) && !D.length && /Seite 2/.test(await p.textContent('#pTitel')), D.join());
  ja = false; await p.click('#btnFertig'); await p.waitForTimeout(300);
  pruefe('Ohne Bestätigung keine Datei', !(await fertig()) && D.length === 1 && /^Seite 2: .*sichtbar/.test(D[0]), D.join());
  ja = true; await p.click('#btnFertig'); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 });
  pruefe('Mit Bestätigung geht es weiter', D.length === 2);
  await p.click('#btnNochmal'); await p.click('#btnFertig'); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 });
  pruefe('Bestätigte Seite wird nicht nochmal gefragt', D.length === 2, D.length);

  // Bestätigung gilt nicht mehr, wenn sich die Schwärzung ändert
  await p.click('#btnNochmal'); await p.evaluate(() => { __dss.seiten()[1].manual.push({ x0: 100, y0: 100, x1: 400, y1: 200 }); }); await p.click('#btnFertig'); await p.waitForTimeout(400);
  if (!D[2]) { await p.click('#btnFertig'); await p.waitForTimeout(400); }
  pruefe('Nach einer Änderung wird neu gefragt', D.length === 3 && /^Seite 2/.test(D[2]), D.length); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 });

  await p.click('#btnNeu'); D.length = 0; await p.setInputFiles('#inFoto', [f('1.jpg', gut), f('2.jpg', gut), f('3.jpg', gut)]);
  await p.waitForFunction(() => __dss.seiten().length === 1, null, { timeout: 60000 }); await p.click('#aAbbrechen'); await ruhig();
  pruefe('Abbruch: fehlende Seiten werden gemeldet', D.length === 1 && /von 3 Seiten/.test(D[0]), D.join());

  await p.click('#btnZurueck'); for (const id of ['inFoto', 'inPdf']) {      // echt antippen, die Auswahl bleibt dann offen
    const [w] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.click(id === 'inFoto' ? '#btnFoto' : '#btnPdf')]); await p.waitForTimeout(200);
    pruefe('Auswahl offen (' + id + '): Update wartet', !!w && await p.evaluate(() => __dss.auswahlOffen()));
    await p.evaluate(id => document.getElementById(id).dispatchEvent(new Event('cancel')), id);
  }
  pruefe('Auswahl abgebrochen: Update darf wieder', !(await p.evaluate(() => __dss.auswahlOffen())));
  await b.close(); console.log(fehler ? fehler + ' FEHLER' : 'SCHUTZ BESTANDEN'); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log('::error::Abbruch ' + String(e.message).split('\n').slice(0, 3).join(' ')); process.exit(1); });
