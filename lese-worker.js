/* DatenSchutzSchild – Leseprogramm im Hintergrund (PaddleOCR PP-OCRv6 tiny).
   Läuft in einem eigenen Hintergrund-Thread auf dem Gerät. Holt nur eigene Dateien, sendet nichts.
   Speicher: onnxruntime 1.18 ohne „geteilten Speicher“ – reserviert keine 4 GB (iPhone-Problem der neueren Versionen).
   Auch Geradeziehen, Drehen und Licht ausgleichen passiert hier, damit der Bildschirm nie einfriert.
   Nachrichten:  {typ:'start', hashes}              -> {typ:'bereit'} | {typ:'fehler'}
                 {typ:'seite', id, rgba, w, h, foto, lang} -> {typ:'seite', id, rgba, w, h, woerter, info} | {typ:'fehler', id}
                 unterwegs: {typ:'stand', id, text, anteil} */
'use strict';
importScripts('lib/ort/ort.wasm-core.min.js', 'bild.js');

const MODELL = { det: 'modelle/lesen/det.onnx', rec: 'modelle/lesen/rec.onnx', dict: 'modelle/lesen/dict.txt' };
let M = null, HASH = {};

async function pruefsumme(url, ab) {
  const soll = HASH[url];
  if (!soll) return true;
  const d = await crypto.subtle.digest('SHA-256', ab);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('') === soll;
}
async function holen(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('Datei fehlt: ' + url + ' (' + r.status + ')');
  const ab = await r.arrayBuffer();
  if (!await pruefsumme(url, ab)) throw new Error('Datei beschädigt: ' + url);
  return ab;
}
async function start() {
  ort.env.wasm.wasmPaths = new URL('lib/ort/', self.location.href).href;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;
  const [d, r, t] = await Promise.all([holen(MODELL.det), holen(MODELL.rec), holen(MODELL.dict)]);
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const det = await ort.InferenceSession.create(new Uint8Array(d), opt);
  const rec = await ort.InferenceSession.create(new Uint8Array(r), opt);
  const chars = [''];
  new TextDecoder().decode(t).split(/\r?\n/).forEach(c => { if (c !== '') chars.push(c); });
  chars.push(' ');
  M = { det, rec, chars };
}

// Zusammenhängende Flächen über Schwelle th in einem Ausschnitt finden
function flaechen(prob, dw, dh, th, lab, x0, y0, x1, y1, startId) {
  const out = []; const st = new Int32Array((x1 - x0) * (y1 - y0) + 4);
  let id = startId;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * dw + x;
    if (prob[i] <= th || lab[i] > startId) continue;
    id++; let top = 0, n = 0, sp = 0, bx0 = x, by0 = y, bx1 = x, by1 = y;
    st[top++] = i; lab[i] = id;
    while (top) {
      const j = st[--top]; const jx = j % dw, jy = (j / dw) | 0; n++; sp += prob[j];
      if (jx < bx0) bx0 = jx; if (jx > bx1) bx1 = jx; if (jy < by0) by0 = jy; if (jy > by1) by1 = jy;
      if (jx > x0 && lab[j - 1] <= startId && prob[j - 1] > th) { lab[j - 1] = id; st[top++] = j - 1; }
      if (jx < x1 - 1 && lab[j + 1] <= startId && prob[j + 1] > th) { lab[j + 1] = id; st[top++] = j + 1; }
      if (jy > y0 && lab[j - dw] <= startId && prob[j - dw] > th) { lab[j - dw] = id; st[top++] = j - dw; }
      if (jy < y1 - 1 && lab[j + dw] <= startId && prob[j + dw] > th) { lab[j + dw] = id; st[top++] = j + dw; }
    }
    out.push({ id, x0: bx0, y0: by0, x1: bx1 + 1, y1: by1 + 1, n, sc: sp / n });
  }
  return { boxes: out, next: id };
}

// Wortgrenzen genau machen: Der Balken muss den ganzen Buchstaben bedecken, nicht nur dessen Mitte.
// Vom geschätzten Rand nach außen gehen, bis eine Lücke ohne Tinte kommt (höchstens bis zum Nachbarwort).
function raender(gray, w, words, ab) {
  const W = words.slice(ab);
  const alt = W.map(v => [v.x0, v.x1]);
  W.forEach((v, i) => {
    const h = v.y1 - v.y0, a = Math.max(0, Math.round(v.y0 + h * 0.15)), b = Math.round(v.y1 - h * 0.15), luecke = Math.max(2, Math.round(h * 0.09));
    const tinte = x => { let n = 0; for (let y = a; y < b; y++) if (gray[y * w + x] < 140) n++; return n > 1 && n < (b - a) * 0.97; };
    const geh = (x, dir, stop) => { let leer = 0, letzte = x; for (let k = 0; k < h * 1.2; k++) { const X = Math.round(x + dir * k); if (X < 0 || X >= w || (stop - X) * dir <= 0) break; if (tinte(X)) { leer = 0; letzte = X; } else if (++leer >= luecke) break; } return letzte; };
    const l = i ? alt[i - 1][1] : 0, r = i < W.length - 1 ? alt[i + 1][0] : w;
    v.x0 = Math.min(v.x0, geh(v.x0 + h * 0.1, -1, l)); v.x1 = Math.max(v.x1, geh(v.x1 - h * 0.1, 1, r));
  });
}

