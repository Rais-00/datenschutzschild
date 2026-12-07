/* DatenSchutzSchild – Selbsttest. Liest Demo-Briefe und prüft das Ergebnis.
   Mit ?auto=1 startet er sofort, mit ?ci=1 meldet er das Ergebnis an den Test-Server (nur dieselbe Adresse). */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const q = new URLSearchParams(location.search);
const ME = { vorname: 'Max', nachname: 'Mustermann', strasse: 'Musterstraße 12', plz: '45130', ort: 'Essen', geb: '07.01.1986', gebort: '', nummern: '' };
const S = { einfach: false, streng: false, detektiv: true, absender: true, pruefer: false, adressfeld: true, namen: true, adresse: true, iban: true, nummern: true, lang: true, kontakt: true, geburt: true, ausweis: true, datum: false, eigen: true, ortZeigen: false, kennz: false };
const FAELLE = [
  { datei: 'test/foto-tisch.jpg', name: 'Foto auf dunklem Tisch, schräg', art: 'A' },
  { datei: 'test/foto-schief.jpg', name: 'Foto ohne Rand, 3° schief', art: 'A' },
  { datei: 'test/text.pdf', name: 'PDF mit Text', art: 'A' },
  { datei: 'test/scan.pdf', name: 'Scan-PDF (2 Seiten)', art: 'A' },
  { datei: 'test/text.pdf', name: 'PDF ohne „Meine Daten“', art: 'A', ohneMe: true },
  { datei: 'test/mahnung.pdf', name: 'Mahnung (PDF): Absender und Nummern lesbar', art: 'B' },
  { datei: 'test/foto-mahnung.jpg', name: 'Mahnung (Foto): Absender und Nummern lesbar', art: 'B' }
];
// SCHWARZ: Wort -> wie oft es mindestens gefunden werden muss (und schwarz sein muss)
// SICHTBAR: darf nie schwarz sein (Absender, Firmen, Kunden- und Aktenzeichen)
const ERWARTUNG = {
  A: { SCHWARZ: { 'mustermann': 2, 'musterstraße': 2, '45130': 2, 'de89': 1, '07.01.1986': 1, 'max.mustermann@example.com': 1 },
       SICHTBAR: ['jahresabrechnung', 'grüßen', 'kundenservice', '99887766', '4711', 'erika', 'hafenweg'] },
  B: { SCHWARZ: { 'mustermann': 2, 'musterstraße': 1, '45130': 1 },
       SICHTBAR: ['zahlungserinnerung', 'grüßen', 'schulz', 'jonas', 'stadtwerke', 'beispielbank', 'de12', 'm-2026-0912', '2026/48151', '551', '88412', 'lindenallee', 'becker', 'forderungsmanagement'] }
};
const sauber = t => String(t).toLowerCase().replace(/^[^\p{L}\d]+|[,.;:]+$/gu, '');

function zeile(name, ok, info) {
  const z = document.createElement('div'); z.className = 'zeile';
  const sy = document.createElement('span'); sy.className = 'symbol ' + (ok === null ? 'orange' : ok ? 'gruen' : 'rot'); sy.textContent = ok === null ? '…' : ok ? '✓' : '✗';
  if (ok === false) sy.style.background = '#ff3b30';
  const t = document.createElement('span'); t.className = 'text'; const b = document.createElement('b'); b.textContent = name; const s = document.createElement('small'); s.textContent = info || ''; t.append(b, s);
  z.append(sy, t); $('#liste').appendChild(z); return { sy, s };
}
function pruefeSeite(s) {
  const { SCHWARZ, SICHTBAR } = ERWARTUNG[s.__art || 'A'];
  const R = Regeln.rectsOf(s); const fehler = [];
  const drin = w => { const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2; return R.some(r => cx >= r[0] && cx <= r[2] && cy >= r[1] && cy <= r[3]); };
  const zaehl = {};
  for (const w of s.words) {
    const t = sauber(w.t);
    if (SCHWARZ[t] !== undefined) { zaehl[t] = (zaehl[t] || 0) + 1; if (!drin(w)) fehler.push('sichtbar: ' + t); }
    if (SICHTBAR.includes(t) && drin(w)) fehler.push('zu viel geschwärzt: ' + t);
  }
  for (const [t, n] of Object.entries(SCHWARZ)) if ((zaehl[t] || 0) < n) fehler.push('nicht gelesen: ' + t + ' (' + (zaehl[t] || 0) + '/' + n + ')');
  const flaeche = s.w * s.h;
  for (const r of R) if ((r[2] - r[0]) * (r[3] - r[1]) > flaeche * 0.2) fehler.push('Riesen-Kasten');
  if (s.warn) fehler.push('Warnung: ' + s.warn);
  return fehler;
}

