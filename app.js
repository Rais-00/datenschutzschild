/* DatenSchutzSchild – Bedienung (Start, Kamera, Prüfen, Ergebnis). Alles auf dem Gerät. */
(function () {
'use strict';
const VERSION = '1.0';
const $ = s => document.querySelector(s);
const MAX_SEITEN = 100;

// ---------- Gespeicherte Einstellungen (nur auf diesem Gerät) ----------
const lade = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const speichere = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const GRUND = { einfach: false, streng: false, detektiv: true, absender: true, pruefer: false, adressfeld: true, namen: true, adresse: true, iban: true, nummern: true, lang: true, kontakt: true, geburt: true, ausweis: true, datum: false, eigen: true, ortZeigen: false, ki: true };
const S = Object.assign({}, GRUND, lade('dss2-einst', {}));
let ME = lade('dss2-me', null);
let LIST = lade('dss2-liste', []);
const einst = () => ({ S, ME, LIST });

const SCHALTER = [
  ['ki', 'Namens-KI', 'Findet fremde Namen besser (lädt 15 MB)'],
  ['absender', 'Absender lesbar lassen', 'Firma, Amt, Ansprechpartner, deren Adresse'],
  ['adressfeld', 'Adressfeld ganz schwärzen', 'Empfänger-Anschrift oben links'],
  ['ortZeigen', 'Ort lesbar lassen', 'Nur Straße und PLZ schwärzen'],
  ['datum', 'Alle Datumsangaben schwärzen', ''],
  ['streng', 'Streng', 'Auch alles schwärzen, was die KI verdächtig findet']
];

// ---------- Zustand ----------
let seiten = [];          // fertige Seiten
let akt = 0;              // aktuelle Seite in „Prüfen“
let arbeitet = false;

// ---------- Kleine Helfer ----------
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3800); }
function zeige(id) { ['start', 'kamera', 'pruefen', 'ergebnis'].forEach(x => $('#' + x).hidden = x !== id); if (id !== 'pruefen') window.scrollTo(0, 0); if (id === 'pruefen') requestAnimationFrame(() => { einpassen(); zeichne(); }); }
function arbeit(an, titel, text, anteil) { $('#arbeit').hidden = !an; if (titel) $('#aTitel').textContent = titel; $('#aText').textContent = text || ''; $('#aBalken').style.width = Math.round((anteil || 0) * 100) + '%'; }
let wl = null;
async function wachAn() { try { wl = await navigator.wakeLock.request('screen'); } catch (e) { } }
function wachAus() { try { wl && wl.release(); } catch (e) { } wl = null; }
function status(klasse, text) { const s = $('#status'); s.className = 'status ' + klasse; $('#statusText').textContent = text; }
function logZeigen() { $('#logText').textContent = Kern.LOG.length ? Kern.LOG.join('\n') : 'Keine Fehler.'; }

