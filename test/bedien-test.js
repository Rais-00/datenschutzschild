// Bedien-Test mit nachgemachten Fingern: Liste, Foto, Zoomen, Antippen, Kasten, Abbrechen, fertige Datei.
// Aufruf: node test/server.js 8091 &   dann   node test/bedien-test.js [adresse] [ordner für Bilder]
const pw = require('playwright'), path = require('path');
const adresse = process.argv[2] || 'http://localhost:8091/', bilder = process.argv[3];
const foto = n => path.join(__dirname, n);
let schlecht = 0; const pruefe = (n, ok, info) => { if (!ok) schlecht++; console.log((ok ? 'OK     ' : 'FEHLER ') + n + (info !== undefined ? ' (' + info + ')' : '')); };
(async () => {
  const b = await pw.chromium.launch(); const ctx = await b.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' });
  // Angaben aus Version 1 müssen übernommen werden
  await ctx.addInitScript(() => { if (!localStorage.getItem('dss3-liste') && !sessionStorage.getItem('alt')) { sessionStorage.setItem('alt', 1); localStorage.setItem('dss2-me', JSON.stringify({ vorname: 'Max', nachname: 'Mustermann', strasse: 'Musterstraße 12', plz: '45130', ort: 'Essen', geb: '07.01.1986', nummern: '' })); localStorage.setItem('dss2-liste', '["Erika*"]'); } });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); const fehler = []; p.on('pageerror', e => fehler.push(e.message)); p.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  let ja = true; const fragen = []; p.on('dialog', d => { fragen.push(d.message()); ja ? d.accept() : d.dismiss(); });
  const bild = async n => { if (bilder) await p.screenshot({ path: path.join(bilder, n + '.png') }); };
  const V = () => p.evaluate(() => __dss.ansicht()); const schwarz = () => p.evaluate(() => __dss.seiten()[0].words.filter(Regeln.isOn).length);
  const ort = t => p.evaluate(t => { const w = __dss.seiten()[0].words.find(w => w.t.startsWith(t)), v = __dss.ansicht(), r = document.querySelector('#cv').getBoundingClientRect(); return { x: r.left + ((w.x0 + w.x1) / 2 - v.ox) * v.s, y: r.top + ((w.y0 + w.y1) / 2 - v.oy) * v.s }; }, t);
  const finger = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const tipp = async o => { await finger('touchStart', [o.x, o.y]); await finger('touchEnd'); };
  const ruhe = ms => p.waitForTimeout(ms);
  const fertigGelesen = () => p.waitForFunction(() => !document.querySelector('#pruefen').hidden && document.querySelector('#arbeit').hidden, null, { timeout: 240000 });

  await p.goto(adresse); await p.waitForFunction(() => /ok/.test(document.querySelector('#status').className), null, { timeout: 60000 });
  pruefe('Alte Angaben übernommen', (await p.textContent('#liTitel')) === '4 Einträge', await p.textContent('#liTitel')); await bild('1-start');
  // Liste
  await p.tap('#btnListe'); pruefe('Adresse in der Liste', (await p.inputValue('#li-adressen')) === 'Musterstraße 12, 45130 Essen'); pruefe('Sternchen entfernt', (await p.inputValue('#li-namen')) === 'Max Mustermann\nErika');
  await p.fill('#li-namen', 'Max Mustermann'); await p.fill('#li-nummern', 'Aktenzeichen'); await p.tap('#liSichern'); pruefe('Hinweis bei fehlender Nummer', /fehlt die Nummer/.test(await p.textContent('#lp-nummern')) && await p.isVisible('#liBlatt')); await bild('2-liste');
  await p.fill('#li-nummern', '99887766'); await p.tap('#liSichern'); pruefe('Liste geschlossen', !await p.isVisible('#liBlatt'));
  // Foto
  await p.setInputFiles('#inKamera', foto('foto-tisch.jpg')); await fertigGelesen(); await ruhe(600);
  pruefe('Meldung gefunden', /4 von 4/.test(await p.textContent('#gefText')), await p.textContent('#gefText')); await bild('3-pruefen');
  await p.tap('#btnGefunden'); await bild('4-gefunden'); await p.tap('#gefZu');
  // Zoomen mit zwei Fingern: Punkt unter den Fingern bleibt stehen
  const s0 = (await V()).s; const m = { x: 200, y: 350 }; const unter = async () => { const v = await V(), r = await p.evaluate(() => { const r = document.querySelector('#cv').getBoundingClientRect(); return { l: r.left, t: r.top }; }); return [v.ox + (m.x - r.l) / v.s, v.oy + (m.y - r.t) / v.s]; };
  const vorher = await unter(), n0 = await schwarz();
  await finger('touchStart', [m.x - 30, m.y]); await finger('touchStart', [m.x - 30, m.y], [m.x + 30, m.y]); for (let i = 1; i <= 12; i++) await finger('touchMove', [m.x - 30 - i * 5, m.y], [m.x + 30 + i * 5, m.y]);
  const s1 = (await V()).s, nachher = await unter(); pruefe('Zwei Finger zoomen', s1 / s0 > 2.7 && s1 / s0 < 3.3, (s1 / s0).toFixed(2) + '-fach'); pruefe('Punkt bleibt stehen', Math.hypot(vorher[0] - nachher[0], vorher[1] - nachher[1]) < 5);
  await finger('touchEnd'); await ruhe(400);
  const zeiger = L => p.evaluate(L => { const c = document.querySelector('#cv'); for (const [typ, id, x, y] of L) c.dispatchEvent(new PointerEvent('pointer' + typ, { pointerId: id, isPrimary: id === 11, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })); }, L);
  await zeiger([['down', 11, 150, 350], ['down', 12, 250, 350], ['move', 12, 251, 350], ['up', 12, 251, 350]]); const v1 = await V();
  await zeiger([...Array(8)].map((_, i) => ['move', 11, 150 + i * 8, 350 + i * 8])); await zeiger([['up', 11, 206, 406]]); const v2 = await V(); await ruhe(400); pruefe('Loslassen verändert den Zoom nicht', Math.abs(v1.s - v2.s) < 1e-6);
  pruefe('Ein Finger verschiebt danach weiter', Math.hypot(v2.ox - v1.ox, v2.oy - v1.oy) > 20); pruefe('Zoomen schwärzt nichts aus Versehen', await schwarz() === n0); await bild('5-zoom');
  // Anzeige wird kleiner (z. B. Leiste klappt auf): Zoom bleibt
  await p.setViewportSize({ width: 393, height: 700 }); await ruhe(300); const v3 = await V(); pruefe('Zoom bleibt bei Größenänderung', v3.s / v3.passend > 2.5, (v3.s / v3.passend).toFixed(2)); await p.setViewportSize({ width: 393, height: 780 }); await ruhe(300);
  for (let i = 0; i < 8; i++) await p.tap('#zMinus'); pruefe('Knopf verkleinert bis ganz sichtbar', Math.abs((await V()).s / (await V()).passend - 1) < .01); await p.tap('#zPlus'); pruefe('Knopf vergrößert', (await V()).s > (await V()).passend * 1.5); for (let i = 0; i < 3; i++) await p.tap('#zMinus'); await ruhe(350);
  // Antippen: zwei verschiedene Wörter schnell hintereinander
  await tipp(await ort('Mustermann')); await tipp(await ort('Jahresabrechnung')); await ruhe(400);
  pruefe('Zwei Wörter schnell umgeschaltet', await p.evaluate(() => { const w = __dss.seiten()[0].words; return !Regeln.isOn(w.find(x => x.t.startsWith('Mustermann'))) && Regeln.isOn(w.find(x => x.t.startsWith('Jahresabrechnung'))); }));
  await tipp(await ort('Mustermann')); await ruhe(400); await tipp(await ort('Jahresabrechnung')); await ruhe(400);
  const n1 = await schwarz(), sa = (await V()).s, o2 = await ort('Jahresabrechnung'); await tipp(o2); await tipp(o2); await ruhe(400); pruefe('Doppelt tippen zoomt und schwärzt nicht', (await V()).s > sa * 2 && await schwarz() === n1); const o3 = { x: 200, y: 350 }; await tipp(o3); await tipp(o3); await ruhe(400); pruefe('Doppelt tippen zurück', Math.abs((await V()).s - sa) < .01 && await schwarz() === n1);
  // Kasten
  await p.tap('#mKasten'); await finger('touchStart', [120, 400]); for (let i = 1; i < 10; i++) await finger('touchMove', [120 + i * 8, 400 + i * 5]); await finger('touchEnd'); pruefe('Kasten gezogen', await p.evaluate(() => __dss.seiten()[0].manual.length) === 1); await ruhe(400); await tipp({ x: 150, y: 420 }); pruefe('Kasten gelöscht', await p.evaluate(() => __dss.seiten()[0].manual.length) === 0); await ruhe(400); await p.tap('#mWort');
  // Zweite Seite, Seite verwerfen
  await p.setInputFiles('#inKamera', foto('foto-mahnung.jpg')); await fertigGelesen(); await ruhe(500); pruefe('Zweite Seite', /Seite 2 von 2/.test(await p.textContent('#pTitel'))); await bild('6-zwei-seiten'); await p.tap('#btnVor'); await ruhe(400); pruefe('Seite 1 wird angezeigt', /Seite 1/.test(await p.textContent('#pTitel')));
  // Liste während der Prüfung ändern
  await p.tap('#btnGefunden'); await p.tap('#gefListeAuf'); await p.fill('#li-sonstiges', 'Jahresabrechnung'); await p.tap('#liSichern'); await ruhe(200); pruefe('Neuer Eintrag wirkt sofort', /5 von 5/.test(await p.textContent('#gefText')), await p.textContent('#gefText'));
  // Fertige Datei: schwarz eingebrannt, kein lesbarer Text
  await p.tap('#btnFertig'); await p.waitForSelector('#ergebnis:not([hidden])', { timeout: 60000 }); await bild('7-fertig');
  const pdf = await p.evaluate(async () => { const S = __dss.seiten(), blob = await Kern.pdfBauen(S), doc = await Kern.pdfOeffnen(new File([blob], 'x.pdf')); let text = '', hell = 0, stellen = 0; for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); text += (await pg.getTextContent()).items.map(x => x.str).join(''); const vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const x = c.getContext('2d'); await pg.render({ canvas: c, canvasContext: x, viewport: vp }).promise; const f = c.width / S[i - 1].w; for (const w of S[i - 1].words.filter(Regeln.isOn)) { stellen++; const d = x.getImageData(w.x0 * f, w.y0 * f, Math.max(1, (w.x1 - w.x0) * f), Math.max(1, (w.y1 - w.y0) * f)).data; for (let k = 0; k < d.length; k += 4) if (d[k] > 60) { hell++; break; } } } return { text, hell, stellen, seiten: doc.numPages }; });
  pruefe('Datei ohne versteckten Text', pdf.text === '' && pdf.seiten === 2); pruefe('Alle Stellen in der Datei ganz schwarz', pdf.hell === 0 && pdf.stellen > 8, pdf.stellen + ' Stellen, ' + pdf.hell + ' nicht ganz schwarz');
  await p.tap('#btnNeu'); pruefe('Neues Dokument leert alles', await p.evaluate(() => __dss.seiten().length) === 0 && await p.isVisible('#start'));
  // Abbrechen mitten im Lesen, danach neues Foto
  await p.setInputFiles('#inFoto', [foto('foto-tisch.jpg'), foto('foto-schief.jpg'), foto('foto-mahnung.jpg')]); await ruhe(700); await p.tap('#aAbbrechen'); await p.waitForSelector('#arbeit', { state: 'hidden', timeout: 10000 }); pruefe('Abbrechen klappt', await p.isVisible('#start'));
  await p.setInputFiles('#inKamera', foto('foto-schief.jpg')); await fertigGelesen(); pruefe('Danach geht es normal weiter', /5 von 5/.test(await p.textContent('#gefText')), await p.textContent('#gefText'));
  // Viele Seiten hintereinander
  await p.evaluate(() => { document.querySelector('#btnZurueck').click(); }); await p.setInputFiles('#inFoto', Array.from({ length: 10 }, (_, i) => foto(['foto-tisch.jpg', 'foto-schief.jpg', 'foto-mahnung.jpg'][i % 3]))); await fertigGelesen(); pruefe('11 Seiten am Stück', await p.evaluate(() => __dss.seiten().length) === 11 && await p.evaluate(() => __dss.seiten().every(s => s.words.length > 50)));
  // Ausgefülltes PDF-Formular und Scan mit kleiner Text-Kopfzeile: alles Sichtbare wird gelesen
  const form = await p.evaluate(async () => {
    const L = { namen: 'Max Mustermann' }, zahl = async doc => { const d = await Kern.pdfOeffnen(new File([await doc.save()], 'f.pdf')); const s = await Kern.seiteVerarbeiten({ art: 'pdf', pdf: d, nr: 1 }, L); return s.words.filter(Regeln.isOn).map(w => w.t).join(' '); };
    const a = await PDFLib.PDFDocument.create(), pa = a.addPage([595, 842]); pa.drawText('Antrag auf Leistungen. Bitte vollstaendig ausfuellen und senden.', { x: 50, y: 780, size: 12 }); const f = a.getForm().createTextField('n'); f.setText('Max Mustermann'); f.addToPage(pa, { x: 50, y: 700, width: 250, height: 24 });
    const c = document.createElement('canvas'); c.width = 1240; c.height = 1500; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1240, 1500); x.fillStyle = '#000'; x.font = '30px Arial'; x.fillText('Sehr geehrter Herr Max Mustermann,', 100, 200); x.fillText('wir haben Ihren Antrag erhalten und geprüft.', 100, 260);
    const b = await PDFLib.PDFDocument.create(), pb = b.addPage([595, 842]), im = await b.embedPng(c.toDataURL()); pb.drawImage(im, { x: 0, y: 0, width: 595, height: 720 }); pb.drawText('Posteingang 12.12.2026 Seite 1 von 1', { x: 50, y: 800, size: 9 });
    return [await zahl(a), await zahl(b)];
  });
  pruefe('PDF-Formular und Scan mit Kopfzeile', form.every(t => /Max Mustermann/.test(t)), form.join(' | '));
  // Der Balken bedeckt den ganzen Namen, auch wenn er am Doppelpunkt klebt
  const rand = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1556; c.height = 2200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1556, 2200); x.fillStyle = '#000'; const W = [];
    let y = 150; for (const f of ['34px Arial', 'bold 34px Arial', '34px "Times New Roman"', '30px Verdana', '34px "Courier New"']) for (const [vor, n, nach] of [['Titel:', 'MUSTERMANN', ''], ['Herr:', 'MUSTERMANN', ' wohnt'], ['Tel.:', 'Mustermann', ''], ['Sehr geehrter Herr ', 'Mustermann', ', wir'], ['Name: ', 'Wilhelm Mustermann', ' und'], ['', 'Mustermann', ' Wilhelm']]) { x.font = f; x.fillText(vor + n + nach, 120, y); const a = x.measureText(vor), b = x.measureText(vor + n), m = x.measureText(n); W.push({ t: f + ' ' + vor + n, y: y - 10, x0: 120 + a.width - m.actualBoundingBoxLeft, x1: 120 + a.width + m.actualBoundingBoxRight, nach: 120 + b.width }); y += 66; }
    const s = await Kern.seiteVerarbeiten({ art: 'foto', blob: await Kern.alsJpeg(c, .92) }, { namen: 'Wilhelm Mustermann' }); const R = Regeln.rectsOf(s);
    return W.map(w => { const r = R.find(r => r[1] < w.y && r[3] > w.y && r[2] > w.x0 && r[0] < w.x1); return { t: w.t, l: r ? Math.round(r[0] - w.x0) : 999, r: r ? Math.round(w.x1 - r[2]) : 999 }; }).filter(w => w.l > 1 || w.r > 1);
  });
  pruefe('Balken bedeckt den ganzen Namen (30 Beispiele)', !rand.length, rand.map(r => r.t + ' links ' + r.l + ' rechts ' + r.r).join(' | ') || 'alle');
  // Kaputte Datei
  await p.setInputFiles('#inFoto', { name: 'kaputt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein Bild') }); await ruhe(800); pruefe('Kaputtes Foto stoppt die App nicht', /konnte nicht geöffnet/.test(fragen[fragen.length - 1] || ''), fragen.join(' | '));
  pruefe('Keine Fehler im Hintergrund', !fehler.length, fehler.slice(0, 3).join(' | ') || 'keine');
  // Leere Liste
  await p.evaluate(() => { localStorage.setItem('dss3-liste', '{}'); }); await p.reload(); await ruhe(800); await p.tap('#btnScan'); pruefe('Leere Liste: öffnet zuerst die Liste', /Daten eintragen/.test(await p.textContent('#btnScan')) && await p.isVisible('#liBlatt')); await p.tap('#liAbbrechen'); await p.tap('#btnFoto'); pruefe('Leere Liste: auch bei Fotos', await p.isVisible('#liBlatt'));
  // Dunkle Darstellung und kleines Handy
  await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize({ width: 320, height: 568 }); await p.tap('#liAbbrechen'); await ruhe(200); pruefe('Kein seitliches Wischen (320 px)', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await bild('8-dunkel-klein'); await p.setInputFiles('#inFoto', [foto('foto-mahnung.jpg'), foto('foto-tisch.jpg')]); await fertigGelesen(); await ruhe(500); pruefe('Werkzeuge passen auf kleines Handy', await p.evaluate(() => [...document.querySelectorAll('.werkzeug > *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + .5; }))); await bild('9-dunkel-pruefen');
  console.log(schlecht ? schlecht + ' FEHLER' : 'BEDIENUNG BESTANDEN'); await b.close(); process.exit(schlecht ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
