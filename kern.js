/* DatenSchutzSchild – Kern: Seiten einlesen, lesen lassen, schwärzen, PDF bauen.
   Alles passiert auf dem Gerät. Es wird nichts gesendet (die Sicherheitsregel der Seite verbietet es zusätzlich). */
(function (G) {
'use strict';
const SEITE = 2200;          // längste Seite des Lese-Bilds in Pixeln (Wörter und Schwärzung in diesen Maßen)
const BILD = 3000;           // längste Seite des gespeicherten Seitenbilds (schärfer für Anzeige und PDF)
const QUELLE = 3400;         // Fotos werden höchstens so groß geladen
const NEUSTART = 6;          // Leseprogramm nach so vielen Seiten neu starten (gibt Speicher frei)
const HASH = {
  'modelle/lesen/det.onnx': '193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8',
  'modelle/lesen/rec.onnx': '9ef676d6ed3c88256a2d92c640c44f25b0c40947e111b14b8be8f594091563e6',
  'modelle/lesen/dict.txt': '2f3717bbd530b681b6db3be35cc485e8a41a932b9558b833986bf0894eb21f2d'
};

// ---------- Fehlerprotokoll (ohne Inhalte aus deinen Dokumenten) ----------
const LOG = [];
function log(t) { const z = new Date().toTimeString().slice(0, 8) + ' ' + String(t).slice(0, 300); LOG.push(z); if (LOG.length > 80) LOG.shift(); try { console.warn('[DSS] ' + z); } catch (e) { } }
G.addEventListener('error', e => log('Fehler: ' + (e.message || e.type) + (e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
G.addEventListener('unhandledrejection', e => log('Fehler: ' + ((e.reason && e.reason.message) || e.reason)));

const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const frei = c => { if (c) { c.width = 0; c.height = 0; } };      // iPhone: Leinwand-Speicher sofort zurückgeben
const ctx2d = c => { const x = c.getContext('2d', { willReadFrequently: true }); if (!x) throw new Error('Kein Bildspeicher mehr frei (Leinwand)'); return x; };
const alsJpeg = (c, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Bild konnte nicht gespeichert werden')), 'image/jpeg', q));
const bildLaden = blob => new Promise((res, rej) => { const u = URL.createObjectURL(blob); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Bild nicht lesbar')); }; i.src = u; });
const pause = () => new Promise(r => setTimeout(r, 0));

// ---------- Hintergrund-Helfer (Worker) ----------
function helfer(datei) {
  let w = null, bereit = null, n = 0; const offen = new Map();
  const neu = () => {
    w = new Worker(datei);
    w.onmessage = e => { const m = e.data; const p = offen.get(m.id); if (p && m.typ === 'stand') { p.stand && p.stand(m.text, m.anteil); return; } if (p) { offen.delete(m.id); m.typ === 'fehler' ? p.rej(new Error(m.text)) : p.res(m); } };
    w.onerror = e => { const t = 'Hintergrund-Helfer abgestürzt: ' + (e.message || datei); log(t); for (const p of offen.values()) p.rej(new Error(t)); offen.clear(); w = null; bereit = null; };
  };
  const frage = (m, transfer, zeit, stand) => new Promise((res, rej) => {
    if (!w) neu();
    const id = ++n; m.id = id; offen.set(id, { res, rej, stand });
    const t = setTimeout(() => { if (offen.has(id)) { offen.delete(id); rej(new Error('Zeitüberschreitung (' + datei + ')')); stopp(); } }, zeit || 180000);
    const fertig = p => (v => { clearTimeout(t); p(v); });
    const o = offen.get(id); o.res = fertig(o.res); o.rej = fertig(o.rej);
    w.postMessage(m, transfer || []);
  });
  const start = () => bereit || (bereit = frage({ typ: 'start', hashes: HASH }, [], 240000).catch(e => { bereit = null; throw e; }));
  const stopp = () => { if (w) { try { w.terminate(); } catch (e) { } } w = null; bereit = null; for (const p of offen.values()) p.rej(new Error('abgebrochen')); offen.clear(); };
  return { start, frage, stopp, aktiv: () => !!w };
}
const LESER = helfer('lese-worker.js');

// ---------- PDF-Bibliothek ----------
let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) pdfjsP = import(new URL('lib/pdfjs/pdf.min.mjs', location.href).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', location.href).href; return m; }).catch(e => { pdfjsP = null; throw e; });
  return pdfjsP;
}
async function pdfOeffnen(datei) {
  const lib = await pdfjs();
  const auftrag = lib.getDocument({
    data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false, enableXfa: false,
    wasmUrl: new URL('lib/pdfjs/wasm/', location.href).href,
    standardFontDataUrl: new URL('lib/pdfjs/standard_fonts/', location.href).href,
    cMapUrl: new URL('lib/pdfjs/cmaps/', location.href).href, cMapPacked: true
  });
  try { return await auftrag.promise; } catch (e) { try { await auftrag.destroy(); } catch (x) { } throw e; }      // sonst bliebe bei jeder kaputten PDF ein Helfer im Speicher
}
// ---------- Eine Quelle in ein Seitenbild verwandeln ----------
// Ergebnis: { c: Leinwand, foto }. Auch PDF-Seiten werden als Bild gelesen: Was man sieht, wird geprüft.
// (Die unsichtbare Textebene einer PDF kann lückenhaft sein, z. B. bei Formularen und Scans.)
async function quelleZuLeinwand(q) {
  if (q.art === 'pdf') {
    const pg = await q.pdf.getPage(q.nr);
    const v1 = pg.getViewport({ scale: 1 });
    const vp = pg.getViewport({ scale: Math.min(BILD / Math.max(v1.width, v1.height), 4) });
    const c = leinwand(vp.width, vp.height); const x = ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvas: c, canvasContext: x, viewport: vp }).promise;
    pg.cleanup();
    return { c, foto: false };
  }
  // Foto (Datei oder Kamera)
  const img = await bildLaden(q.blob);
  const sc = Math.min(1, QUELLE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = leinwand(img.naturalWidth * sc, img.naturalHeight * sc); const x = ctx2d(c);
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  img.src = '';
  return { c, foto: true };
}

// Ein Bild im Hintergrund lesen. Stürzt das Leseprogramm ab, wird es einmal neu gestartet.
let seitenSeitStart = 0;
async function lesenLassen(c, foto, stand, abbruch) {
  for (let versuch = 1; ; versuch++) {
    if (seitenSeitStart >= NEUSTART) { LESER.stopp(); seitenSeitStart = 0; }
    try {
      await LESER.start(); seitenSeitStart++;
      const d = ctx2d(c).getImageData(0, 0, c.width, c.height).data;
      return await LESER.frage({ typ: 'seite', rgba: d.buffer, w: c.width, h: c.height, foto, lang: SEITE, bild: BILD }, [d.buffer], 180000, stand);
    } catch (e) {
      if (abbruch && abbruch()) throw e;
      log('Lesen (Versuch ' + versuch + '): ' + e.message);
      LESER.stopp(); seitenSeitStart = 0;
      if (versuch >= 2) throw e;
    }
  }
}

// ---------- Eine Quelle komplett verarbeiten ----------
async function seiteVerarbeiten(q, liste, stand, abbruch) {
  const s = { id: 'S' + Math.random().toString(36).slice(2), manual: [], warn: '', words: [], rowsW: [], guete: 1, info: '' };
  stand && stand('Bild wird geöffnet …', 0);
  let { c, foto } = await quelleZuLeinwand(q), woerter = [];
  await pause();
  if (abbruch && abbruch()) { frei(c); throw new Error('abgebrochen'); }
  try {
    const r = await lesenLassen(c, foto, stand, abbruch); woerter = r.woerter; s.guete = r.guete; s.info = (foto ? 'Foto' : 'PDF') + (r.info ? ', ' + r.info : '');
    const bw = r.bw || r.w, bh = r.bh || r.h; c.width = bw; c.height = bh; ctx2d(c).putImageData(new ImageData(new Uint8ClampedArray(r.rgba), bw, bh), 0, 0);
    s.w = r.w; s.h = r.h;
  } catch (e) {
    if (abbruch && abbruch()) { frei(c); throw e; }
    s.warn = 'Diese Seite konnte nicht gelesen werden. Fotografiere sie neu oder schwärze mit „Kasten“ von Hand.';
    const g = Math.min(1, SEITE / Math.max(c.width, c.height)); s.w = Math.round(c.width * g); s.h = Math.round(c.height * g);
    const f = Math.min(1, BILD / Math.max(c.width, c.height)); if (f < 1) { const o = leinwand(c.width * f, c.height * f); ctx2d(o).drawImage(c, 0, 0, o.width, o.height); frei(c); c = o; }
  }
  s.blob = await alsJpeg(c, 0.88);
  { const f = 160 / Math.max(c.width, c.height), m = leinwand(c.width * f, c.height * f), x = ctx2d(m); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, m.width, m.height); s.mini = m.toDataURL('image/jpeg', 0.7); frei(m); }
  frei(c);
  s.rowsW = Regeln.toRows(woerter.map(w => ({ t: w.t, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, c: w.c })));
  s.words = s.rowsW.flat();
  if (!s.warn) {
    if (!s.words.length) s.warn = 'Auf dieser Seite wurde kein Text gefunden. Schau genau hin und schwärze bei Bedarf von Hand.';
    else if (s.guete < 0.85) s.warn = 'Das Foto ist schlecht lesbar. Am besten neu fotografieren: hell, scharf und gerade von oben.';
  }
  Regeln.setze(liste); Regeln.detect(s);
  return s;
}
function alleNeuPruefen(seiten, liste) { Regeln.setze(liste); seiten.forEach(s => Regeln.detect(s)); }
function seiteFrei(s) { if (s) { s.blob = null; s.mini = ''; s.words = []; s.rowsW = []; s.fast = []; } }
// Bild fertig entpackt, damit Zoomen und Verschieben flüssig läuft
async function bildFuerAnzeige(blob) { if (self.createImageBitmap) try { return await createImageBitmap(blob); } catch (e) { log('Anzeige-Bild: ' + e.message); } return bildLaden(blob); }
// Wie oft wurde jeder Eintrag der Liste gefunden (über alle Seiten)?
function gefunden(seiten) {
  const ja = Regeln.fragen(seiten).filter(f => f.antwort === true);
  return Regeln.eintraege().map((e, n) => ({ feld: e.feld, text: e.text, problem: e.problem, n: seiten.reduce((a, s) => a + ((s.treffer && s.treffer[n]) || 0), 0) + ja.filter(f => f.n.includes(n)).reduce((a, f) => a + f.anzahl, 0) }));
}

// ---------- Geschwärzte PDF bauen (Schwärzung fest ins Bild eingebrannt) ----------
// Erst jede Seite einmal einbrennen, danach lassen sich daraus eine oder mehrere Dateien bauen
async function pdfAus(teile) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle('Geschwärztes Dokument'); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]);
  doc.setCreator('DatenSchutzSchild'); doc.setProducer('DatenSchutzSchild');
  doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0));
  for (const t of teile) {
    const jpg = await doc.embedJpg(t.jpg), W = 595.28, H = W * t.h / t.w;
    doc.addPage([W, H]).drawImage(jpg, { x: 0, y: 0, width: W, height: H });
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
// bilder: wird mit kleinen Ansichten der fertigen Seiten gefüllt (schon geschwärzt)
async function seitenBrennen(seiten, fortschritt, bilder) {
  const teile = [];
  for (let i = 0; i < seiten.length; i++) {
    const s = seiten[i]; fortschritt && fortschritt(i, seiten.length);
    const img = await bildLaden(s.blob);
    const k = (img.naturalWidth || s.w) / s.w, c = leinwand(s.w * k, s.h * k); const x = ctx2d(c);   // Bild in voller Schärfe, Schwärzung mitskaliert
    x.drawImage(img, 0, 0, c.width, c.height); img.src = ''; x.fillStyle = '#000';
    for (const r of Regeln.rectsOf(s)) { const x0 = Math.floor(r[0] * k), y0 = Math.floor(r[1] * k); x.fillRect(x0, y0, Math.ceil(r[2] * k) - x0 + Math.ceil(k), Math.ceil(r[3] * k) - y0 + Math.ceil(k)); }
    const b = await alsJpeg(c, 0.82);
    if (bilder) { const f = Math.min(1, (seiten.length > 6 ? 420 : 720) / c.width), m = leinwand(c.width * f, c.height * f), y = ctx2d(m); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, m.width, m.height); bilder.push(m.toDataURL('image/jpeg', 0.75)); frei(m); }
    frei(c);
    teile.push({ jpg: new Uint8Array(await b.arrayBuffer()), w: s.w, h: s.h });
    await pause();
  }
  return teile;
}
const pdfBauen = async (seiten, fortschritt, bilder) => pdfAus(await seitenBrennen(seiten, fortschritt, bilder));

G.Kern = { pdfOeffnen, seiteVerarbeiten, alleNeuPruefen, gefunden, seiteFrei, bildFuerAnzeige, pdfBauen, seitenBrennen, pdfAus, pdfjs, LESER, LOG, log, leinwand, frei, ctx2d, alsJpeg, bildLaden, HASH, SEITE };
})(self);
