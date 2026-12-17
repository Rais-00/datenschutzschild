// Rückfrage bei fast gleichen Wörtern: gelb zeigen, einmal fragen, für alle Stellen gelten. Läuft in Chromium und Safari-Technik.
// Aufruf: node test/fast-test.js webkit|chromium http://localhost:8091/ [Ordner für Bilder]
const pw = require('playwright'), path = require('path');
(async () => {
  const b = await pw[process.argv[2] || 'chromium'].launch();
  const p = await (await b.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  let fehler = 0; const pruefe = (n, ok, x) => { if (!ok) { fehler++; if (process.env.GITHUB_ACTIONS) console.log('::error::' + n + ' ' + (x === undefined ? '' : x)); } console.log((ok ? 'OK     ' : 'FEHLER ') + n + (x === undefined ? '' : ' (' + x + ')')); };
  const ruhe = ms => p.waitForTimeout(ms), bild = n => process.argv[4] ? p.screenshot({ path: path.join(process.argv[4], n + '.png') }) : null, foto = n => path.join(__dirname, n);
  p.on('pageerror', e => pruefe('Fehler im Hintergrund', false, e.message)); p.on('dialog', d => { pruefe('Unerwartetes Fenster', false, d.message()); d.accept(); });
  await p.addInitScript(() => { if (!localStorage.getItem('dss3-liste')) localStorage.setItem('dss3-liste', JSON.stringify({ namen: 'Max Mistermann', geburt: '', adressen: 'Musterstraße 12, 45130 Essen', nummern: '', sonstiges: '' })); });
  await p.goto(process.argv[3] || 'http://localhost:8091/');
  const gelesen = n => p.waitForFunction(n => __dss.seiten().length === n && document.querySelector('#arbeit').hidden, n, { timeout: 120000 });
  // Zustand aller Wörter mit „Mustermann“ und „Max“ über alle Seiten
  const stand = () => p.evaluate(() => { const w = __dss.seiten().flatMap(s => s.words), m = w.filter(x => /mustermann/i.test(x.t) && !/@/.test(x.t)), x = w.filter(x => /^max$/i.test(x.t)); return { alle: m.length, schwarz: m.filter(Regeln.isOn).length, gelb: m.filter(x => Regeln.offeneFragen(x).length).length, max: x.length, maxSchwarz: x.filter(Regeln.isOn).length, rest: w.filter(Regeln.isOn).length }; });
  // Farbe in der Balken-Ebene an einem Wort
  const farbe = t => p.evaluate(async t => { await new Promise(f => requestAnimationFrame(() => setTimeout(f, 60))); const w = __dss.seiten()[0].words.find(w => w.t.startsWith(t)), v = __dss.ansicht(), c = document.querySelector('#balken'), d = c.width / c.clientWidth; return [...c.getContext('2d').getImageData(((w.x0 + w.x1) / 2 - v.ox) * v.s * d, ((w.y0 + w.y1) / 2 - v.oy) * v.s * d, 1, 1).data]; }, t);
  const ort = t => p.evaluate(t => { const w = __dss.seiten()[0].words.find(w => w.t.startsWith(t)), v = __dss.ansicht(), r = document.querySelector('#cv').getBoundingClientRect(); return [r.left + ((w.x0 + w.x1) / 2 - v.ox) * v.s, r.top + ((w.y0 + w.y1) / 2 - v.oy) * v.s]; }, t);

  await p.setInputFiles('#inFoto', foto('foto-mahnung.jpg')); await gelesen(1); await ruhe(800);
  let s = await stand(), f = await farbe('Mustermann'); pruefe('Fast gleicher Name ist gelb, nicht schwarz', s.alle === 2 && s.gelb === 2 && s.schwarz === 0 && f[0] > 200 && f[1] > 140 && f[2] < 60, JSON.stringify(s) + ' Farbe ' + f);
  pruefe('Hinweis-Leiste da', /^1 Wort ist fast gleich/.test(await p.textContent('#fastText')), await p.textContent('#fastText')); await bild('f1-gelb');
  await p.click('#btnVorschau'); pruefe('Vorschau ohne Gelb', (await farbe('Mustermann'))[3] === 0); await p.click('#btnVorschau');
  // „Fertig“ geht erst nach der Entscheidung
  await p.click('#btnFertig'); await ruhe(300); pruefe('Fertig fragt erst nach', await p.isVisible('#fastBlatt') && !await p.isVisible('#ergebnis') && await p.locator('.frageKarte').count() === 1);
  pruefe('Nichts ist vorausgewählt', await p.locator('.wahl .an').count() === 0); pruefe('Text der Frage', /Mustermann 2× gefunden/.test(await p.textContent('.frageKarte')) && /In deiner Liste: Max Mistermann/.test(await p.textContent('.frageKarte')), (await p.textContent('.frageKarte')).replace(/\s+/g, ' ')); await bild('f2-frage');
  await p.click('#fastZu'); await p.click('#btnFertig'); await ruhe(200); pruefe('Ohne Antwort kein Fertig', await p.isVisible('#fastBlatt') && !await p.isVisible('#ergebnis'));
  // Nein, dann Ja
  await p.click('.wahl button:nth-child(2)'); s = await stand(); pruefe('Nicht schwärzen: bleibt lesbar', s.schwarz === 0 && s.gelb === 0); pruefe('Knopf behält den Fokus', await p.evaluate(() => document.activeElement.textContent) === 'Nicht schwärzen', (await p.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.id))); pruefe('Auswahl ist sichtbar', await p.locator('.wahl .an').count() === 1);
  await p.click('.wahl button:nth-child(1)'); s = await stand(); pruefe('Schwärzen: alle Stellen, auch der Vorname', s.schwarz === 2 && s.maxSchwarz === s.max && s.gelb === 0, JSON.stringify(s)); await bild('f3-beantwortet');
  await p.click('#fastZu'); pruefe('Leiste sagt: entschieden', /entschieden/.test(await p.textContent('#fastText'))); pruefe('Zählt als gefunden', /2 von 2/.test(await p.textContent('#gefText')), await p.textContent('#gefText')); await bild('f4-schwarz');
  // Antwort später ändern
  await p.click('#btnFast'); await p.click('.wahl button:nth-child(2)'); pruefe('Antwort lässt sich ändern', (await stand()).schwarz === 0); await p.click('.wahl button:nth-child(1)'); await p.click('#fastZu');
  // Antwort gilt auch für eine neue Seite
  await p.setInputFiles('#inKamera', foto('foto-tisch.jpg')); await gelesen(2); await ruhe(600); s = await stand(); pruefe('Gilt auch für die nächste Seite', s.alle === 4 && s.schwarz === 4, JSON.stringify(s));
  // Was anderes Fast-Gleiches auf Seite 2 (E-Mail) darf noch offen sein -> beantworten
  if (await p.isVisible('#btnFast')) { await p.click('#btnFast'); await bild('f5-zweite'); while (await p.evaluate(() => Regeln.fragen(__dss.seiten()).some(f => f.offen))) await p.evaluate(() => [...document.querySelectorAll('.frageKarte:not(.fertig) .wahl button:first-child')][0].click()); await p.click('#fastZu'); }
  // Fertige Datei: alles schwarz, kein Gelb
  await p.click('#btnFertig'); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 });
  const pdf = await p.evaluate(async () => { const S = __dss.seiten(), d = await Kern.pdfOeffnen(new File([await Kern.pdfBauen(S)], 'x.pdf')); let hell = 0, gelb = 0, n = 0; for (let i = 1; i <= d.numPages; i++) { const g = await d.getPage(i), v = g.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const x = c.getContext('2d'); await g.render({ canvas: c, canvasContext: x, viewport: v }).promise; const D = x.getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < D.length; k += 4) if (D[k] > 200 && D[k + 1] > 150 && D[k + 2] < 90) gelb++; const f = c.width / S[i - 1].w; for (const w of S[i - 1].words.filter(w => /mustermann/i.test(w.t))) { n++; const e = x.getImageData(w.x0 * f, w.y0 * f, Math.max(1, (w.x1 - w.x0) * f), Math.max(1, (w.y1 - w.y0) * f)).data; for (let k = 0; k < e.length; k += 4) if (e[k] > 60) { hell++; break; } } } return { n, hell, gelb }; });
  pruefe('In der Datei: Namen ganz schwarz, kein Gelb', pdf.n >= 4 && !pdf.hell && !pdf.gelb, JSON.stringify(pdf));
  // Neues Dokument: Antworten sind vergessen. Gelbes Wort antippen schwärzt alle Stellen
  await p.click('#btnNeu'); await p.setInputFiles('#inFoto', foto('foto-mahnung.jpg')); await gelesen(1); await ruhe(800); pruefe('Neues Dokument fragt neu', (await stand()).gelb === 2);
  const masse = () => p.evaluate(() => JSON.stringify({ v: __dss.ansicht(), h: innerHeight, t: ['pTitel', 'btnGefunden', 'btnFast', 'buehne', 'zaehler', 'streifen', 'btnVorschau'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return i + ' ' + r.top.toFixed(1) + '+' + r.height.toFixed(1); }) })), m0 = await masse(); const o = await ort('Mustermann'); await p.touchscreen.tap(...o); s = await stand(); await ruhe(200); const oo = await ort('Mustermann'); pruefe('Brief springt beim Antippen nicht', Math.abs(o[1] - oo[1]) < 1, o[1].toFixed(1) + ' -> ' + oo[1].toFixed(1) + ' VOR ' + m0 + ' NACH ' + await masse()); pruefe('Gelb antippen schwärzt alle Stellen', s.schwarz === 2 && s.gelb === 0, JSON.stringify(s)); await ruhe(500);
  const o2 = await ort('Mustermann'); await p.touchscreen.tap(...o2); pruefe('Nochmal antippen gibt nur dieses Wort frei', (await stand()).schwarz === 1); await ruhe(500); await p.touchscreen.tap(...await ort('Mustermann')); await ruhe(400);
  // Liste berichtigen: Wort wird sofort schwarz, keine Frage mehr
  await p.click('#btnGefunden'); await p.click('#gefListeAuf'); await p.fill('#li-namen', 'Max Mustermann'); await p.click('#liSichern'); await ruhe(300); pruefe('Richtig geschriebene Liste: keine Frage mehr', !await p.isVisible('#btnFast') && await p.evaluate(() => Regeln.fragen(__dss.seiten()).length) === 0 && (await stand()).schwarz === 2);
  // „Alle offenen schwärzen“ bei mehreren Fragen
  await p.click('#btnGefunden'); await p.click('#gefListeAuf'); await p.fill('#li-namen', 'Max Mistermann\nJonas Schultz\nPaul Beckert'); await p.click('#liSichern'); await ruhe(300); pruefe('Früheres „Schwärzen“ gilt nach Listen-Änderung weiter', (await stand()).schwarz === 2); await p.click('#btnFast'); const n = await p.locator('.frageKarte').count(); await bild('f6-mehrere'); await p.click('#fastAlle'); pruefe('Alle offenen schwärzen', n >= 2 && await p.evaluate(() => !Regeln.fragen(__dss.seiten()).some(f => f.offen)), n + ' Fragen'); await p.click('#fastZu');
  await b.close(); console.log(fehler ? fehler + ' FEHLER' : 'RÜCKFRAGE BESTANDEN'); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log('::error::Abbruch ' + String(e.message).split('\n').slice(0, 3).join(' ')); process.exit(1); });