async function lauf() {
  $('#btnStart').disabled = true; $('#liste').innerHTML = '';
  const t0 = performance.now(); const ergebnis = { ok: true, faelle: [], ua: navigator.userAgent };
  const einst = { S, ME, LIST: [] };
  const alle = [];
  try {
    $('#statusText').textContent = 'Leseprogramm startet …';
    const z0 = zeile('Leseprogramm starten', null);
    const ts = performance.now(); await Kern.LESER.start();
    z0.sy.textContent = '✓'; z0.sy.className = 'symbol gruen'; z0.s.textContent = Math.round(performance.now() - ts) + ' ms';
    for (const f of FAELLE) {
      const z = zeile(f.name, null, 'läuft …'); $('#statusText').textContent = f.name;
      const tf = performance.now(); let fehler = [], seiten = []; const ein = f.ohneMe ? { S, ME: null, LIST: [] } : einst;
      try {
        const blob = await (await fetch(f.datei, { cache: 'no-store' })).blob();
        let quellen;
        if (/\.pdf$/.test(f.datei)) { const doc = await Kern.pdfOeffnen(new File([blob], 'x.pdf')); quellen = []; for (let i = 1; i <= doc.numPages; i++) quellen.push({ art: 'pdf', pdf: doc, nr: i }); }
        else quellen = [{ art: 'foto', blob }];
        for (const qu of quellen) { const sp = await Kern.seiteVerarbeiten(qu, ein); sp.__art = f.art; seiten.push(sp); }
        alle.push(...seiten);
        Kern.alleNeuPruefen(seiten, ein);
        seiten.forEach((s, i) => pruefeSeite(s).forEach(x => fehler.push((seiten.length > 1 ? 'S' + (i + 1) + ' ' : '') + x)));
      } catch (e) { fehler.push('Absturz: ' + (e && e.message)); }
      const ok = !fehler.length; if (!ok) ergebnis.ok = false;
      const ms = Math.round(performance.now() - tf);
      z.sy.textContent = ok ? '✓' : '✗'; z.sy.className = 'symbol ' + (ok ? 'gruen' : ''); if (!ok) z.sy.style.background = '#ff3b30';
      z.s.textContent = (ok ? 'alles geschwärzt' : fehler.slice(0, 4).join(' · ')) + ' · ' + (ms / 1000).toFixed(1) + ' s' + (seiten[0] ? ' · ' + seiten[0].info : '');
      ergebnis.faelle.push({ name: f.name, ok, fehler, ms, info: seiten.map(s => s.info + ' / ' + s.words.length + ' Wörter') });
    }
    // Namens-KI über alles
    const zk = zeile('Namens-KI', null, 'läuft …'); const tk = performance.now();
    try { await Kern.kiMarkieren(alle, einst); const n = alle.reduce((a, s) => a + (s.ramp ? s.ramp.length : 0), 0); const fe = []; alle.forEach((s, i) => pruefeSeite(s).forEach(x => fe.push('S' + (i + 1) + ' ' + x)));
      const ok = n > 0 && !fe.length; if (!ok) ergebnis.ok = false; zk.sy.textContent = ok ? '✓' : '✗'; zk.sy.className = 'symbol ' + (ok ? 'gruen' : ''); if (!ok) zk.sy.style.background = '#ff3b30';
      zk.s.textContent = n + ' Funde · ' + ((performance.now() - tk) / 1000).toFixed(1) + ' s' + (fe.length ? ' · ' + fe.slice(0, 3).join(' · ') : '');
      ergebnis.faelle.push({ name: 'Namens-KI', ok, fehler: fe, funde: n });
    } catch (e) { ergebnis.ok = false; zk.sy.textContent = '✗'; zk.sy.style.background = '#ff3b30'; zk.s.textContent = 'Absturz: ' + e.message; ergebnis.faelle.push({ name: 'Namens-KI', ok: false, fehler: ['Absturz: ' + e.message] }); }
    // PDF bauen
    const zp = zeile('Geschwärzte PDF bauen', null, 'läuft …');
    try { const b = await Kern.pdfBauen(alle); const ok = b.size > 10000; if (!ok) ergebnis.ok = false; zp.sy.textContent = ok ? '✓' : '✗'; zp.sy.className = 'symbol ' + (ok ? 'gruen' : ''); zp.s.textContent = alle.length + ' Seiten · ' + (b.size / 1048576).toFixed(1) + ' MB'; ergebnis.faelle.push({ name: 'PDF bauen', ok, groesse: b.size }); }
    catch (e) { ergebnis.ok = false; zp.sy.textContent = '✗'; zp.sy.style.background = '#ff3b30'; zp.s.textContent = 'Absturz: ' + e.message; ergebnis.faelle.push({ name: 'PDF bauen', ok: false, fehler: [e.message] }); }
  } catch (e) { ergebnis.ok = false; ergebnis.absturz = String(e && e.message); }
  ergebnis.sekunden = Math.round((performance.now() - t0) / 100) / 10; ergebnis.log = Kern.LOG.slice();
  $('#logText').textContent = (Kern.LOG.join('\n') || 'Keine Fehler.') + '\n\n' + navigator.userAgent;
  const st = $('#status'); st.className = 'status ' + (ergebnis.ok ? 'ok' : 'fehler');
  $('#statusText').textContent = ergebnis.ok ? 'Alles bestanden ✓ (' + ergebnis.sekunden + ' s)' : 'Nicht bestanden – siehe rote Zeilen';
  $('#btnStart').disabled = false;
  window.__ergebnis = ergebnis;
  if (q.get('ci')) { try { await fetch('__ergebnis', { method: 'POST', body: JSON.stringify(ergebnis) }); } catch (e) { } }
}
$('#btnStart').onclick = lauf;
$('#statusText').textContent = 'Bereit. Dauert etwa 1–3 Minuten.';
if (q.get('auto') || q.get('ci')) setTimeout(lauf, 300);
})();
