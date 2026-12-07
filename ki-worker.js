/* DatenSchutzSchild – Zusatz-KI für Namen (Rampart, CC BY 4.0, National Design Studio).
   Läuft in einem eigenen Hintergrund-Thread auf dem Gerät. Holt nur eigene Dateien, sendet nichts.
   Nachrichten: {typ:'start', hashes} -> {typ:'bereit'}
                {typ:'markieren', id, zeilen:[[text,…],…]} -> {typ:'marken', id, marken:[[zeile,wort,label,p],…]} */
'use strict';
importScripts('lib/ort/ort.wasm-core.min.js');
const BASIS = 'modelle/namen/';
let K = null, HASH = {};

async function holen(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('Datei fehlt: ' + url + ' (' + r.status + ')');
  const ab = await r.arrayBuffer();
  const soll = HASH[url];
  if (soll) {
    const d = await crypto.subtle.digest('SHA-256', ab);
    if ([...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('') !== soll) throw new Error('Datei beschädigt: ' + url);
  }
  return ab;
}
async function start() {
  ort.env.wasm.wasmPaths = new URL('lib/ort/', self.location.href).href;
  ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
  const [mb, tb, cb] = await Promise.all([holen(BASIS + 'model_q4.onnx'), holen(BASIS + 'tokenizer.json'), holen(BASIS + 'config.json')]);
  const tj = JSON.parse(new TextDecoder().decode(tb)), cfg = JSON.parse(new TextDecoder().decode(cb));
  const vocab = new Map(Object.entries(tj.model.vocab));
  const sess = await ort.InferenceSession.create(new Uint8Array(mb), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const labels = []; for (const [k, v] of Object.entries(cfg.id2label)) labels[+k] = v;
  K = { sess, vocab, labels };
}
// Wortzerleger wie BERT (klein, Akzente weg, Satzzeichen einzeln, WordPiece)
const norm = t => String(t).toLowerCase().replace(/ı/g, 'i').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '');
const isP = c => /[!-\/:-@\[-`{-~§°€£·–—„“”‚‘’«»…]/.test(c);
function stuecke(wort) {
  const out = [];
  for (const teil of norm(wort).split(/\s+/)) {
    let cur = ''; const toks = [];
    for (const ch of teil) { if (isP(ch)) { if (cur) toks.push(cur); toks.push(ch); cur = ''; } else cur += ch; }
    if (cur) toks.push(cur);
    for (const t of toks) {
      if (t.length > 100) { out.push(1); continue; }
      let s = 0; const ids = []; let bad = false;
      while (s < t.length) {
        let e = t.length, id = null;
        while (e > s) { const sub = (s > 0 ? '##' : '') + t.slice(s, e); if (K.vocab.has(sub)) { id = K.vocab.get(sub); break; } e--; }
        if (id == null) { bad = true; break; }
        ids.push(id); s = e;
      }
      if (bad) out.push(1); else out.push(...ids);
    }
  }
  return out;
}
async function markieren(zeilen) {
  const flat = [];
  zeilen.forEach((z, zi) => { z.forEach((t, wi) => flat.push({ t, zi, wi })); flat.push(null); });
  const best = new Map(); const MAX = 500; let i = 0;
  while (i < flat.length) {
    const ids = [2], own = [-1]; let j = i;
    while (j < flat.length) {
      const w = flat[j]; const pc = w ? stuecke(w.t) : [];
      if (ids.length + pc.length > MAX - 1) break;
      for (const id of pc) { ids.push(id); own.push(j); }
      j++;
    }
    if (j === i) j = i + 1;
    ids.push(3); own.push(-1);
    const n = ids.length; const big = a => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, n]);
    const feeds = {};
    for (const nm of K.sess.inputNames) {
      if (/input_ids/.test(nm)) feeds[nm] = big(ids); else if (/attention/.test(nm)) feeds[nm] = big(ids.map(() => 1)); else feeds[nm] = big(ids.map(() => 0));
    }
    const out = await K.sess.run(feeds); const lo = out[K.sess.outputNames[0]]; const C = lo.dims[2], d = lo.data;
    for (let k = 1; k < n - 1; k++) {
      const w = flat[own[k]]; if (!w) continue;
      let mx = -1e9, bi = 0; for (let c = 0; c < C; c++) { const v = d[k * C + c]; if (v > mx) { mx = v; bi = c; } }
      let se = 0; for (let c = 0; c < C; c++) se += Math.exp(d[k * C + c] - mx);
      const p = 1 / se; if (bi === 0) continue;
      const lab = K.labels[bi].replace(/^[BI]-/, ''); const key = w.zi + ':' + w.wi; const old = best.get(key);
      if (!old || p > old[3]) best.set(key, [w.zi, w.wi, lab, p]);
    }
    i = j;
  }
  return [...best.values()];
}
self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.typ === 'start') { HASH = m.hashes || {}; if (!K) await start(); self.postMessage({ typ: 'bereit', id: m.id }); }
    else if (m.typ === 'markieren') { if (!K) await start(); self.postMessage({ typ: 'marken', id: m.id, marken: await markieren(m.zeilen) }); }
  } catch (err) { self.postMessage({ typ: 'fehler', id: m.id, text: String((err && err.message) || err) }); }
};