// ---------- Start: Schalter und „Meine Daten“ ----------
function schalterBauen() {
  $('#einst').innerHTML = '';
  for (const [k, titel, info] of SCHALTER) {
    const l = document.createElement('label'); l.className = 'zeile schalter';
    const t = document.createElement('span'); t.className = 'text';
    const b = document.createElement('span'); b.textContent = titel; t.appendChild(b);
    if (info) { const sm = document.createElement('small'); sm.textContent = info; t.appendChild(sm); }
    const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!S[k]; i.dataset.k = k; i.setAttribute('role', 'switch');
    l.appendChild(t); l.appendChild(i); $('#einst').appendChild(l);
  }
}
$('#einst').addEventListener('change', e => {
  const k = e.target.dataset.k; if (!k) return;
  S[k] = e.target.checked; if (k === 'ki') S.detektiv = S.ki;
  speichere('dss2-einst', S);
  if (seiten.length) { Kern.alleNeuPruefen(seiten, einst()); }
});
function meZeigen() {
  const m = ME || {}; const nm = [m.vorname, m.nachname].filter(Boolean).join(' ');
  $('#meName').textContent = nm || 'Noch nicht eingetragen';
  const n = Object.values(m).filter(v => String(v || '').trim()).length + LIST.length;
  $('#meInfo').textContent = n ? n + ' Angaben, nur auf diesem Gerät' : 'Name, Adresse, Geburtsdatum, Nummern';
}
const FELD = { vorname: 'meV', nachname: 'meN', strasse: 'meS', plz: 'meP', ort: 'meO', geb: 'meG', gebort: 'meB', nummern: 'meZ' };
$('#btnMe').onclick = () => { const m = ME || {}; for (const k in FELD) $('#' + FELD[k]).value = m[k] || ''; $('#meL').value = LIST.join('\n'); $('#meBlatt').hidden = false; };
$('#meAbbrechen').onclick = () => { $('#meBlatt').hidden = true; };
$('#meG').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, ''); if (/^\d{8}$/.test(v)) e.target.value = v.slice(0, 2) + '.' + v.slice(2, 4) + '.' + v.slice(4); });
$('#meSichern').onclick = () => {
  const m = {}; for (const k in FELD) m[k] = $('#' + FELD[k]).value.trim();
  ME = Object.values(m).some(Boolean) ? m : null; speichere('dss2-me', ME);
  LIST = $('#meL').value.split('\n').map(x => x.trim()).filter(Boolean); speichere('dss2-liste', LIST);
  $('#meBlatt').hidden = true; meZeigen();
  if (seiten.length) Kern.alleNeuPruefen(seiten, einst());
  toast('Gespeichert – nur auf diesem Gerät.');
};
$('#btnAllesLoeschen').onclick = () => {
  if (!confirm('„Meine Daten“ und alle Einstellungen von diesem Gerät löschen?')) return;
  try { ['dss2-me', 'dss2-liste', 'dss2-einst', 'dss2-auto'].forEach(k => localStorage.removeItem(k)); } catch (e) { }
  ME = null; LIST = []; Object.assign(S, GRUND); schalterBauen(); meZeigen(); toast('Gelöscht.');
};
$('#btnLog').onclick = async () => { const t = 'DatenSchutzSchild ' + VERSION + ' · ' + navigator.userAgent + '\n' + (Kern.LOG.join('\n') || 'Keine Fehler.'); try { await navigator.clipboard.writeText(t); toast('Kopiert.'); } catch (e) { toast('Kopieren ging nicht – bitte Screenshot machen.'); } };
document.querySelector('details.klapp').addEventListener('toggle', logZeigen);

function wartetZeigen() { const n = seiten.length; $('#wartet').hidden = !n; $('#wartetText').textContent = n === 1 ? '1 Seite wartet auf Prüfung.' : n + ' Seiten warten auf Prüfung.'; }
$('#btnZurPruefung').onclick = () => { if (seiten.length) { zeige('pruefen'); seiteZeigen(); } };

// ---------- Dateien öffnen ----------
$('#inPdf').addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  const q = [];
  for (const f of files) {
    if (/^image\//.test(f.type)) { q.push({ art: 'foto', blob: f, name: f.name }); continue; }
    try {
      arbeit(true, 'PDF wird geöffnet', f.name || '', 0);
      const doc = await Kern.pdfOeffnen(f);
      for (let i = 1; i <= doc.numPages; i++) q.push({ art: 'pdf', pdf: doc, nr: i, name: f.name });
    } catch (err) {
      Kern.log('PDF öffnen: ' + (err && (err.name + ' ' + err.message)));
      arbeit(false);
      toast(err && err.name === 'PasswordException' ? 'Diese PDF hat ein Passwort und kann nicht geöffnet werden.' : 'Diese PDF lässt sich nicht öffnen.');
    }
  }
  if (q.length) verarbeiten(q); else arbeit(false);
});
$('#inFoto').addEventListener('change', e => {
  const files = [...e.target.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || '')); e.target.value = '';
  if (files.length) verarbeiten(files.map(f => ({ art: 'foto', blob: f, name: f.name })));
});
$('#inKamera').addEventListener('change', e => {
  const files = [...e.target.files]; e.target.value = '';
  if (files.length) verarbeiten(files.map(f => ({ art: 'foto', blob: f, name: 'Kamera' })));
});

