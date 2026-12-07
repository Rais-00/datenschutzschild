/* DatenSchutzSchild – Kern: Seiten einlesen, lesen lassen, schwärzen, PDF bauen.
   Alles passiert auf dem Gerät. Es wird nichts gesendet (die Sicherheitsregel der Seite verbietet es zusätzlich). */
(function (G) {
'use strict';
const SEITE = 2200;          // längste Seite eines Seitenbilds in Pixeln
const QUELLE = 3000;         // Fotos werden höchstens so groß geladen
const NEUSTART = 6;          // Leseprogramm nach so vielen Seiten neu starten (gibt Speicher frei)
const HASH = {
  'modelle/lesen/det.onnx': '193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8',
  'modelle/lesen/rec.onnx': '9ef676d6ed3c88256a2d92c640c44f25b0c40947e111b14b8be8f594091563e6',
  'modelle/lesen/dict.txt': '2f3717bbd530b681b6db3be35cc485e8a41a932b9558b833986bf0894eb21f2d',
  'modelle/namen/model_q4.onnx': '9f27d24949b0581701071ea5ef522d77ccd3f50c525cc91eac4d265b0fc2afe5',
  'modelle/namen/tokenizer.json': '98ade711428b42a1b5343c403a73344535e92de8e19359cdb567ef34da210259',
  'modelle/namen/config.json': '003b84bbcd489f5e782fe5cad8f3249c3653ec880089abb1ccc398a0d895e3e6'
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
    w.onmessage = e => { const m = e.data; const p = offen.get(m.id); if (p) { offen.delete(m.id); m.typ === 'fehler' ? p.rej(new Error(m.text)) : p.res(m); } };
    w.onerror = e => { const t = 'Hintergrund-Helfer abgestürzt: ' + (e.message || datei); log(t); for (const p of offen.values()) p.rej(new Error(t)); offen.clear(); w = null; bereit = null; };
  };
  const frage = (m, transfer, zeit) => new Promise((res, rej) => {
    if (!w) neu();
    const id = ++n; m.id = id; offen.set(id, { res, rej });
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
const KI = helfer('ki-worker.js');

// ---------- PDF-Bibliothek ----------
let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) pdfjsP = import(new URL('lib/pdfjs/pdf.min.mjs', location.href).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', location.href).href; return m; }).catch(e => { pdfjsP = null; throw e; });
  return pdfjsP;
}
async function pdfOeffnen(datei) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({
    data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false, enableXfa: false,
    wasmUrl: new URL('lib/pdfjs/wasm/', location.href).href,
    standardFontDataUrl: new URL('lib/pdfjs/standard_fonts/', location.href).href,
    cMapUrl: new URL('lib/pdfjs/cmaps/', location.href).href, cMapPacked: true
  }).promise;
  return doc;
}
const MC = document.createElement('canvas').getContext('2d'); MC.font = '100px Helvetica, Arial, sans-serif';
function pdfWoerter(lib, tc, vp) {
  const out = [];
  for (const it of tc.items) {
    const s = it.str; if (!s || !s.trim()) continue;
    const t = lib.Util.transform(vp.transform, it.transform); const fh = Math.hypot(t[2], t[3]);
    if (fh < 2 || Math.abs(t[1]) > 0.05 * fh || Math.abs(t[2]) > 0.05 * fh) continue;
    const W = it.width * vp.scale, voll = MC.measureText(s).width || s.length;
    const X = k => t[4] + W * MC.measureText(s.slice(0, k)).width / voll;
    const top = t[5] - fh * 0.9, bot = t[5] + fh * 0.22; const re = /\S+/g; let m;
    while ((m = re.exec(s))) out.push({ t: m[0], x0: X(m.index), x1: X(m.index + m[0].length), y0: top, y1: bot });
  }
  return out;
}

// ---------- Eine Quelle in ein Seitenbild verwandeln ----------
// Ergebnis: { c: Leinwand (max. SEITE), woerter: [] oder null (= muss gelesen werden), info }
async function quelleZuLeinwand(q) {
  if (q.art === 'pdf') {
    const lib = await pdfjs(); const pg = await q.pdf.getPage(q.nr);
    const v1 = pg.getViewport({ scale: 1 });
    const vp = pg.getViewport({ scale: Math.min(SEITE / Math.max(v1.width, v1.height), 4) });
    const c = leinwand(vp.width, vp.height); const x = ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvas: c, canvasContext: x, viewport: vp }).promise;
    let w = []; try { w = pdfWoerter(lib, await pg.getTextContent(), vp); } catch (e) { log('PDF-Text: ' + e.message); }
    pg.cleanup();
    const zeichen = w.reduce((a, b) => a + b.t.length, 0);
    return { c, woerter: zeichen >= 20 ? w : null, info: zeichen >= 20 ? 'PDF-Text' : 'PDF-Bild' };
  }
  // Foto (Datei oder Kamera)
  const img = await bildLaden(q.blob);
  const sc = Math.min(1, QUELLE / Math.max(img.naturalWidth, img.naturalHeight));
  let c = leinwand(img.naturalWidth * sc, img.naturalHeight * sc); const x = ctx2d(c);
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  img.src = '';
  let info = 'Foto';
  // Blatt finden und gerade ziehen
  try {
    const k = Math.min(1, 900 / Math.max(c.width, c.height));
    const kl = leinwand(c.width * k, c.height * k); ctx2d(kl).drawImage(c, 0, 0, kl.width, kl.height);
    const g = Bild.toGray(ctx2d(kl).getImageData(0, 0, kl.width, kl.height).data, kl.width * kl.height);
    const qd = Bild.findQuad(g, kl.width, kl.height); frei(kl);
    if (qd) {
      const pts = qd.pts.map(([a, b]) => [a / k, b / k]);
      const L = Math.max(qd.qw, qd.qh) / k, f = Math.min(1, SEITE / L);
      const W = Math.round(qd.qw / k * f), H = Math.round(qd.qh / k * f);
      const src = ctx2d(c).getImageData(0, 0, c.width, c.height);
      const out = Bild.warp(src.data, c.width, c.height, pts, W, H);
      const o = leinwand(W, H); ctx2d(o).putImageData(new ImageData(out, W, H), 0, 0);
      frei(c); c = o; info = 'Foto, Blatt gerade gezogen';
    }
  } catch (e) { log('Gerade ziehen: ' + e.message); }
  return { c, woerter: null, info };
}

