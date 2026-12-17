// Antippen und Kasten, auch in „Vorschau“ und nach „Zurück“ / „Weiterprüfen“. Läuft in Chromium und Safari-Technik.
// Aufruf: node test/tipp-test.js webkit|chromium http://localhost:8091/
const pw = require('playwright'), path = require('path');
(async () => {
  const b = await pw[process.argv[2] || 'chromium'].launch();
  const p = await (await b.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
  let fehler = 0; const pruefe = (n, ok, x) => { if (!ok) { fehler++; if (process.env.GITHUB_ACTIONS) console.log('::error::' + n + ' ' + (x === undefined ? '' : x)); } console.log((ok ? 'OK     ' : 'FEHLER ') + n + (x === undefined ? '' : ' (' + x + ')')); };
  p.on('pageerror', e => pruefe('Fehler im Hintergrund', false, e.message));
  await p.addInitScript(() => localStorage.setItem('dss3-liste', JSON.stringify({ namen: 'Max Mustermann', geburt: '', adressen: '', nummern: '', sonstiges: '' })));
  await p.goto(process.argv[3] || 'http://localhost:8091/');
  await p.setInputFiles('#inFoto', path.join(__dirname, 'foto-tisch.jpg'));
  await p.waitForFunction(() => __dss.seiten().length === 1 && document.querySelector('#arbeit').hidden, null, { timeout: 120000 }); await p.waitForTimeout(800);
  const n = () => p.evaluate(() => __dss.seiten()[0].words.filter(w => Regeln.isOn(w)).length), k = () => p.evaluate(() => __dss.seiten()[0].manual.length);
  const ort = i => p.evaluate(i => { const w = __dss.seiten()[0].words.filter(w => w.t.length > 6 && !/Muster/.test(w.t))[i], v = __dss.ansicht(), r = document.querySelector('#cv').getBoundingClientRect(); return [r.left + ((w.x0 + w.x1) / 2 - v.ox) * v.s, r.top + ((w.y0 + w.y1) / 2 - v.oy) * v.s]; }, i);
  // Balken wirklich zu sehen? (Deckkraft in der oberen Lage)
  const schwarz = (x, y) => p.evaluate(async ([x, y]) => { await new Promise(f => requestAnimationFrame(() => setTimeout(f, 50))); const c = document.querySelector('#balken'), r = c.getBoundingClientRect(); return c.getContext('2d').getImageData((x - r.left) * 3, (y - r.top) * 3, 1, 1).data[3]; }, [x, y]);
  const ziehe = (x, y, dx, dy) => p.evaluate(([x, y, dx, dy]) => { const c = document.querySelector('#cv'), P = (t, x, y) => c.dispatchEvent(new PointerEvent('pointer' + t, { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })); P('down', x, y); for (let i = 1; i <= 6; i++) P('move', x + dx * i / 6, y + dy * i / 6); P('up', x + dx, y + dy); }, [x, y, dx, dy]);
  const runde = async name => {
    await p.click('#mWort'); await p.waitForTimeout(400); const [x, y] = await ort(0); let a = await n();
    await p.touchscreen.tap(x, y); const d = await schwarz(x, y); pruefe(name + ': Wort antippen', await n() === a + 1 && d > 150, 'Deckkraft ' + d); await p.waitForTimeout(400);
    await p.touchscreen.tap(x, y); pruefe(name + ': wieder frei', await n() === a && await schwarz(x, y) === 0); await p.waitForTimeout(400);
    await ziehe(x, y, 6, 8); pruefe(name + ': wackeliger Finger zählt als Tippen', await n() === a + 1); await p.waitForTimeout(400); await p.touchscreen.tap(x, y); await p.waitForTimeout(400);
    await p.click('#mKasten'); a = await k(); await ziehe(90, 480, 120, 50); pruefe(name + ': Kasten ziehen', await k() === a + 1 && await schwarz(150, 505) > 150);
    await p.waitForTimeout(400); await p.touchscreen.tap(150, 505); pruefe(name + ': Kasten löschen', await k() === a); await p.waitForTimeout(400);
  };
  await runde('Normal');
  await p.click('#btnZurueck'); await p.waitForTimeout(200); await p.click('#wartet button, button:has-text("Weiter")'); await p.waitForTimeout(400); await runde('Nach Weiterprüfen');
  await p.click('#btnVorschau'); await runde('In der Vorschau');
  await p.click('#btnZurueck'); await p.waitForTimeout(200); await p.click('#wartet button, button:has-text("Weiter")'); await p.waitForTimeout(400); await runde('Vorschau + Weiterprüfen');
  // Liste öffnen, tippen, schließen, Startseite verschieben, zurück
  await p.click('#btnZurueck'); await p.evaluate(() => window.scrollTo(0, 400)); await p.click('#btnZurPruefung'); await p.waitForTimeout(400); await runde('Nach Scrollen');
  // Andere App und zurück
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(800); await runde('Nach App-Wechsel');
  const hell = await p.evaluate(() => { const c = document.querySelector('#cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) n++; return n; }); pruefe('Brief ist zu sehen', hell > 2000, hell);
  // Fertig, Datei bauen, nochmal prüfen
  await p.click('#btnFertig'); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 }); pruefe('PDF fertig', true);
  await p.click('#btnNochmal'); await p.waitForTimeout(800); await runde('Nach Fertig und zurück');
  // Verlorenes Loslass-Signal: zweiter Finger bleibt „hängen“
  await p.evaluate(() => { const c = document.querySelector('#cv'); for (const i of [21, 22]) c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: i, isPrimary: i === 21, pointerType: 'touch', clientX: 100 + i, clientY: 400, bubbles: true })); });
  await runde('Nach verlorenem Finger-Signal');
  await b.close(); console.log(fehler ? fehler + ' FEHLER' : 'ANTIPPEN UND KASTEN BESTANDEN'); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log('::error::Abbruch ' + String(e.message).split('\n').slice(0, 3).join(' ')); process.exit(1); });