// ---------- Verarbeiten ----------
async function verarbeiten(quellen) {
  if (arbeitet) { toast('Einen Moment – es wird noch gelesen.'); return; }
  const platz = MAX_SEITEN - seiten.length;
  if (quellen.length > platz) { toast('Höchstens ' + MAX_SEITEN + ' Seiten auf einmal – der Rest wurde weggelassen.'); quellen = quellen.slice(0, Math.max(0, platz)); }
  if (!quellen.length) return;
  arbeitet = true; wachAn();
  const erste = seiten.length; let fehler = 0;
  try {
    for (let i = 0; i < quellen.length; i++) {
      arbeit(true, 'Seite ' + (i + 1) + ' von ' + quellen.length, 'Text wird erkannt …', i / quellen.length);
      try { seiten.push(await Kern.seiteVerarbeiten(quellen[i], einst())); }
      catch (e) { fehler++; Kern.log('Seite ' + (i + 1) + ': ' + (e && e.message)); }
      quellen[i] = null;
    }
    const neu = seiten.slice(erste);
    if (S.ki && neu.some(s => s.words.length)) {
      arbeit(true, 'Namens-KI prüft', 'Sucht Namen und Nummern …', 0.95);
      try { await Kern.kiMarkieren(seiten, einst(), (i, n) => arbeit(true, 'Namens-KI prüft', 'Seite ' + (i + 1) + ' von ' + n, 0.95)); }
      catch (e) { Kern.log('KI: ' + (e && e.message)); toast('Die Namens-KI war nicht verfügbar – die Regeln haben trotzdem geschwärzt.'); Kern.alleNeuPruefen(seiten, einst()); }
    } else Kern.alleNeuPruefen(seiten, einst());
  } finally { arbeit(false); wachAus(); arbeitet = false; }
  if (fehler) toast(fehler === 1 ? 'Eine Seite konnte nicht gelesen werden.' : fehler + ' Seiten konnten nicht gelesen werden.');
  if (!seiten.length) { zeige('start'); return; }
  akt = Math.min(erste, seiten.length - 1);
  zeige('pruefen'); seiteZeigen();
}