// Seitenbild auf Zielgröße bringen und Schräglage ausgleichen
function vorbereiten(c, lesen) {
  const f = Math.min(1, SEITE / Math.max(c.width, c.height));
  if (f < 1) { const o = leinwand(c.width * f, c.height * f); const x = ctx2d(o); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); frei(c); c = o; }
  let winkel = 0;
  if (lesen) {
    const g = Bild.toGray(ctx2d(c).getImageData(0, 0, c.width, c.height).data, c.width * c.height);
    winkel = Bild.schraeglage(Bild.flatten(g, c.width, c.height), c.width, c.height);
    if (Math.abs(winkel) >= 0.3) { const o = Bild.drehen(c, winkel, leinwand); frei(c); c = o; }
    else winkel = 0;
  }
  return { c, winkel };
}

let seitenSeitStart = 0;
async function lesenLassen(c) {
  const g = Bild.toGray(ctx2d(c).getImageData(0, 0, c.width, c.height).data, c.width * c.height);
  const f = Bild.flatten(g, c.width, c.height);
  const grau = new Uint8Array(f.length); grau.set(f);
  { let mn = 255, mx = 0; for (let i = 0; i < grau.length; i += 97) { const v = grau[i]; if (v < mn) mn = v; if (v > mx) mx = v; } if (mx - mn < 8) throw new Error('Seitenbild ist leer (Bildspeicher voll?)'); }
  if (seitenSeitStart >= NEUSTART) { LESER.stopp(); seitenSeitStart = 0; }
  await LESER.start(); seitenSeitStart++;
  const r = await LESER.frage({ typ: 'lesen', grau: grau.buffer, w: c.width, h: c.height }, [grau.buffer], 240000);
  return r.woerter;
}

// ---------- Eine Quelle komplett verarbeiten ----------
async function seiteVerarbeiten(q, einst) {
  const s = { id: 'S' + Math.random().toString(36).slice(2), quelle: q.name || '', manual: [], warn: '', words: [], rowsW: [] };
  let { c, woerter, info } = await quelleZuLeinwand(q);
  await pause();
  const lesen = !woerter;
  const v = vorbereiten(c, lesen); c = v.c;
  if (woerter && c.width !== v.c.width) { /* nie: PDF-Seiten werden in Zielgröße gerendert */ }
  s.info = info + (v.winkel ? ', ' + v.winkel.toFixed(1).replace('.', ',') + '° gerade gedreht' : '');
  if (lesen) {
    try { woerter = await lesenLassen(c); }
    catch (e) { log('Lesen: ' + e.message); woerter = []; s.warn = 'Auf dieser Seite konnte kein Text gelesen werden. Bitte mit „Kasten“ von Hand schwärzen.'; s.leseFehler = true; }
  }
  s.w = c.width; s.h = c.height;
  s.blob = await alsJpeg(c, 0.86); frei(c);
  s.url = URL.createObjectURL(s.blob);
  s.rowsW = Regeln.toRows(woerter.map(w => ({ t: w.t, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 })));
  s.words = s.rowsW.flat();
  if (!s.words.length && !s.warn) s.warn = 'Auf dieser Seite wurde kein Text gefunden. Schau genau hin und schwärze bei Bedarf von Hand.';
  pruefen(s, einst);
  return s;
}