const RH = 48;
async function lesen(gray, w, h, limit, stand) {
  const LIM = limit || 1600;
  const s = Math.min(1, LIM / Math.max(w, h));
  const dw = Math.max(32, Math.round(w * s / 32) * 32), dh = Math.max(32, Math.round(h * s / 32) * 32);
  const sx = w / dw, sy = h / dh;
  // 1) Textzeilen finden
  let inp = new Float32Array(3 * dw * dh);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], plane = dw * dh;
  for (let y = 0; y < dh; y++) {
    const yy = Math.min(h - 1, Math.floor((y + 0.5) * sy));
    for (let x = 0; x < dw; x++) {
      const v = gray[yy * w + Math.min(w - 1, Math.floor((x + 0.5) * sx))] / 255; const i = y * dw + x;
      inp[i] = (v - mean[0]) / std[0]; inp[plane + i] = (v - mean[1]) / std[1]; inp[2 * plane + i] = (v - mean[2]) / std[2];
    }
  }
  const dt = new ort.Tensor('float32', inp, [1, 3, dh, dw]);
  const dout = await M.det.run({ [M.det.inputNames[0]]: dt });
  inp = null; try { dt.dispose && dt.dispose(); } catch (e) { }
  const pt = dout[M.det.outputNames[0]]; const prob = pt.data.slice(0, plane);
  try { pt.dispose && pt.dispose(); } catch (e) { }
  const lab = new Int32Array(plane);
  let { boxes, next } = flaechen(prob, dw, dh, 0.3, lab, 0, 0, dw, dh, 0);
  // Zusammengewachsene Zeilen (zu hoch) mit strengerer Schwelle wieder trennen
  const hs = boxes.filter(b => b.sc >= 0.5 && b.x1 - b.x0 > 8).map(b => b.y1 - b.y0).sort((a, b) => a - b);
  const mh = hs.length ? hs[hs.length >> 1] : 10;
  const fertig = [];
  for (const b of boxes) {
    if (b.y1 - b.y0 > mh * 2.1 && b.x1 - b.x0 > mh * 3) {
      let geteilt = null;
      for (const th of [0.5, 0.65, 0.8]) {
        const r = flaechen(prob, dw, dh, th, lab, b.x0, b.y0, b.x1, b.y1, next + 1);
        next = r.next;
        const gut = r.boxes.filter(q => q.n > 4);
        if (gut.length >= 2 && gut.every(q => q.y1 - q.y0 <= mh * 2.1)) { geteilt = gut; break; }
      }
      if (geteilt) { fertig.push(...geteilt); continue; }
    }
    fertig.push(b);
  }
  // 2) Zeilen-Kästen bauen
  const lines = [];
  for (const b of fertig) {
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    if (bh < 2 || bw < 2 || b.sc < 0.5) continue;
    const d = (bw * bh) * 1.5 / (2 * (bw + bh)); // wie PaddleOCR: Rand um 1,5 vergrößern
    const L = { id: b.id, b, d, x0: Math.max(0, (b.x0 - d) * sx), y0: Math.max(0, (b.y0 - d) * sy), x1: Math.min(w, (b.x1 + d) * sx), y1: Math.min(h, (b.y1 + d) * sy) };
    lines.push(L);
  }
  // 3) Text lesen, ähnlich breite Zeilen gemeinsam
  const words = []; const items = [];
  for (const L of lines) {
    const lw = L.x1 - L.x0, lh = L.y1 - L.y0; if (lw < 4 || lh < 4) continue;
    items.push({ L, lw, lh, W: Math.max(16, Math.min(3200, Math.round(RH * lw / lh))) });
  }
  // Liegt die Schrift quer? Dann sind die gefundenen Zeilen höher als breit
  { const lang = items.filter(i => i.lw > i.lh * 2).length, hoch = items.filter(i => i.lh > i.lw * 2).length; if (hoch > lang * 1.5 && hoch >= 4 && stand) return { quer: true, words }; }
  items.sort((a, b) => a.W - b.W);
  const BS = 6;
  for (let i = 0; i < items.length;) {
    const grp = [items[i]]; let j = i + 1;
    while (j < items.length && grp.length < BS && items[j].W <= items[i].W * 1.35 + 16) { grp.push(items[j]); j++; }
    i = j; if (stand) stand(i / items.length);
    const WB = grp[grp.length - 1].W, n = grp.length;
    const t = new Float32Array(n * 3 * RH * WB);
    grp.forEach((it, b) => {
      const { L, lw, lh, W } = it; const kx = lw / W, ky = lh / RH; const off = b * 3 * RH * WB;
      for (let y = 0; y < RH; y++) {
        const yy = Math.min(h - 1, Math.floor(L.y0 + (y + 0.5) * ky));
        for (let x = 0; x < W; x++) {
          const v = gray[yy * w + Math.min(w - 1, Math.floor(L.x0 + (x + 0.5) * kx))] / 255 * 2 - 1; const k = y * WB + x;
          t[off + k] = v; t[off + RH * WB + k] = v; t[off + 2 * RH * WB + k] = v;
        }
      }
    });
    const rt = new ort.Tensor('float32', t, [n, 3, RH, WB]);
    const ro = await M.rec.run({ [M.rec.inputNames[0]]: rt });
    try { rt.dispose && rt.dispose(); } catch (e) { }
    const o = ro[M.rec.outputNames[0]]; const T = o.dims[1], C = o.dims[2], a = o.data;
    grp.forEach((it, b) => {
      const { L, lw, W } = it; const base = b * T * C; const Tu = Math.min(T, Math.ceil(T * W / WB));
      let prev = 0; const seq = [];
      for (let k = 0; k < Tu; k++) {
        let bi = 0, bv = -1; const o2 = base + k * C;
        for (let c = 0; c < C; c++) { const v = a[o2 + c]; if (v > bv) { bv = v; bi = c; } }
        if (bi !== 0 && bi !== prev) seq.push({ ch: M.chars[bi] || '', k, p: bv });
        else if (bi !== 0 && bi === prev && seq.length) seq[seq.length - 1].k2 = k;
        prev = bi;
      }
      const step = (WB / T) * (lw / W); let cur = null; const erstes = words.length;
      const flush = () => {
        if (cur && cur.t.trim()) {
          const wx0 = Math.max(L.x0, L.x0 + cur.k0 * step - step * 0.3), wx1 = Math.min(L.x1, L.x0 + (cur.k1 + 1) * step + step * 0.3);
          // Höhe genau für dieses Wort aus der Textkarte
          let ya = 1e9, yb = -1; const ca = Math.max(L.b.x0, Math.floor(wx0 / sx)), cb = Math.min(L.b.x1 - 1, Math.ceil(wx1 / sx));
          for (let yy = L.b.y0; yy < L.b.y1; yy++) { const oo = yy * dw; for (let xx = ca; xx <= cb; xx++) if (lab[oo + xx] === L.id) { if (yy < ya) ya = yy; if (yy > yb) yb = yy; break; } }
          let y0 = L.y0, y1 = L.y1; if (yb >= ya) { y0 = Math.max(L.y0, (ya - L.d) * sy); y1 = Math.min(L.y1, (yb + 1 + L.d) * sy); }
          words.push({ t: cur.t, x0: wx0, x1: wx1, y0, y1, c: cur.ps / cur.t.length });
        }
        cur = null;
      };
      for (const sq of seq) {
        if (sq.ch === ' ') { flush(); continue; }
        if (cur && /^[^\d:]*\p{L}[^\d:]*:$/u.test(cur.t) && /[\p{L}\d]/u.test(sq.ch)) flush();      // „Name:Mustermann“ = zwei Wörter
        if (!cur) cur = { t: '', k0: sq.k, k1: sq.k, ps: 0 };
        cur.t += sq.ch; cur.k1 = sq.k2 || sq.k; cur.ps += sq.p;
      }
      flush();
      raender(gray, w, words, erstes);
    });
    try { o.dispose && o.dispose(); } catch (e) { }
  }
  words.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  return { quer: false, words };
}