// ---------- Kamera mit Auto-Aufnahme ----------
let strom = null, kamQuellen = [], autoAn = lade('dss2-auto', true), autoT = null, autoVerlauf = [], autoZuletzt = null, autoBusy = false, autoWeg = 0, autoZeit = 0;
$('#btnScan').onclick = () => { if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) kameraAuf(); else $('#inKamera').click(); };
async function kameraAuf() {
  kamQuellen = []; $('#camLetzte').innerHTML = ''; $('#camFertig').hidden = true; $('#camTipp').textContent = 'Kamera startet …';
  zeige('kamera');
  try {
    strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    const v = $('#vid'); v.srcObject = strom; await v.play().catch(() => { });
    $('#camTipp').textContent = 'Blatt auf einen dunklen Tisch legen, ganz ins Bild';
    autoKnopf(); autoVerlauf = []; autoZuletzt = null; clearInterval(autoT); autoT = setInterval(autoTick, 220);
  } catch (e) {
    Kern.log('Kamera: ' + (e && (e.name + ' ' + e.message)));
    kameraZu(); zeige('start'); toast('Die Kamera wurde nicht erlaubt. Ich öffne die normale Kamera.'); $('#inKamera').click();
  }
}
function kameraZu() { clearInterval(autoT); autoT = null; if (strom) strom.getTracks().forEach(t => t.stop()); strom = null; $('#vid').srcObject = null; rahmen(null, 0); }
$('#camX').onclick = () => { kameraZu(); kamQuellen = []; zeige(seiten.length ? 'pruefen' : 'start'); if (seiten.length) seiteZeigen(); else wartetZeigen(); };
$('#camFertig').onclick = () => { kameraZu(); const q = kamQuellen; kamQuellen = []; zeige('start'); verarbeiten(q); };
function autoKnopf() { $('#camAuto').textContent = autoAn ? 'Auto: an' : 'Auto: aus'; }
$('#camAuto').onclick = () => { autoAn = !autoAn; speichere('dss2-auto', autoAn); autoKnopf(); autoVerlauf = []; if (!autoAn) rahmen(null, 0); };
function rahmen(q, anteil) {
  const v = $('#vid'), o = $('#camOv'); const r = v.getBoundingClientRect(); o.width = r.width; o.height = r.height;
  const x = o.getContext('2d'); x.clearRect(0, 0, o.width, o.height); if (!q || !v.videoWidth) return;
  const sc = Math.max(r.width / v.videoWidth, r.height / v.videoHeight), ox = (r.width - v.videoWidth * sc) / 2, oy = (r.height - v.videoHeight * sc) / 2;
  x.beginPath(); q.forEach(([a, b], i) => { const X = ox + a * sc, Y = oy + b * sc; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath();
  x.fillStyle = anteil >= 1 ? 'rgba(52,199,89,.28)' : 'rgba(0,122,255,.18)'; x.fill(); x.lineWidth = 4; x.strokeStyle = anteil >= 1 ? '#34c759' : '#0a84ff'; x.stroke();
  if (anteil > 0 && anteil < 1) { x.beginPath(); x.arc(r.width / 2, r.height / 2, 30, -Math.PI / 2, -Math.PI / 2 + anteil * 2 * Math.PI); x.lineWidth = 7; x.strokeStyle = '#fff'; x.stroke(); }
}
function kleinGrau(v, L) { const sc = L / Math.max(v.videoWidth, v.videoHeight); const w = Math.max(8, Math.round(v.videoWidth * sc)), h = Math.max(8, Math.round(v.videoHeight * sc)); const c = Kern.leinwand(w, h); const x = Kern.ctx2d(c); x.drawImage(v, 0, 0, w, h); const g = Bild.toGray(x.getImageData(0, 0, w, h).data, w * h); Kern.frei(c); return { g, w, h, sc }; }
function schaerfe(g, w, h) { let s = 0, n = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = y * w + x; const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; s += l * l; n++; } return s / Math.max(1, n); }
function autoTick() {
  const v = $('#vid'); if (!autoAn || autoBusy || !v.videoWidth || $('#kamera').hidden) return;
  let q = null, sh = 0, mini = null;
  try { const a = kleinGrau(v, 480); const f = Bild.findQuad(a.g, a.w, a.h); sh = schaerfe(a.g, a.w, a.h); if (f) q = f.pts.map(([x, y]) => [x / a.sc, y / a.sc]); mini = kleinGrau(v, 40); } catch (e) { return; }
  const jetzt = Date.now();
  if (!q) { autoVerlauf = []; autoWeg++; if (autoWeg >= 2) autoZuletzt = null; rahmen(null, 0); $('#camTipp').textContent = kamQuellen.length ? 'Nächstes Blatt hinlegen – oder „Fertig“' : 'Halte das Handy über das Blatt – ganz ins Bild'; return; }
  autoWeg = 0;
  if (autoZuletzt && mini && mini.g.length === autoZuletzt.length) {
    let d = 0; for (let i = 0; i < mini.g.length; i++) d += Math.abs(mini.g[i] - autoZuletzt[i]); d /= mini.g.length;
    if (d < (jetzt - autoZeit > 4000 ? 7 : 14)) { rahmen(q, 0); $('#camTipp').textContent = 'Aufgenommen ✓ – nächstes Blatt hinlegen'; autoVerlauf = []; return; }
    autoZuletzt = null;
  }
  const diag = Math.hypot(v.videoWidth, v.videoHeight); const vor = autoVerlauf[autoVerlauf.length - 1];
  const ruhig = vor && q.every((p, i) => Math.hypot(p[0] - vor.q[i][0], p[1] - vor.q[i][1]) < diag * 0.012);
  if (!ruhig) autoVerlauf = []; autoVerlauf.push({ q, t: jetzt, sh });
  const anteil = Math.min(1, (jetzt - autoVerlauf[0].t) / 1100); const maxSh = Math.max(...autoVerlauf.map(h => h.sh));
  $('#camTipp').textContent = anteil < 1 ? 'Gefunden – Handy ruhig halten …' : 'Aufnahme …'; rahmen(q, anteil);
  if (anteil >= 1 && sh >= maxSh * 0.7 && autoVerlauf.length >= 4) { autoBusy = true; autoVerlauf = []; aufnehmen().then(() => { autoZuletzt = kleinGrau(v, 40).g; autoZeit = Date.now(); }).finally(() => { autoBusy = false; }); }
}
$('#ausloeser').onclick = () => aufnehmen();
async function aufnehmen() {
  const v = $('#vid'); if (!v.videoWidth) { toast('Kamera ist noch nicht bereit.'); return; }
  if (seiten.length + kamQuellen.length >= MAX_SEITEN) { toast('Höchstens ' + MAX_SEITEN + ' Seiten.'); return; }
  const b = $('#blitz'); b.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove('an')));
  const sc = Math.min(1, 3000 / Math.max(v.videoWidth, v.videoHeight));
  const c = Kern.leinwand(v.videoWidth * sc, v.videoHeight * sc); Kern.ctx2d(c).drawImage(v, 0, 0, c.width, c.height);
  const blob = await Kern.alsJpeg(c, 0.92);
  const t = Kern.leinwand(44 * 3, 58 * 3); const tx = Kern.ctx2d(t); const f = Math.max(t.width / c.width, t.height / c.height); tx.drawImage(c, (t.width - c.width * f) / 2, (t.height - c.height * f) / 2, c.width * f, c.height * f);
  const tb = await Kern.alsJpeg(t, 0.7); Kern.frei(t); Kern.frei(c);
  kamQuellen.push({ art: 'foto', blob, name: 'Kamera' });
  const u = URL.createObjectURL(tb); const n = kamQuellen.length;
  $('#camLetzte').innerHTML = ''; const im = new Image(); im.alt = ''; im.src = u; const sp = document.createElement('span'); sp.textContent = n + (n === 1 ? ' Seite' : ' Seiten');
  $('#camLetzte').append(im, sp); $('#camFertig').hidden = false; $('#camTipp').textContent = 'Nächste Seite – oder „Fertig“';
  try { navigator.vibrate && navigator.vibrate(50); } catch (e) { }
}