// Regeln anwenden + Sicherung gegen Riesen-Kästen
function pruefen(s, einst) {
  Regeln.setze(einst.S, einst.ME, einst.LIST);
  Regeln.detect(s);
  s.hinweise = [];
  if (s.auto) {
    const a = s.auto, bw = a.x1 - a.x0, bh = a.y1 - a.y0;
    if (bw > s.w * 0.62 || bh > s.h * 0.3) { s.noAuto = true; Regeln.detect(s); s.hinweise.push('Das Adressfeld war ungewöhnlich groß und wurde nicht als Ganzes geschwärzt. Bitte oben links genau ansehen.'); log('Adressfeld zu groß: ' + Math.round(bw) + 'x' + Math.round(bh)); }
  }
  if (s.words.length && s.words.length < 15) s.hinweise.push('Kaum Text erkannt – bitte genau ansehen.');
}
function alleNeuPruefen(seiten, einst) {
  Regeln.setze(einst.S, einst.ME, einst.LIST);
  seiten.forEach(s => pruefen(s, einst));
  Regeln.propagateNames(seiten);
}

// ---------- Zusatz-KI für Namen ----------
const RAMP_KEEP = /GIVEN_NAME|SURNAME|STREET_NAME|BUILDING_NUMBER|SECONDARY_ADDRESS|BANK_ACCOUNT|TAX_ID|GOVERNMENT_ID|PASSPORT|DRIVERS_LICENSE|ROUTING_NUMBER/;
async function kiMarkieren(seiten, einst, fortschritt) {
  LESER.stopp(); seitenSeitStart = 0;      // Speicher frei machen: nie beide Programme gleichzeitig
  try {
    await KI.start();
    for (let i = 0; i < seiten.length; i++) {
      const s = seiten[i]; if (!s.words.length) continue;
      fortschritt && fortschritt(i, seiten.length);
      const zeilen = s.rowsW.map(r => r.map(w => w.t));
      const r = await KI.frage({ typ: 'markieren', zeilen }, [], 120000);
      const idx = new Map(s.words.map((w, k) => [w, k])); const ner = [], ramp = [], rl = [];
      for (const [zi, wi, lab, p] of r.marken) {
        const w = s.rowsW[zi] && s.rowsW[zi][wi]; if (!w) continue; const k = idx.get(w);
        if (k == null || !RAMP_KEEP.test(lab) || p < 0.5) continue;
        ramp.push(k); rl.push(lab);
        if (/GIVEN_NAME|SURNAME/.test(lab) && p >= 0.8 && /^\p{Lu}/u.test(w.t) && w.t.replace(/[^\p{L}]/gu, '').length >= 2) ner.push(k);
      }
      s.ner = ner; s.ramp = ramp; s.rampL = rl;
    }
  } finally { KI.stopp(); }
  alleNeuPruefen(seiten, einst);
}
// Wörter, die die KI verdächtig findet, die aber (noch) nicht geschwärzt sind
function verdaechtig(s) {
  if (!s.ramp || !s.ramp.length) return [];
  const R = [];
  for (const i of s.ramp) {
    const w = s.words[i]; if (!w || Regeln.isOn(w) || w.keep || w.user === false) continue;
    if (!/[\p{L}\d]{2,}/u.test(w.t)) continue;
    const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2;
    if (s.auto && Regeln.inBox(s.auto, cx, cy)) continue;
    if (s.manual.some(m => Regeln.inBox(m, cx, cy))) continue;
    R.push(w);
  }
  return R;
}

// ---------- Geschwärzte PDF bauen (Schwärzung fest ins Bild eingebrannt) ----------
async function pdfBauen(seiten, fortschritt) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle('Geschwärztes Dokument'); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]);
  doc.setCreator('DatenSchutzSchild'); doc.setProducer('DatenSchutzSchild');
  doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0));
  for (let i = 0; i < seiten.length; i++) {
    const s = seiten[i]; fortschritt && fortschritt(i, seiten.length);
    const img = await bildLaden(s.blob);
    const c = leinwand(s.w, s.h); const x = ctx2d(c);
    x.drawImage(img, 0, 0, s.w, s.h); x.fillStyle = '#000';
    for (const r of Regeln.rectsOf(s)) x.fillRect(Math.floor(r[0]), Math.floor(r[1]), Math.ceil(r[2] - r[0]) + 1, Math.ceil(r[3] - r[1]) + 1);
    const b = await alsJpeg(c, 0.82); frei(c);
    const jpg = await doc.embedJpg(new Uint8Array(await b.arrayBuffer()));
    const W = 595.28, H = W * s.h / s.w;
    doc.addPage([W, H]).drawImage(jpg, { x: 0, y: 0, width: W, height: H });
    await pause();
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

G.Kern = { pdfOeffnen, seiteVerarbeiten, kiMarkieren, alleNeuPruefen, verdaechtig, pdfBauen, pdfjs, LESER, KI, LOG, log, leinwand, frei, ctx2d, alsJpeg, bildLaden, HASH, SEITE };
})(self);