// Wie gut ließ sich die Seite lesen? (0 bis 1, nach Zeichen gewichtet)
function guete(ws) { let n = 0, s = 0; for (const w of ws) { n += w.t.length; s += w.c * w.t.length; } return n ? s / n : 0; }
const anzahl = ws => ws.reduce((a, w) => a + (w.c > 0.8 ? w.t.length : 0), 0);

// Eine ganze Seite: Blatt finden, gerade ziehen, richtig herum drehen, lesen
async function seite(m) {
  const stand = (text, anteil) => self.postMessage({ typ: 'stand', id: m.id, text, anteil });
  let B = { d: new Uint8ClampedArray(m.rgba), w: m.w, h: m.h }; m.rgba = null; const info = [];
  stand('Blatt wird gerade gezogen …', 0.05);
  // Zwei Größen: ein Lese-Bild (m.lang, bewährt) und ein schärferes Seitenbild zum Anzeigen und für die PDF (m.bild)
  const BL = Math.max(m.lang, m.bild || 0); let G = null;
  let qd = null;
  if (m.foto) {
    const k = Math.max(1, Math.max(B.w, B.h) / 900), kw = Math.round(B.w / k), kh = Math.round(B.h / k);
    const kl = Bild.kleiner(B.d, B.w, B.h, kw, kh); qd = Bild.findQuad(Bild.toGray(kl, kw * kh), kw, kh);
    if (qd) {
      const pts = qd.pts.map(([a, b]) => [a * B.w / kw, b * B.h / kh]); const L = Math.max(qd.qw, qd.qh) * k, f = Math.min(1, m.lang / L), fg = Math.min(1, BL / L);
      const gerade = f => { const W = Math.round(qd.qw * k * f), H = Math.round(qd.qh * k * f); return { d: Bild.warp(B.d, B.w, B.h, pts, W, H), w: W, h: H }; };
      if (fg > f) G = gerade(fg);
      B = gerade(f); info.push('Blatt gefunden');
    }
  }
  if (!G) { const f = BL / Math.max(B.w, B.h); G = f < 1 ? { d: Bild.kleiner(B.d, B.w, B.h, Math.round(B.w * f), Math.round(B.h * f)), w: Math.round(B.w * f), h: Math.round(B.h * f) } : B; }
  { const f = m.lang / Math.max(B.w, B.h); if (f < 1) { const W = Math.round(B.w * f), H = Math.round(B.h * f); B = { d: Bild.kleiner(B.d, B.w, B.h, W, H), w: W, h: H }; } }
  const versuch = async (n, a, z) => {
    let S = n ? Bild.viertel(B.d, B.w, B.h, n) : B;
    let g = Bild.flatten(Bild.toGray(S.d, S.w * S.h), S.w, S.h); const winkel = Bild.schraeglage(g, S.w, S.h);
    if (Math.abs(winkel) >= 0.3) { S = Bild.drehen(S.d, S.w, S.h, winkel); g = Bild.flatten(Bild.toGray(S.d, S.w * S.h), S.w, S.h); }
    let mn = 255, mx = 0; for (let i = 0; i < g.length; i += 97) { if (g[i] < mn) mn = g[i]; if (g[i] > mx) mx = g[i]; }
    if (mx - mn < 8) return { S, words: [], quer: false, n, winkel, leer: true };
    const r = await lesen(g, S.w, S.h, m.limit, v => stand('Text wird gelesen …', a + v * (z - a)));
    return { S, words: r.words, quer: r.quer, n, winkel };
  };
  stand('Text wird gesucht …', 0.12);
  let best = await versuch(0, 0.15, 0.95);
  // Quer oder auf dem Kopf fotografiert? Dann die anderen Richtungen probieren und die beste nehmen
  const q = best.quer, schlecht = !best.leer && (q || guete(best.words) < 0.75);
  if (schlecht) for (const n of q ? [1, 3] : [2]) {
    stand('Blatt wird gedreht …', 0.3); const v = await versuch(n, 0.3, 0.95);
    if (!v.quer && (best.quer || anzahl(v.words) > anzahl(best.words) * 1.2)) best = v;
    if (!best.quer && guete(best.words) > 0.85) break;
  }
  if (best.n) info.push('richtig herum gedreht'); if (Math.abs(best.winkel || 0) >= 0.3) info.push(best.winkel.toFixed(1).replace('.', ',') + '° ausgeglichen');
  // Das schärfere Bild genauso drehen wie das Lese-Bild (Wörter bleiben in Lese-Maßen, die Anzeige skaliert)
  if (G === B) { G = best.S; B = null; }
  else { B = null; if (best.n) G = Bild.viertel(G.d, G.w, G.h, best.n); if (Math.abs(best.winkel || 0) >= 0.3) G = Bild.drehen(G.d, G.w, G.h, best.winkel); }
  const rgba = G.d.buffer;
  self.postMessage({ typ: 'seite', id: m.id, rgba, bw: G.w, bh: G.h, w: best.S.w, h: best.S.h, woerter: best.words, guete: guete(best.words), info: info.join(', ') }, [rgba]);
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.typ === 'start') {
      HASH = m.hashes || {};
      if (!M) await start();
      self.postMessage({ typ: 'bereit', id: m.id });
    } else if (m.typ === 'seite') {
      if (!M) await start();
      await seite(m);
    } else throw new Error('Unbekannter Auftrag');      // z. B. von einer noch offenen alten Version
  } catch (err) {
    self.postMessage({ typ: 'fehler', id: m.id, text: String((err && err.message) || err) });
  }
};