// ---------- Prüfen: Anzeige mit Zoomen ----------
const cv = $('#cv'), cx = cv.getContext('2d');
let V = { s: 1, ox: 0, oy: 0 }, BILD = null, BILDurl = null, modus = 'wort', vorschau = false;
function seite() { return seiten[akt]; }
function passend() { const s = seite(); if (!s) return 1; return Math.min(cv.clientWidth / s.w, cv.clientHeight / s.h); }
function einpassen() { const s = seite(); if (!s) return; V.s = passend(); V.ox = (s.w - cv.clientWidth / V.s) / 2; V.oy = (s.h - cv.clientHeight / V.s) / 2; }
function begrenzen() {
  const s = seite(); if (!s) return; const vw = cv.clientWidth / V.s, vh = cv.clientHeight / V.s;
  V.ox = s.w <= vw ? (s.w - vw) / 2 : Math.max(0, Math.min(s.w - vw, V.ox));
  V.oy = s.h <= vh ? (s.h - vh) / 2 : Math.max(0, Math.min(s.h - vh, V.oy));
}
let zq = 0; function zeichne() { if (!zq) zq = requestAnimationFrame(() => { zq = 0; malen(); }); }
function malen() {
  const s = seite(); const d = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = getComputedStyle(document.body).getPropertyValue('--hg') || '#f2f2f7'; cx.fillRect(0, 0, w, h);
  if (!s || !BILD) return;
  begrenzen(); const k = d * V.s; cx.setTransform(k, 0, 0, k, -V.ox * k, -V.oy * k);
  cx.imageSmoothingQuality = 'high'; cx.drawImage(BILD, 0, 0, s.w, s.h);
  const lw = 1 / V.s; cx.setLineDash([]);
  if (vorschau) { cx.fillStyle = '#000'; for (const r of Regeln.rectsOf(s)) cx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); return; }
  for (const wd of s.words) {
    const an = Regeln.isOn(wd); const hh = wd.y1 - wd.y0;
    if (!an && wd.keep) { cx.strokeStyle = 'rgba(22,163,74,.85)'; cx.lineWidth = 1.2 * lw; cx.setLineDash([3 * lw, 3 * lw]); cx.strokeRect(wd.x0 - hh * 0.2, wd.y0 - hh * 0.1, wd.x1 - wd.x0 + hh * 0.4, hh * 1.2); cx.setLineDash([]); continue; }
    if (!an && !wd.cats.length) continue;
    const px = hh * 0.3, py = hh * 0.12, x = wd.x0 - px, y = wd.y0 - py, W = wd.x1 - wd.x0 + 2 * px, H = hh + 2 * py;
    if (an) { cx.fillStyle = 'rgba(0,0,0,.72)'; cx.fillRect(x, y, W, H); }
    else { cx.strokeStyle = 'rgba(0,122,255,.9)'; cx.lineWidth = 1.5 * lw; cx.setLineDash([4 * lw, 3 * lw]); cx.strokeRect(x, y, W, H); cx.setLineDash([]); }
  }
  for (const wd of Kern.verdaechtig(s)) { const hh = wd.y1 - wd.y0; cx.strokeStyle = '#ff3b30'; cx.lineWidth = 2.5 * lw; cx.setLineDash([6 * lw, 4 * lw]); cx.strokeRect(wd.x0 - hh * 0.3, wd.y0 - hh * 0.15, wd.x1 - wd.x0 + hh * 0.6, hh * 1.3); cx.setLineDash([]); }
  if (s.auto) { const a = s.auto; cx.fillStyle = 'rgba(0,0,0,.78)'; cx.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0); }
  for (const m of s.manual) { cx.fillStyle = 'rgba(0,0,0,.78)'; cx.fillRect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0); }
  if (zug && zug.x1 !== undefined) { const x = Math.min(zug.x, zug.x1), y = Math.min(zug.y, zug.y1); cx.fillStyle = 'rgba(0,122,255,.25)'; cx.fillRect(x, y, Math.abs(zug.x1 - zug.x), Math.abs(zug.y1 - zug.y)); cx.strokeStyle = '#007aff'; cx.lineWidth = 2 * lw; cx.strokeRect(x, y, Math.abs(zug.x1 - zug.x), Math.abs(zug.y1 - zug.y)); }
}
function seiteZeigen() {
  const s = seite(); if (!s) return;
  $('#pTitel').textContent = 'Seite ' + (akt + 1) + ' von ' + seiten.length;
  $('#btnVor').disabled = akt === 0; $('#btnNach').disabled = akt >= seiten.length - 1;
  hinweiseZeigen(); streifenZeigen(); zaehlerZeigen();
  einpassen();
  if (BILDurl !== s.url) { BILD = null; BILDurl = s.url; const im = new Image(); im.onload = () => { if (BILDurl === s.url) { BILD = im; zeichne(); } }; im.src = s.url; }
  zeichne();
}
function hinweiseZeigen() {
  const s = seite(); const h = $('#hinweise'); h.innerHTML = '';
  const add = (t, k) => { const d = document.createElement('div'); d.className = 'hinweis ' + (k || ''); d.textContent = t; h.appendChild(d); };
  const n = Kern.verdaechtig(s).length;
  if (n) add('Namens-KI: ' + n + ' Stelle' + (n > 1 ? 'n' : '') + ' bitte ansehen (rot gestrichelt). Antippen = schwärzen.', 'rot');
  if (s.warn) add(s.warn, 'rot');
  (s.hinweise || []).forEach(t => add(t));
  if (s.isID) add('Ausweis erkannt: Zieh mit „Kasten“ einen Kasten über Foto und Unterschrift.');
}
function zaehlerZeigen() { const s = seite(); const n = Regeln.rectsOf(s).length; const g = seiten.reduce((a, x) => a + Regeln.rectsOf(x).length, 0); $('#zaehler').textContent = n + ' geschwärzte Stelle' + (n === 1 ? '' : 'n') + ' hier · ' + g + ' gesamt'; }
function streifenZeigen() {
  const st = $('#streifen'); st.innerHTML = '';
  seiten.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.className = (i === akt ? 'akt' : '') + ((s.warn || Kern.verdaechtig(s).length) ? ' warn' : ''); b.setAttribute('aria-label', 'Seite ' + (i + 1));
    const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.src = s.url; const t = document.createElement('i'); t.textContent = i + 1; b.append(im, t); st.appendChild(b);
  });
  const a = st.querySelector('.akt'); if (a) a.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function geaendert() { zaehlerZeigen(); hinweiseZeigen(); const b = $('#streifen').children[akt]; if (b) b.classList.toggle('warn', !!(seite().warn || Kern.verdaechtig(seite()).length)); zeichne(); }
