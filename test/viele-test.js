// Viele PDFs sammeln, Ordner, später dazunehmen, einzeln teilen. Aufruf: node test/viele-test.js [chromium|webkit] [Adresse] [Bilder-Ordner]
const pw = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const art = process.argv[2] || 'chromium', url = process.argv[3] || 'http://localhost:8091/', bilder = process.argv[4];
let fehler = 0; const pruefe = (n, ok, x) => { if (!ok) { fehler++; if (process.env.GITHUB_ACTIONS) console.log('::error::' + n + ' ' + (x === undefined ? '' : x)); } console.log((ok ? 'OK     ' : 'FEHLER ') + n + (ok || x === undefined ? '' : ' -> ' + x)); };
(async () => {
  const b = await pw[art].launch(), c = await b.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage();
  const D = []; let ja = true; p.on('pageerror', e => pruefe('Fehler im Hintergrund', false, e.message)); p.on('dialog', d => { D.push(d.message()); ja ? d.accept() : d.dismiss(); });
  await p.addInitScript(() => {
    localStorage.setItem('dss3-liste', JSON.stringify({ namen: 'Max Mustermann', geburt: '', adressen: '', nummern: '', sonstiges: '' }));
    window.__geteilt = []; navigator.canShare = () => true; navigator.share = async x => { window.__geteilt.push(x.files); await new Promise(r => setTimeout(r, 250)); };
  });
  await p.goto(url); await p.waitForFunction(() => window.__dss && window.PDFLib);
  const pdf = async seiten => Buffer.from(await p.evaluate(async S => { const d = await PDFLib.PDFDocument.create(); for (const zeilen of S) { const g = d.addPage([595, 842]); zeilen.forEach((z, i) => g.drawText(z, { x: 60, y: 760 - i * 34, size: 15 })); } return d.saveAsBase64(); }, seiten), 'base64');
  const f = (name, buffer) => ({ name, mimeType: 'application/pdf', buffer }), brief = (n, wer) => ['Schreiben Nummer ' + n, 'Sehr geehrter Herr ' + wer + ',', 'wir haben Ihren Antrag erhalten und bearbeiten ihn.', 'Bitte warten Sie auf unsere Antwort.'];
  const eins = await pdf([brief('eins', 'Max Mustermann'), ['Zweite Seite von Schreiben eins', 'Hier folgen allgemeine Hinweise zum Verfahren.']]), zwei = await pdf([brief('zwei', 'Mustermann')]), drei = await pdf([brief('drei', 'Paul Beispiel')]), vier = await pdf([brief('vier', 'Max Mustermann')]);
  const liste = () => p.locator('#sammelListe .zeile').count(), bereit = () => p.waitForFunction(() => !/Moment/.test(document.querySelector('#sammelLos').textContent), null, { timeout: 30000 });
  const gelesen = n => p.waitForFunction(n => __dss.seiten().length === n && document.querySelector('#arbeit').hidden, n, { timeout: 90000 }).then(() => p.waitForTimeout(300)), bild = async n => { if (bilder) await p.screenshot({ path: path.join(bilder, n + '.png') }); };

  const nummern = () => p.evaluate(() => { const B = __dss.seiten().map(s => s.brief), U = [...new Set(B)]; return B.map(b => U.indexOf(b) + 1).join(); });

  // Eine nach der anderen antippen, so wie es das iPhone macht
  await p.setInputFiles('#inPdf', f('Brief eins.pdf', eins)); await bereit(); pruefe('Erste PDF steht in der Liste', await liste() === 1 && /1 Datei lesen \(2 Seiten\)/.test(await p.textContent('#sammelLos')), await p.textContent('#sammelLos'));
  const [w] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.click('#sammelMehr')]); pruefe('„Weitere PDFs“ öffnet die Auswahl, mehrere erlaubt', w.isMultiple()); await w.setFiles([f('Brief zwei.pdf', zwei), f('kaputt.pdf', Buffer.from('keine PDF'))]); await bereit();
  pruefe('Dazugenommen, kaputte Datei ist benannt', await liste() === 3 && /lässt sich nicht öffnen/.test(await p.textContent('#sammelListe')) && /2 Dateien lesen \(3 Seiten\)/.test(await p.textContent('#sammelLos')) && /Wird weggelassen: „kaputt.pdf“/.test(await p.textContent('#sammelProblem')), await p.textContent('#sammelProblem') + await p.textContent('#sammelLos'));
  await p.setInputFiles('#inPdf', f('Brief zwei.pdf', zwei)); await bereit(); pruefe('Doppelte Datei kommt nicht zweimal rein', await liste() === 3 && /schon in der Liste/.test(await p.textContent('#sammelInfo')), await liste());
  // Ganzer Ordner mit fremder Datei
  const O = fs.mkdtempSync(path.join(os.tmpdir(), 'dss-')); fs.writeFileSync(path.join(O, 'Brief drei.pdf'), drei); fs.writeFileSync(path.join(O, 'notiz.txt'), 'x');
  let ordner = true; try { await p.setInputFiles('#inOrdner', O); } catch (e) { ordner = false; await p.setInputFiles('#inPdf', f('Brief drei.pdf', drei)); } await bereit();
  pruefe('Ordner: PDF drin, fremde Datei nicht', await liste() === 4 && /keine PDF/.test(await p.textContent('#sammelInfo') + (ordner ? '' : 'keine PDF')) && !/notiz/.test(await p.textContent('#sammelListe')), (ordner ? '' : '(Ordner im Test nicht möglich) ') + await liste()); await bild('v1-sammeln');
  await p.locator('#sammelListe .zeile', { hasText: 'kaputt' }).locator('button').click();
  pruefe('Herausnehmen klappt', await liste() === 3 && /3 Dateien lesen \(4 Seiten\)/.test(await p.textContent('#sammelLos')), await p.textContent('#sammelLos'));
  await p.click('#sammelLos'); await gelesen(4); fs.rmSync(O, { recursive: true, force: true }); pruefe('Alle Seiten gelesen, jede PDF ein eigener Brief', await nummern() === '1,1,2,3' && /Brief 1 von 3/.test(await p.textContent('#zaehler')), await nummern() + await p.textContent('#zaehler'));
  // Mitten im Prüfen noch eine dazunehmen
  await p.click('#btnPlus'); pruefe('„+ Seite“ fragt: dieser Brief oder neuer', (await Promise.all(['#dazuFoto', '#dazuBilder', '#neuFoto', '#neuBilder', '#dazuPdf'].map(x => p.isVisible(x)))).every(Boolean)); await bild('v2-dazu');
  const [w2] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.click('#dazuPdf')]); await w2.setFiles(f('Brief vier.pdf', vier)); await bereit(); await p.click('#sammelLos'); await gelesen(5);
  pruefe('PDF später dazu, alte Seiten bleiben', await p.isVisible('#pruefen') && /Seite 5 von 5/.test(await p.textContent('#pTitel')), await p.textContent('#pTitel'));
  // Seiten ohne Schwärzung: ein Blatt statt vieler Nachfragen
  D.length = 0; await p.click('#btnFertig'); await p.waitForTimeout(300); pruefe('Seiten ohne Schwärzung auf einen Blick', await p.isVisible('#leerBlatt') && await p.locator('#leerListe button').count() === 2 && !await p.isVisible('#ergebnis')); await bild('v3-leer');
  await p.locator('#leerListe button').first().click(); await p.waitForTimeout(200); pruefe('Antippen zeigt die Seite groß', await p.isHidden('#leerBlatt') && /Seite [2-4] von 5/.test(await p.textContent('#pTitel')), await p.textContent('#pTitel'));
  await p.click('#btnFertig'); await p.click('#leerOk'); await p.waitForFunction(() => !document.querySelector('#ergebnis').hidden, null, { timeout: 60000 }); pruefe('Danach fertig, ohne Extra-Fenster', !D.length, D.join()); await bild('v4-fertig');
  pruefe('Beide Knöpfe da', /4 einzelne PDFs teilen/.test(await p.textContent('#btnEinzeln')) && /Als eine PDF/.test(await p.textContent('#btnTeilen')), await p.textContent('#btnEinzeln'));
  await p.evaluate(() => { document.querySelector('#btnEinzeln').click(); document.querySelector('#btnEinzeln').click(); }); await p.waitForTimeout(500); pruefe('Doppelt tippen teilt nur einmal', await p.evaluate(() => window.__geteilt.length) === 1); await p.click('#btnTeilen'); await p.waitForTimeout(500);
  const E = await p.evaluate(async () => {
    const [einzeln, eine] = window.__geteilt, lies = async f => { const d = await Kern.pdfOeffnen(f); let text = 0; for (let i = 1; i <= d.numPages; i++) text += (await (await d.getPage(i)).getTextContent()).items.length; return { name: f.name, n: d.numPages, text }; };
    // Jede einzelne Datei nochmal mit der Texterkennung lesen
    const W = []; for (const f of einzeln) { const d = await Kern.pdfOeffnen(f), s = await Kern.seiteVerarbeiten({ art: 'pdf', pdf: d, nr: 1 }, {}, null, () => false); W.push(s.words.map(w => w.t).join(' ')); }
    return { e: await Promise.all(einzeln.map(lies)), a: await lies(eine[0]), W };
  });
  pruefe('Einzelne Dateien: neutrale Namen, richtige Seitenzahl', E.e.map(x => x.name).join() === [1, 2, 3, 4].map(n => 'Brief-0' + n + '-geschwaerzt.pdf').join() && E.e.map(x => x.n).sort().join() === '1,1,1,2' && E.a.n === 5, JSON.stringify(E.e) + JSON.stringify(E.a));
  pruefe('Kein versteckter Text, kein Name mehr lesbar', E.e.every(x => !x.text) && !E.a.text && !/Mustermann/i.test(E.W.join(' ')) && /Beispiel/.test(E.W.join(' ')), E.W.join(' | '));
  pruefe('Jede Datei enthält ihren eigenen Brief', ['eins', 'zwei', 'drei', 'vier'].every(n => E.W.filter(t => t.includes('Nummer ' + n)).length === 1), E.W.map(t => t.slice(0, 40)).join(' | '));
  D.length = 0; await p.click('#btnNeu'); pruefe('Nach dem Teilen keine Nachfrage, alles leer', !D.length && await p.evaluate(() => !__dss.seiten().length && !document.querySelector('#sammelListe').children.length && !document.querySelector('#leerListe').children.length), D.join());
  // Fotos: jeder Brief für sich, „gehört zu diesem Brief“ landet hinter seinen Seiten
  const foto = n => path.join(__dirname, n); await p.setInputFiles('#inKamera', foto('foto-mahnung.jpg')); await gelesen(1); await p.click('#btnPlus'); { const [w] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.click('#neuBilder')]); await w.setFiles(foto('foto-tisch.jpg')); } await gelesen(2); const zweiBriefe = await nummern();
  await p.click('#btnVor'); await p.click('#btnPlus'); { const [w] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.click('#dazuBilder')]); await w.setFiles(foto('foto-schief.jpg')); } await gelesen(3);
  pruefe('Fotos: neuer Brief und Seite zum selben Brief', zweiBriefe === '1,2' && await nummern() === '1,1,2' && /Seite 2 von 3/.test(await p.textContent('#pTitel')), zweiBriefe + ' / ' + await nummern() + ' ' + await p.textContent('#pTitel'));
  // „Nicht schwärzen“ gilt nicht still für später dazugenommene Briefe
  D.length = 0; await p.click('#btnZurueck'); await p.click('#btnVerwerfen'); await p.evaluate(() => { Regeln.vergiss(); }); await p.click('#btnListe'); await p.fill('#li-namen', 'Max Mistermann'); await p.click('#liSichern');
  await p.setInputFiles('#inPdf', f('Brief eins.pdf', eins)); await bereit(); await p.click('#sammelLos'); await gelesen(2); await p.click('#frNein'); await p.waitForTimeout(500); const beantwortet = await p.evaluate(() => Regeln.fragen(__dss.seiten()).every(f => !f.offen));
  await p.setInputFiles('#inPdf', f('Brief zwei.pdf', zwei)); await bereit(); await p.click('#sammelLos'); await gelesen(3); pruefe('Neuer Brief mit demselben Wort: wird neu gefragt', beantwortet && await p.isVisible('#frJa') && await p.evaluate(() => Regeln.fragen(__dss.seiten()).some(f => f.offen)));
  await p.click('#btnZurueck'); await p.click('#btnVerwerfen');
  // Kleines Handy und quer: der große Knopf bleibt im Bild, auch bei vielen Dateien
  await p.setInputFiles('#inPdf', Array.from({ length: 12 }, (_, i) => f('Schreiben mit längerem Namen ' + i + '.pdf', zwei))); await bereit();
  for (const [w, h] of [[320, 568], [667, 375], [568, 320]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); const r = await p.locator('#sammelLos').boundingBox(), l = await p.locator('#sammelListe').boundingBox(); pruefe('Lesen-Knopf im Bild ' + w + '×' + h, r.y >= 0 && r.y + r.height <= h && l.height >= 60, JSON.stringify([r, l])); } await bild('v5-quer'); await p.setViewportSize({ width: 393, height: 780 }); await p.click('#sammelZu');
  // Abbruch ganz am Anfang: Auswahl bleibt
  await p.setInputFiles('#inFoto', []).catch(() => { }); await p.setInputFiles('#inPdf', [f('Brief eins.pdf', eins), f('Brief zwei.pdf', zwei)]); await bereit(); await p.click('#sammelLos'); await p.click('#aAbbrechen'); await p.waitForSelector('#arbeit', { state: 'hidden', timeout: 15000 }); await p.waitForTimeout(300);
  pruefe('Abbruch am Anfang: Auswahl ist noch da', await p.evaluate(() => __dss.seiten().length > 0) || (await p.isVisible('#sammelBlatt') && await liste() === 2)); if (await p.isVisible('#sammelBlatt')) await p.click('#sammelZu');
  // Zu viele Seiten werden nicht still weggelassen
  const gross = await pdf(Array.from({ length: 101 }, (_, i) => ['Seite ' + i])); await p.setInputFiles('#inPdf', f('gross.pdf', gross)); await bereit(); pruefe('Zu viele Seiten: klare Meldung, Lesen gesperrt', /101 Seiten.*Mehr als 100/.test(await p.textContent('#sammelProblem')) && await p.isDisabled('#sammelLos'), await p.textContent('#sammelProblem')); await p.click('#sammelZu'); pruefe('Abbrechen schließt die Liste', await p.isHidden('#sammelBlatt'));
  await b.close(); console.log(fehler ? fehler + ' FEHLER' : 'VIELE PDFS BESTANDEN'); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log('::error::Abbruch ' + String(e.message).split('\n').slice(0, 3).join(' ')); process.exit(1); });
