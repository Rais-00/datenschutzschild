// Härtetest: baut Beispiel-Briefe (nur erfundene Daten), verfremdet sie wie Handy-Fotos (schräg, Schatten, unscharf, dunkel)
// und zählt, wie viele Angaben aus der Liste geschwärzt wurden und was zu viel geschwärzt wurde.
// Aufruf: node test/server.js 8091 &   dann   node test/haerte-test.js [chromium|webkit] [adresse]
const pw = require('playwright');
const art = process.argv[2] || 'chromium', adresse = process.argv[3] || 'http://localhost:8091/';
const LISTE = {
  namen: 'Max Mustermann\nAnna-Lena Mustermann\nKhalid El Amrani', geburt: '07.01.1986\n03.11.2015',
  adressen: 'Musterstraße 12, 45130 Essen\nAm Alten Markt 5', nummern: '35502//0012345\n99887766\nDE89 3704 0044 0532 0130 00\n551 C 88/26\n2003 4455 01', sonstiges: 'max.mustermann@example.com'
};
// [[…]] = muss schwarz werden
const BRIEFE = [
  `<p class=k>Jobcenter Beispielstadt · Hafenweg 3 · 45127 Essen</p><p>Herrn<br>[[Max Mustermann]]<br>[[Musterstraße 12]]<br>[[45130 Essen]]</p><table class=r><tr><td>Mein Zeichen:<td>724.3<tr><td>BG-Nummer:<td>[[35502//0012345]]<tr><td>Name:<td>Frau Schulz<tr><td>Telefon:<td>0201 99 10 200<tr><td>Datum:<td>12. November 2026</table><h3>Bewilligungsbescheid über Leistungen zur Sicherung des Lebensunterhalts</h3><p>Sehr geehrter Herr [[Mustermann]],</p><p>für Sie und die mit Ihnen in einer Bedarfsgemeinschaft lebenden Personen werden Leistungen für die Zeit vom 01.12.2026 bis 31.05.2027 bewilligt. Die Höhe entnehmen Sie bitte der folgenden Übersicht.</p><table class=t><tr><th>Name<th>Geburtsdatum<th>Betrag<tr><td>[[Mustermann, Max]]<td>[[07.01.1986]]<td>563,00 EUR<tr><td>[[Mustermann, Anna-Lena]]<td>[[03.11.2015]]<td>390,00 EUR</table><p>Bitte geben Sie bei jedem Schreiben Ihre BG-Nummer [[35502BG0012345]] an. Der Betrag wird auf das Konto [[DE89 3704 0044 0532 0130 00]] überwiesen. Für [[Anna-Lena Mustermann]] werden zusätzlich Kosten für Bildung übernommen.</p><p>Mit freundlichen Grüßen<br>Im Auftrag<br>Schulz</p>`,
  `<p class=k>Stadtwerke Beispiel GmbH, Lindenallee 8, 44787 Bochum</p><p>[[Khalid El Amrani]]<br>[[Am Alten Markt 5]]<br>44787 Bochum</p><table class=r><tr><td>Kundennummer<td>[[99887766]]<tr><td>Vertragskonto<td>[[2003 4455 01]]<tr><td>Rechnung<td>RE-2026-55120<tr><td>Zählernummer<td>1ESY1160338</table><h3>Ihre Jahresabrechnung für Strom</h3><p>Guten Tag Herr [[El Amrani]],</p><p>vielen Dank für Ihr Vertrauen. Im Zeitraum vom 01.01.2026 bis 31.12.2026 haben Sie 2.845 kWh Strom verbraucht. Daraus ergibt sich ein Guthaben von 84,12 EUR. Wir überweisen den Betrag auf Ihr Konto mit der IBAN [[DE89 3704 0044 0532 0130 00]].</p><p>Ihr neuer Abschlag beträgt 78,00 EUR im Monat. Er wird jeweils zum 15. fällig. Bitte nennen Sie bei Fragen immer Ihre Kundennummer [[99887766]] und das Vertragskonto [[2003445501]].</p><p>Freundliche Grüße<br>Erika Becker<br>Kundenservice</p>`,
  `<p class=k>Amtsgericht Beispielstadt, Zweigertstraße 52, 45130 Essen</p><p>Herrn<br>[[Max Mustermann]]<br>[[Musterstr. 12]]<br>[[45130 Essen]]</p><table class=r><tr><td>Geschäftsnummer:<td>[[551 C 88/26]]<tr><td>Durchwahl:<td>0201 803-0</table><h3>Ladung in dem Rechtsstreit Beispiel ./. [[Mustermann]]</h3><p>Sehr geehrter Herr [[Mustermann]],</p><p>in dem Rechtsstreit mit dem Aktenzeichen [[551 C 88/26]] werden Sie zum Termin am 14.01.2027 um 10:30 Uhr in Saal 12 geladen. Bitte bringen Sie diese Ladung und einen Ausweis mit. Sie sind geboren am [[7. Januar 1986]] und wohnhaft in der [[Musterstraße 12]] in Essen.</p><p>Unterlagen können Sie von Ihrer Adresse [[max.mustermann@example.com]] aus senden. Zeuge ist Herr Max Schneider, Hafenstraße 12, 45127 Essen.</p><p>Auf Anordnung<br>Weber, Justizangestellte</p>`
];
const SCHRIFT = [['Arial', 11], ['Times New Roman', 12], ['Calibri', 10.5], ['Verdana', 9], ['Courier New', 10]];
const FOTOS = [
  { n: 'gutes Foto', kipp: .02, dreh: 1, hell: 1, schatten: .15, blur: .6, rausch: 5 },
  { n: 'schräg', kipp: .09, dreh: 6, hell: .95, schatten: .25, blur: .8, rausch: 7 },
  { n: 'Schatten, dunkel', kipp: .04, dreh: -3, hell: .55, schatten: .6, blur: .8, rausch: 12 },
  { n: 'leicht unscharf', kipp: .03, dreh: 2, hell: .9, schatten: .3, blur: 1.9, rausch: 7 },
  { n: 'heller Tisch', kipp: .03, dreh: -4, hell: 1, schatten: .2, blur: .8, rausch: 6, tisch: 215 }
];
(async () => {
  const b = await pw[art].launch(); const ctx = await b.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 3.2 }); const brief = await ctx.newPage();
  const app = await (await b.newContext({ viewport: { width: 393, height: 852 } })).newPage(); app.on('console', m => { if (m.type() === 'error') console.log('  [Browser]', m.text().slice(0, 200)); });
  await app.goto(adresse); await app.waitForFunction(() => /ok/.test(document.querySelector('#status').className), null, { timeout: 120000 });
  const G = {}; let alt = 0, gesamt = 0, zuViel = 0, zeit = 0, n = 0;
  for (let i = 0; i < BRIEFE.length; i++) for (const [schrift, pt] of SCHRIFT) {
    const soll = [...BRIEFE[i].matchAll(/\[\[(.*?)\]\]/g)].map(m => m[1]);
    await brief.setContent(`<style>body{margin:0;padding:60px 75px;background:#fff;color:#111;font:${pt}pt/1.35 "${schrift}"}.k{font-size:.72em}.r{margin:12px 0 18px auto}.r td{padding:0 14px 2px 0}.t{border-collapse:collapse;width:100%}.t td,.t th{border:1px solid #888;padding:4px 8px;text-align:left}h3{font-size:1.08em}</style>` + BRIEFE[i].replace(/\[\[|\]\]/g, ''));
    const bild = (await brief.screenshot()).toString('base64');
    for (const f of FOTOS) {
      const r = await app.evaluate(async ({ bild, f, LISTE, saat }) => {
        let z = saat; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
        const im = new Image(); im.src = 'data:image/png;base64,' + bild; await im.decode();
        const W = 3024, H = 4032, w = im.width, h = im.height, sc = Math.min(W * .86 / w, H * .86 / h), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
        const q = document.createElement('canvas'); q.width = w; q.height = h; const qx = q.getContext('2d', { willReadFrequently: true }); qx.drawImage(im, 0, 0); const src = qx.getImageData(0, 0, w, h).data;
        const a = f.dreh * Math.PI / 180, e = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([p, r], k) => { const s = sc * (1 - (k < 2 ? f.kipp : 0)) * (1 - (k === 1 || k === 2 ? f.kipp / 2 : 0)) * .95; return [W / 2 + (p * Math.cos(a) - r * Math.sin(a)) * s, H / 2 + (p * Math.sin(a) + r * Math.cos(a)) * s]; });
        const M = Bild.homography(e, [[0, 0], [w, 0], [w, h], [0, h]]); const o = x.createImageData(W, H), d = o.data, T = f.tisch || 70;
        for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
          const k = M[6] * X + M[7] * Y + 1, u = (M[0] * X + M[1] * Y + M[2]) / k, v = (M[3] * X + M[4] * Y + M[5]) / k, i = (Y * W + X) * 4; const L = f.hell * (1 - f.schatten * (X / W * .6 + Y / H * .4));
          if (u < 0 || v < 0 || u > w - 2 || v > h - 2) { d[i] = T * 1.1 * L; d[i + 1] = T * L; d[i + 2] = T * .85 * L; }
          else { const u0 = u | 0, v0 = v | 0, tu = u - u0, tv = v - v0, p = (v0 * w + u0) * 4, r = p + w * 4; for (let n = 0; n < 3; n++) d[i + n] = ((src[p + n] * (1 - tu) + src[p + 4 + n] * tu) * (1 - tv) + (src[r + n] * (1 - tu) + src[r + 4 + n] * tu) * tv) * L * (n === 2 ? .93 : 1); }
          d[i + 3] = 255;
        }
        x.putImageData(o, 0, 0); const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const y = c2.getContext('2d', { willReadFrequently: true }); y.filter = 'blur(' + f.blur + 'px)'; y.drawImage(c, 0, 0);
        const g = y.getImageData(0, 0, W, H); for (let i = 0; i < g.data.length; i += 4) { const r = (rnd() + rnd() + rnd() - 1.5) * f.rausch; g.data[i] += r; g.data[i + 1] += r; g.data[i + 2] += r; } y.putImageData(g, 0, 0);
        const blob = await Kern.alsJpeg(c2, .85); const t0 = performance.now(); const s = await Kern.seiteVerarbeiten({ art: 'foto', blob }, LISTE);
        return { ms: performance.now() - t0, guete: s.guete, info: s.info, schwarz: s.rowsW.map(r => r.map(w => Regeln.isOn(w) ? '█' + w.t : w.t).join(' ')) };
      }, { bild, f, LISTE, saat: 1 + i * 100 + pt * 10 | 0 });
      // Auswerten: Text aller schwarzen Wörter hintereinander; jede geforderte Stelle muss darin vorkommen, der Rest ist zu viel
      const norm = t => t.toLowerCase().replace(/[^\p{L}\d]/gu, '');
      let B = r.schwarz.flatMap(z => z.split(' ').filter(w => w[0] === '█').map(norm)).join(''); const fehlt = [];
      const nah = (a, b) => { const m = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let v = m[0]; m[0] = i; for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, v + (a[i - 1] !== b[j - 1])); v = t; } } return m[b.length]; };
      for (const s of [...soll].sort((a, b) => b.length - a.length)) { const N = norm(s); let k = B.indexOf(N); if (k < 0) for (let q = 0; q <= B.length - N.length; q++) if (nah(B.slice(q, q + N.length), N) <= N.length * .15) { k = q; break; } if (k >= 0) B = B.slice(0, k) + '|' + B.slice(k + N.length); else fehlt.push(s); }
      const erlaubt = B.split('|').filter(x => x.length > 1 && x !== '45130essen');      // Absender mit gleicher PLZ: gewollt
      const K = G[f.n] = G[f.n] || { soll: 0, ok: 0, zuViel: 0, guete: 1 }; K.soll += soll.length; K.ok += soll.length - fehlt.length; K.zuViel += erlaubt.length; K.guete = Math.min(K.guete, r.guete); gesamt += soll.length; alt += soll.length - fehlt.length; zuViel += erlaubt.length; zeit += r.ms; n++;
      if (fehlt.length || erlaubt.length) console.log(`Brief ${i + 1}, ${schrift}, ${f.n} (Güte ${r.guete.toFixed(2)}): fehlt [${fehlt.join(' | ')}] zu viel [${erlaubt.join(' | ')}]` + (process.argv[4] ? '\n   ' + r.schwarz.join('\n   ') : ''));
    }
  }
  console.log('\nErgebnis (richtig geschwärzte Stellen):'); for (const k in G) console.log(`  ${k.padEnd(18)} ${G[k].ok}/${G[k].soll} = ${(100 * G[k].ok / G[k].soll).toFixed(1)} %   zu viel: ${G[k].zuViel}   schlechteste Lesbarkeit ${G[k].guete.toFixed(2)}`);
  console.log(`  GESAMT ${alt}/${gesamt} = ${(100 * alt / gesamt).toFixed(1)} %, zu viel: ${zuViel}, im Schnitt ${(zeit / n / 1000).toFixed(1)} s pro Foto`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