$('#streifen').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { akt = +b.dataset.i; seiteZeigen(); } });
$('#btnVor').onclick = () => { if (akt > 0) { akt--; seiteZeigen(); } };
$('#btnNach').onclick = () => { if (akt < seiten.length - 1) { akt++; seiteZeigen(); } };
function setzeModus(m) { modus = m; $('#mWort').classList.toggle('an', m === 'wort'); $('#mKasten').classList.toggle('an', m === 'kasten'); toast(m === 'wort' ? 'Wort antippen = schwärzen oder freigeben' : 'Mit einem Finger einen Kasten ziehen. Kasten antippen = löschen'); }
$('#mWort').onclick = () => setzeModus('wort'); $('#mKasten').onclick = () => setzeModus('kasten');
$('#btnVorschau').onclick = () => { vorschau = !vorschau; $('#btnVorschau').classList.toggle('an', vorschau); zeichne(); };
$('#btnPlus').onclick = () => { zeige('start'); wartetZeigen(); toast('Neue Seiten werden hinten angehängt.'); };
$('#btnAbbrechen').onclick = () => { if (confirm('Alle Seiten verwerfen? Nichts wird gespeichert.')) neuesDokument(); };
window.addEventListener('resize', () => { if (!$('#pruefen').hidden) { einpassen(); zeichne(); } });

// Finger: tippen, ziehen, zwei Finger zoomen
const finger = new Map(); let geste = null, zug = null, letzterTipp = 0;
const ort = e => { const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; return { mx, my, x: V.ox + mx / V.s, y: V.oy + my / V.s }; };
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  if (e.isPrimary) { finger.clear(); geste = null; zug = null; }
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (finger.size >= 2) { zug = null; const [a, b] = [...finger.values()]; const r = cv.getBoundingClientRect(); geste = { zwei: true, d: Math.max(40, Math.hypot(a.x - b.x, a.y - b.y)), s: V.s, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, ox: V.ox, oy: V.oy }; return; }
  const o = ort(e); geste = { zwei: false, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, bewegt: false, o };
  if (modus === 'kasten' && !vorschau) zug = { x: o.x, y: o.y };
});
cv.addEventListener('pointermove', e => {
  if (!finger.has(e.pointerId) || !geste) return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (geste.zwei && finger.size >= 2) {
    const [a, b] = [...finger.values()]; const r = cv.getBoundingClientRect(); const d = Math.max(40, Math.hypot(a.x - b.x, a.y - b.y));
    const ns = Math.max(passend(), Math.min(passend() * 8, geste.s * d / geste.d)); const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    const ix = geste.ox + geste.mx / geste.s, iy = geste.oy + geste.my / geste.s; V.s = ns; V.ox = ix - mx / ns; V.oy = iy - my / ns; zeichne(); return;
  }
  if (Math.hypot(e.clientX - geste.sx, e.clientY - geste.sy) > 8) geste.bewegt = true;
  if (zug) { const o = ort(e); zug.x1 = o.x; zug.y1 = o.y; zeichne(); return; }
  if (geste.bewegt) { V.ox -= (e.clientX - geste.lx) / V.s; V.oy -= (e.clientY - geste.ly) / V.s; geste.lx = e.clientX; geste.ly = e.clientY; zeichne(); }
});
function loslassen(e) {
  if (!finger.has(e.pointerId)) return; finger.delete(e.pointerId);
  if (!geste) return;
  if (geste.zwei) { if (finger.size === 0) geste = null; return; }
  const s = seite();
  if (zug) {
    if (zug.x1 !== undefined && Math.abs(zug.x1 - zug.x) > 6 && Math.abs(zug.y1 - zug.y) > 6) {
      s.manual.push({ x0: Math.max(0, Math.min(zug.x, zug.x1)), y0: Math.max(0, Math.min(zug.y, zug.y1)), x1: Math.min(s.w, Math.max(zug.x, zug.x1)), y1: Math.min(s.h, Math.max(zug.y, zug.y1)) });
      zug = null; geste = null; geaendert(); return;
    }
    zug = null;
  }
  if (!geste.bewegt && e.type === 'pointerup') {
    const jetzt = Date.now();
    if (jetzt - letzterTipp < 300) { letzterTipp = 0; const f = V.s > passend() * 1.3 ? passend() : passend() * 2.5; const o = geste.o; V.s = f; V.ox = o.x - o.mx / f; V.oy = o.y - o.my / f; zeichne(); geste = null; return; }
    letzterTipp = jetzt; antippen(geste.o.x, geste.o.y);
  }
  geste = null;
}
cv.addEventListener('pointerup', loslassen); cv.addEventListener('pointercancel', loslassen);
function antippen(x, y) {
  const s = seite(); if (!s || vorschau) return;
  for (let i = s.manual.length - 1; i >= 0; i--) if (Regeln.inBox(s.manual[i], x, y)) { s.manual.splice(i, 1); geaendert(); return; }
  if (modus === 'kasten') return;
  if (s.auto && Regeln.inBox(s.auto, x, y)) { if (confirm('Den Kasten über dem Adressfeld entfernen? Die Wörter darin kannst du danach einzeln schwärzen.')) { s.noAuto = true; Kern.alleNeuPruefen(seiten, einst()); geaendert(); } return; }
  let best = null, bd = 1e9;
  for (const w of s.words) { const h = w.y1 - w.y0, m = Math.max(4, h * 0.25); if (x >= w.x0 - m && x <= w.x1 + m && y >= w.y0 - m && y <= w.y1 + m) { const d = Math.abs((w.x0 + w.x1) / 2 - x) + Math.abs((w.y0 + w.y1) / 2 - y); if (d < bd) { bd = d; best = w; } } }
  if (best) { best.user = !Regeln.isOn(best); geaendert(); }
}

// ---------- Fertig: PDF bauen und teilen ----------
let ergebnis = null;
$('#btnFertig').onclick = async () => {
  if (!seiten.length) return;
  const offen = seiten.filter(s => Kern.verdaechtig(s).length).length;
  if (offen && !confirm('Auf ' + offen + ' Seite' + (offen > 1 ? 'n' : '') + ' hat die Namens-KI noch rot markierte Stellen.\nTrotzdem PDF erstellen?')) return;
  wachAn();
  try {
    const blob = await Kern.pdfBauen(seiten, (i, n) => arbeit(true, 'PDF wird erstellt', 'Seite ' + (i + 1) + ' von ' + n, i / n));
    const d = new Date(); const name = 'Dokument-geschwaerzt-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.pdf';
    ergebnis = { name, blob };
    $('#ergInfo').textContent = seiten.length + (seiten.length === 1 ? ' Seite' : ' Seiten') + ' · ' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' MB';
    zeige('ergebnis');
  } catch (e) { Kern.log('PDF bauen: ' + (e && e.message)); toast('Beim Erstellen ist etwas schiefgegangen. Versuch es mit weniger Seiten.'); }
  finally { arbeit(false); wachAus(); }
};
$('#btnTeilen').onclick = async () => {
  if (!ergebnis) return;
  const f = new File([ergebnis.blob], ergebnis.name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') return; Kern.log('Teilen: ' + e.message); } }
  const u = URL.createObjectURL(ergebnis.blob); const a = document.createElement('a'); a.href = u; a.download = ergebnis.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
};
$('#btnNochmal').onclick = () => { zeige('pruefen'); seiteZeigen(); };
$('#btnNeu').onclick = () => neuesDokument();
function neuesDokument() { seiten.forEach(s => { try { URL.revokeObjectURL(s.url); } catch (e) { } }); seiten = []; akt = 0; ergebnis = null; BILD = null; BILDurl = null; vorschau = false; $('#btnVorschau').classList.remove('an'); wartetZeigen(); zeige('start'); }

// ---------- Start ----------
schalterBauen(); meZeigen(); wartetZeigen();
$('#version').textContent = 'Version ' + VERSION;
setTimeout(() => {
  status('', 'Leseprogramm lädt … (beim ersten Mal ca. 20 MB, am besten im WLAN)');
  Kern.LESER.start().then(() => status('ok', 'Bereit – funktioniert auch im Flugmodus'))
    .catch(e => { Kern.log('Leseprogramm: ' + e.message); status('fehler', 'Leseprogramm lädt nicht – Internet prüfen und neu öffnen'); });
}, 300);
if (!ME && !LIST.length && !lade('dss2-me-spaeter', false)) setTimeout(() => { if (!$('#start').hidden && $('#meBlatt').hidden) { $('#btnMe').click(); speichere('dss2-me-spaeter', true); } }, 900);

// Offline-Speicher (Service Worker): neue Version erst übernehmen, wenn keine Seiten offen sind
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const hatteAlten = !!navigator.serviceWorker.controller;   // beim allerersten Öffnen nicht neu laden
  navigator.serviceWorker.register('sw.js').catch(e => Kern.log('Offline-Speicher: ' + e.message));
  let neuGeladen = !hatteAlten;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuGeladen) return; if (!seiten.length && !arbeitet) { neuGeladen = true; location.reload(); } else toast('Neue Version ist da – sie startet beim nächsten Öffnen.'); });
}
window.__dss = { seiten: () => seiten, verarbeiten, S, setzeMe: (m, l) => { ME = m; LIST = l || []; } };
})();
