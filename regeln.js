/* DatenSchutzSchild – Schwärz-Regeln. Läuft nur auf dem Gerät, sendet nichts.
   Grundsatz: Geschwärzt wird NUR, was der Nutzer in seine Liste eingetragen hat. Die App rät nicht.
   Die Liste hat fünf Felder (je Zeile ein Eintrag): namen, geburt, adressen, nummern, sonstiges. */
(function (G) {
'use strict';
const FELDER = ['namen', 'geburt', 'adressen', 'nummern', 'sonstiges'];
const SICHER = 0.93;      // ab dieser Lese-Sicherheit zählt nur ein genauer Treffer, darunter sind kleine Lesefehler erlaubt

// ---------- Schreibweisen vereinheitlichen ----------
// Müller = Mueller = MÜLLER · Straße = Strasse = Str. · é = e
const falten = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/ı/g, 'i').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/đ/g, 'd');
const ALS_BUCHSTABE = { 0: 'o', 1: 'l', i: 'l', 5: 's', 8: 'b' };
const ALS_ZIFFER = { o: '0', i: '1', l: '1', s: '5', b: '8', z: '2' };
function wortForm(t) {           // für Namen, Straßen, Wörter
  return falten(t).replace(/[^\p{L}\d]/gu, '').replace(/stra(ss?|b|8)e$/, 'str').replace(/([aou])e/g, '$1').replace(/[0158i]/g, c => ALS_BUCHSTABE[c]);
}
function zahlForm(t) {           // für Nummern: O=0, I=l=1, S=5, B=8, Z=2
  return falten(t).replace(/[^\p{L}\d]/gu, '').replace(/[oilsbz]/g, c => ALS_ZIFFER[c]);
}
// Text in Stücke teilen: an Satzzeichen, zwischen Buchstaben und Ziffern und bei „MaxMustermann“.
// Liste und Brief werden genau gleich zerlegt, sonst passen Doppelnamen nicht zusammen.
const stuecke = t => String(t || '').normalize('NFC').replace(/traBe/g, 'traße').match(/\d+|\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\p{L}/gu) || [];
const form = t => stuecke(t).map(wortForm).join('');
const ziffern = t => (String(t).match(/\d/g) || []).length;
const gross = t => /^[^\p{L}]*\p{Lu}/u.test(t);

function abstand(a, b, max) {    // wie viele Zeichen sind verschieden?
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i]; let mn = i;
    for (let j = 1; j <= b.length; j++) { n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (n[j] < mn) mn = n[j]; }
    if (mn > max) return max + 1;
    v = n;
  }
  return v[b.length];
}
const aehnlich = (a, b) => { const L = Math.max(a.length, b.length); if (Math.min(a.length, b.length) < 3) return false; const k = Math.floor(L * 0.4); return abstand(a, b, k) <= k; };

// ---------- Liste in Such-Aufträge übersetzen ----------
const zeilen = t => String(t || '').split(/[\n;]+/).map(x => x.trim()).filter(Boolean);
const ANREDE = /^(herrn?|frau|fr|hr|dr|prof|dipl|ing|familie|fam|eheleute)\.?$/i;
const PARTIKEL = /^(von|van|vom|zu|zur|zum|de|del|della|der|den|dem|di|da|dos|du|la|le|el|al|ben|bin|ibn|abu|abd|ter|ten|y|und)$/i;
const MONATE = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
const jahr4 = j => { j = String(j); if (j.length === 4) return +j; const jetzt = new Date().getFullYear() % 100; return +j <= jetzt ? 2000 + +j : 1900 + +j; };
const gueltig = d => d.d >= 1 && d.d <= 31 && d.m >= 1 && d.m <= 12;
const monat = t => { const f = falten(t).replace(/[^a-z]/g, '').replace(/^maerz/, 'marz'); return MONATE.findIndex(m => f.startsWith(m)) + 1; };

// Alle Datumsangaben in einem Text finden: [{a, b, d, m, j, kurz}]  (kurz = Jahr mit zwei Ziffern)
const DATUM = [
  [/(?<!\d)(\d{1,2})\s?[.,\/\-]\s?(\d{1,2})\s?[.,\/\-]\s?(\d{4}|\d{2})(?!\d)/g, m => ({ d: +m[1], m: +m[2], j: jahr4(m[3]), kurz: m[3].length === 2 })],
  [/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, m => ({ d: +m[3], m: +m[2], j: +m[1] })],
  [/(?<!\d)(\d{1,2})\s?\.?\s?(jan|feb|mär|maer|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)\p{L}*\.?\s?(\d{4}|\d{2})(?!\d)/giu, m => ({ d: +m[1], m: monat(m[2]), j: jahr4(m[3]), kurz: m[3].length === 2 })]
];
function datumsangaben(s) {
  const R = [];
  for (const [re, f] of DATUM) { re.lastIndex = 0; let m; while ((m = re.exec(s))) { const d = f(m); if (gueltig(d)) R.push({ a: m.index, b: m.index + m[0].length, ...d }); } }
  return R;
}
function datumEintrag(t) {
  const g = datumsangaben(t); if (g.length) return g.map(({ d, m, j }) => ({ d, m, j }));
  const z = t.replace(/\D/g, '');
  if (z.length === 8 || z.length === 6) { const d = { d: +z.slice(0, 2), m: +z.slice(2, 4), j: jahr4(z.slice(4)) }; if (gueltig(d)) return [d]; }
  return [];
}

// Kurze Wörter (unter 4 Buchstaben, z. B. „Li“) müssen genau passen, sonst träfe „Li“ auch „SGB II“
const kurzRoh = t => { const f = falten(t).replace(/[^\p{L}]/gu, ''); return f.length < 4 ? f : ''; };
const teil = t => ({ ziel: form(t), roh: kurzRoh(t) });
const NUR_PARTIKEL = /^(von|van|vom|zu|zur|zum|de|del|della|der|den|dem|da|dos|ter|ten|abu|abd|bin|ibn|und|y)$/i;

// Ein Name: „Max Müller“, „Müller, Max“, „Max von der Heide“ oder nur „Max“
function nameAuftraege(text) {
  let t = text;
  const k = t.split(',').map(x => x.trim()).filter(Boolean);
  if (k.length === 2) t = k[1] + ' ' + k[0];
  let w = t.split(/\s+/).filter(x => /\p{L}/u.test(x)); while (w.length > 1 && ANREDE.test(w[0])) w = w.slice(1);
  if (!w.length) return [];
  if (w.length === 1) return [{ art: 'wort', ...teil(w[0]), gross: true }];
  let i = w.length - 1; while (i > 1 && PARTIKEL.test(w[i - 1])) i--;
  if (i === 1 && NUR_PARTIKEL.test(w[0])) i = 0;                       // „von der Heide“: nur ein Nachname
  const nach = w.slice(i).join(' '), letzter = w[w.length - 1];
  if (!i) return [{ art: 'wort', ...teil(nach), gross: false }, ...(form(letzter).length >= 4 ? [{ art: 'wort', ...teil(letzter), gross: true }] : [])];
  // „El Amrani“, „Ben Müller“: das erste Wort kann Vorname oder Namensteil sein
  return [{ art: 'name', vor: w.slice(0, i).map(teil), nach: teil(nach), kern: i < w.length - 1 && form(letzter).length >= 4 ? teil(letzter) : null, allein: !PARTIKEL.test(w[0]) || /^(ben|al)$/i.test(w[0]) }];
}
const ETIKETT = /(nummer|nr|zeichen|konto|kennung|kennzeichen|id|iban|bic|az|kunde|kunden|vertrag|steuer|rechnung|akte|aktenz|versicherung|ausweis|pass|telefon|tel|fax|handy|mobil|privat|mein|meine|der|die|das)$/i;
function nummerAuftraege(text) {
  const w = text.replace(/\([^)\d]*\)/g, ' ').replace(/:/g, ' ').split(/\s+/).filter(x => /[\p{L}\d]/u.test(x));
  const a = w.findIndex(x => /\d/.test(x)); if (a < 0) return [];
  let b = w.length - 1; while (!/\d/.test(w[b])) b--;
  // Beschriftung davor und dahinter gehört nicht zur Nummer („Kundennummer 12345 Strom“), kurze Buchstaben schon („BG 12345“)
  const teilWort = x => x.replace(/[^\p{L}]/gu, '').length <= 3 && !ETIKETT.test(x.replace(/[^\p{L}]+$/u, ''));
  const kern = w.slice(a, b + 1).join(' '), vor = w.slice(0, a), nach = w.slice(b + 1);
  const V = vor.length && vor.every(teilWort) ? vor.join(' ') + ' ' : '', N = nach.length && nach.every(teilWort) ? ' ' + nach.join(' ') : '';
  const Z = new Set(); const rein = x => { const z = zahlForm(x); if (z) Z.add(z); };
  const varianten = x => {
    rein(x);
    // Bedarfsgemeinschaft: 35502//0012345 = 35502BG0012345
    if (/\d\s*\/\/\s*\d/.test(x)) rein(x.replace(/\/\//, 'BG')); if (/\d\s*BG\s*\d/i.test(x)) rein(x.replace(/BG/i, ''));
  };
  if (V || N) varianten(V + kern + N);
  if (!(V || N) || ziffern(kern) >= 4) varianten(kern);
  // Telefon: 0201 123456 = +49 201 123456
  const nur = kern.replace(/[^\d+]/g, '');
  if (!/\p{L}/u.test(kern) && nur.length >= 8) {
    let k = null;
    if (/^(\+49|0049)/.test(nur)) k = nur.replace(/^(\+49|0049)0?/, ''); else if (/^0[1-9]/.test(nur)) k = nur.slice(1);
    if (k) ['0', '49', '490', '0049'].forEach(v => Z.add(v + k));
  }
  return [...Z].map(ziel => ({ art: 'zahl', ziel, ziffern: ziffern(kern), punkt: /\d[.,:]\d/.test(kern), iban: /^[a-z]{2}\s?\d{2}/i.test(kern) && ziel.length >= 15 }));
}
function adressAuftraege(text) {
  const A = [];
  for (const teilText of text.split(',').map(x => x.trim()).filter(Boolean)) {
    const p = teilText.match(/^(.*?)(?:\b[A-Z]{1,2}[-\s])?(?<!\d)(\d{5})(?!\d)\s*(.*)$/);
    if (p) {
      if (p[1].trim()) A.push(...adressAuftraege(p[1]));
      A.push({ art: 'plz', ziel: zahlForm(p[2]), ort: form(p[3].replace(/\(.*$/, '')) });
      continue;
    }
    // Straße + erste Hausnummer; „Hinterhaus“, „2. OG“ dahinter ist für die Suche egal. „17. Juni“ ist keine Hausnummer
    const s = teilText.match(/^(.*?\p{L}.*?)\s*(?<!\d)(\d{1,4})(?!\d)(?!\.\s*\p{L})/u);
    if (s) A.push({ art: 'strasse', ziel: form(s[1]), nr: s[2] });
    else if (/\p{L}/u.test(teilText)) A.push(/(stra(ß|ss)e|str\.?|weg|platz|allee|gasse|ring|damm|ufer)$/i.test(teilText) ? { art: 'strasse', ziel: form(teilText), nr: '' } : { art: 'wort', ...teil(teilText), gross: gross(teilText) });
    else A.push(...nummerAuftraege(teilText));
  }
  return A;
}
function sonstAuftraege(text) {
  if (!/@/.test(text) && ziffern(text) >= 3) return nummerAuftraege(text);
  return form(text) ? [{ art: 'wort', ...teil(text), gross: !/@/.test(text) && gross(text) }] : [];
}

// Liste -> [{ feld, text, auftraege, problem }]
function uebersetzen(liste) {
  const E = []; const L = liste || {};
  const rein = (feld, text, auftraege, problem) => E.push({ feld, text, auftraege, problem: problem || '' });
  for (const z of zeilen(L.namen)) {
    // „Max Müller, Anna Müller“ in einer Zeile = zwei Namen; „Müller, Max“ = einer
    const k = z.split(',').map(x => x.trim()).filter(Boolean);
    const teile = k.length > 2 || (k.length === 2 && k.some(x => x.split(/\s+/).length > 1) && !PARTIKEL.test(k[0].split(/\s+/)[0]) && k.every(x => x.split(/\s+/).length > 1)) ? k : [z];
    for (const t of teile) { const a = nameAuftraege(t); rein('namen', t, a, a.length ? '' : 'Das ist kein Name.'); }
  }
  for (const z of zeilen(L.geburt)) { const d = datumEintrag(z); rein('geburt', z, d.map(x => ({ art: 'datum', ...x })), d.length ? '' : 'Datum nicht erkannt. Schreib es so: 07.01.1986'); }
  for (const z of zeilen(L.adressen)) { const a = adressAuftraege(z); rein('adressen', z, a, a.length ? '' : 'Adresse nicht erkannt.'); }
  for (const z of zeilen(L.nummern).flatMap(x => x.split(',')).map(x => x.trim()).filter(Boolean)) { const a = nummerAuftraege(z); rein('nummern', z, a, a.length ? '' : 'Hier fehlt die Nummer selbst. Schreib sie so ab, wie sie im Brief steht.'); }
  for (const z of zeilen(L.sonstiges)) { const a = sonstAuftraege(z); rein('sonstiges', z, a, a.length ? '' : 'Eintrag nicht erkannt.'); }
  return E;
}

// ---------- Eine Seite vorbereiten ----------
// Zeilen bilden: Wörter, die auf gleicher Höhe stehen
function toRows(words) {
  const ws = words.slice().sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)); const rows = [];
  for (const w of ws) {
    const yc = (w.y0 + w.y1) / 2, h = w.y1 - w.y0; let r = null, bd = 1e9;
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i--) { const d = Math.abs(yc - rows[i].yc); if (d < Math.min(h, rows[i].h) * 0.6 && d < bd) { bd = d; r = rows[i]; } }
    if (r) { r.w.push(w); r.yc = (r.yc * (r.w.length - 1) + yc) / r.w.length; } else rows.push({ w: [w], yc, h });
  }
  rows.sort((a, b) => a.yc - b.yc);
  rows.forEach(r => r.w.sort((a, b) => a.x0 - b.x0));
  return rows.map(r => r.w);
}
// Zeile in Abschnitte teilen (große Lücke = andere Spalte) und durchsuchbar machen
function abschnitte(row) {
  const A = []; let cur = [];
  for (const w of row) { const v = cur[cur.length - 1]; if (v && w.x0 - v.x1 > Math.max(v.y1 - v.y0, w.y1 - w.y0) * 2.5) { A.push(cur); cur = []; } cur.push(w); }
  if (cur.length) A.push(cur);
  return A.map(suchbar);
}
function suchbar(ws) {
  const bau = machForm => {
    let s = ''; const von = [], start = new Set(), ende = new Set();
    ws.forEach((w, i) => {
      // Grenzen: Satzzeichen und Wechsel zwischen Buchstaben und Ziffern
      for (const q of stuecke(w.t)) {
        const f = machForm(q); if (!f) continue; start.add(s.length); for (let k = 0; k < f.length; k++) von.push(i); s += f; ende.add(s.length);
      }
    });
    return { s, von, start, ende };
  };
  let roh = ''; const pos = ws.map(w => { const a = roh.length; roh += w.t + ' '; return [a, a + w.t.length]; });
  return { ws, W: bau(wortForm), Z: bau(zahlForm), roh, pos };
}
const sicherheit = (ws, i, j) => { let c = 1; for (let k = i; k <= j; k++) c = Math.min(c, ws[k].c === undefined ? 1 : ws[k].c); return c; };

// Ziel in einem Abschnitt suchen -> [[erstes Wort, letztes Wort], …]
function suche(A, F, ziel, immerUngenau) {
  const R = []; if (!ziel) return R;
  let ab = -1;
  while ((ab = F.s.indexOf(ziel, ab + 1)) >= 0) if (F.start.has(ab) && F.ende.has(ab + ziel.length)) R.push([F.von[ab], F.von[ab + ziel.length - 1], true]);
  const k = ziel.length < 5 ? 0 : ziel.length < 9 ? 1 : 2; if (!k) return R;
  const K = [];
  for (const a of F.start) for (let n = Math.max(1, ziel.length - k); n <= ziel.length + k; n++) {
    const b = a + n; if (!F.ende.has(b)) continue; const i = F.von[a], j = F.von[b - 1];
    if (!immerUngenau && sicherheit(A.ws, i, j) >= SICHER) continue;
    const d = abstand(F.s.slice(a, b), ziel, k); if (d <= k) K.push([i, j, d]);
  }
  // ähnlichste Stelle zuerst, nichts doppelt belegen
  for (const [i, j] of K.sort((x, y) => x[2] - y[2])) if (!R.some(r => r[0] <= j && r[1] >= i)) R.push([i, j, false]);
  return R;
}

// ---------- Aufträge ausführen ----------
// Wörter, die nach einem Vornamen stehen können, ohne ein Nachname zu sein („Für Max Kindergeld“, „Vorname Max Geschlecht“)
const KEIN_NAME = /^(herrn?|frau|familie|name|vorname|nachname|geburtsname|geschlecht|geburts\p{L}*|geb|geboren|alter|männlich|weiblich|divers|anschrift|adresse|wohnort|ort|plz|telefon|tel|handy|mobil|e|mail|email|datum|betrag|eur|euro|summe|anteil|bedarf|regelbedarf|mehrbedarf|unterkunft|miete|heizung|monat|monate|jahr|jahre|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|kind|kinder|sohn|tochter|vater|mutter|eltern|bruder|schwester|partner|partnerin|ehemann|ehefrau|person|personen|schüler|schülerin|schule|klasse|kita|kindergarten|student|kunde|kundin|mieter|mieterin|patient|patientin|versicherter|versicherte|arbeit|arbeitgeber|arbeitslosengeld|bürgergeld|unterhalt|leistung|leistungen|einkommen|lohn|gehalt|rente|konto|iban|bic|bank|vertrag|antrag|anträge|bescheid|termin|uhr|akte|fall|kosten|hilfe|schutz|anspruch|beginn|ende|status|religion|nationalität|staats\p{L}*|familienstand|ledig|verheiratet|steuer|steuerklasse|nr|id|ab|bis|seit|von|vom|zum|zur|in|im|am|an|auf|aus|bei|mit|und|oder|sowie|für|ist|hat|wird|wurde|sie|er|es|ihr|ihre|ihren|wir|die|der|das|den|dem|des|ein|eine|bitte|gesamt|beleg|unterlagen|nachweis|zeugnis|impfung|arzt|ärztin|krankenkasse|untersuchung|behandlung|diagnose|beklagte[rn]?|kläger(in)?|zeuge|zeugin|schuldner(in)?|gläubiger(in)?|betroffene[rn]?|antragsteller(in)?|\p{L}{2,}(ung|ungen|keit|heit|schaft|geld|gelder|datum|nummer|zeichen|name|bescheid|antrag|vertrag|betrag|kosten|zeit|tag|beitrag|konto|stelle|amt|kasse|hilfe|platz|karte|ausweis|beginn|ende|leistung|rente|pflicht))$/iu;
const VORNAME_FELD = /^(vor|ruf)name[n]?:?$/i;
const nachnameMoeglich = w => gross(w.t) && !KEIN_NAME.test(w.t.replace(/[^\p{L}]+$/u, '').replace(/^[^\p{L}]+/u, ''));
// Straßen und Schulen, die nach jemandem heißen („Max-Planck-Straße“), sind keine Personen
const heisstNach = t => /-/.test(t) && /(stra(ß|ss)e|str|platz|weg|allee|ring|schule|gymnasium|institut|haus|stiftung)[.,;]*$/i.test(t);

// Ein Wort oder einen Namensteil finden, auch mit Genitiv-s („Mustermanns Antrag“)
function sucheTeil(A, t) {
  const L = [...suche(A, A.W, t.ziel), ...(t.ziel.length >= 4 ? suche(A, A.W, t.ziel + 's').filter(r => r[2]) : [])];
  return t.roh ? L.filter(([i, j]) => A.ws.slice(i, j + 1).some(w => stuecke(w.t).some(s => falten(s) === t.roh)) || j > i) : L;
}
const lies = {
  wort(A, t, treffer) {
    for (const [i, j] of sucheTeil(A, t)) if ((!t.gross || gross(A.ws[i].t) || /@/.test(A.ws[i].t)) && !heisstNach(A.ws[j].t)) treffer(i, j);
  },
  name(A, t, treffer) {
    const { ws } = A, F = ws.map(w => form(w.t)), ok = i => (gross(ws[i].t) || /@/.test(ws[i].t)) && !heisstNach(ws[i].t);
    const vorn = new Set(); for (const v of t.vor) for (const [i, j] of sucheTeil(A, v)) if (ok(i)) for (let k = i; k <= j; k++) vorn.add(k);
    const unsicher = w => (w.c === undefined ? 1 : w.c) < SICHER;
    const istVor = i => ws[i] && (vorn.has(i) || t.vor.some(v => (F[i].length === 1 && F[i] === v.ziel[0] && gross(ws[i].t)) || (gross(ws[i].t) && unsicher(ws[i]) && aehnlich(F[i], v.ziel))));
    const nach = [...sucheTeil(A, t.nach), ...(t.kern ? sucheTeil(A, t.kern) : [])];
    const fertig = new Set();
    for (const [i, j] of nach) {
      if (!ok(i) && !(j > i && ok(j))) continue;
      let a = i, b = j;
      // davor: Vorname, höchstens ein zweiter Vorname dazwischen („Max Peter Mustermann“)
      for (let k = i - 1; k >= 0 && k >= i - 2; k--) { if (istVor(k)) { a = k; while (istVor(a - 1)) a--; break; } if (!nachnameMoeglich(ws[k]) || /[,;:.]$/.test(ws[k].t) || k === i - 2) break; }
      if (a < i && /[,;:.]$/.test(ws[a].t) && F[a].length > 1) a = i;
      for (let k = j + 1; k <= j + 3 && istVor(k); k++) b = k;
      for (let k = a; k <= b; k++) fertig.add(k);
      treffer(a, b);
    }
    for (const i of vorn) {
      if (fertig.has(i) || !(t.allein || /@/.test(ws[i].t))) continue;
      const n = ws[i + 1] || A.weiter;
      // gleicher Vorname, aber anderer Nachname = andere Person -> bleibt lesbar
      const andere = n && !vorn.has(i + 1) && nachnameMoeglich(n) && !/[,;:.!?)]$/.test(ws[i].t) && !/@/.test(ws[i].t) && !(ws[i - 1] && VORNAME_FELD.test(ws[i - 1].t)) && form(n.t) !== t.nach.ziel;
      if (!andere) treffer(i, i);
      else if (ws[i + 1] && unsicher(n) && aehnlich(F[i + 1], t.nach.ziel)) treffer(i, i + 1);               // Nachname schlecht gelesen
    }
  },
  zahl(A, t, treffer) {
    const kurz = t.ziel.length < 7;
    for (const [i, j, genau] of suche(A, A.Z, t.ziel, t.iban)) {
      const text = A.ws.slice(i, j + 1).map(w => w.t).join('');
      if (ziffern(text) < Math.ceil(t.ziffern * 0.6)) continue;                        // „soll“ ist keine 5011
      if (kurz && !genau) continue;
      if (kurz && !t.punkt && /\d[.,:]\d/.test(text)) continue;                       // „45.130,00 EUR“ und „12.34 Uhr“ sind keine Nummern
      if (kurz && j > i) {                                                             // Stück aus einer längeren Nummer?
        const nur = w => w && /^\d+$/.test(w.t); if (nur(A.ws[i - 1]) || nur(A.ws[j + 1])) continue;
      }
      treffer(i, j);
    }
  },
  plz(A, t, treffer) {
    lies.zahl(A, { ziel: t.ziel, ziffern: 5 }, (i, j) => {
      let b = j;
      if (t.ort) { let s = ''; for (let k = j + 1; k < A.ws.length && k <= j + 5; k++) { s += form(A.ws[k].t); if (s === t.ort || (s.length >= 4 && abstand(s, t.ort, 1) <= 1)) { b = k; break; } if (s.length > t.ort.length + 1) break; } }
      treffer(i, b);
    });
  },
  strasse(A, t, treffer) {
    const { ws } = A;
    for (const [i, j] of suche(A, A.W, t.ziel)) {
      if (!ws.slice(i, j + 1).some(w => gross(w.t))) continue;
      const klebt = ws[j].t.match(/\p{L}\.?(\d+)\s?[a-zA-Z]?$/u); const n = ws[j + 1];
      const nr = klebt ? klebt[1] : n && (n.t.match(/^(\d{1,4})(?:[a-zA-Z]?|[-\/].*)[,.;)]?$/) || [])[1];
      if (nr && t.nr && nr !== t.nr && (klebt ? ws[j] : n).c >= SICHER) continue;       // sicher andere Hausnummer = andere Adresse
      if (nr && t.nr && nr !== t.nr && n && n.c === undefined) continue;
      let b = j; if (nr && !klebt) { b = j + 1; const z = ws[j + 2]; if (z && /^[a-hA-H][,.]?$/.test(z.t)) b = j + 2; }
      treffer(i, b);
    }
  },
  datum(A, t, treffer) {
    const wo = (a, b) => { const I = []; A.pos.forEach((p, i) => { if (p[0] < b && p[1] > a) I.push(i); }); if (I.length) treffer(I[0], I[I.length - 1]); };
    for (const g of datumsangaben(A.roh)) if (g.d === t.d && g.m === t.m && (g.j === t.j || (g.kurz && g.j % 100 === t.j % 100))) wo(g.a, g.b);
    const z2 = n => String(n).padStart(2, '0');
    for (const ziel of [z2(t.d) + z2(t.m) + t.j, t.j + z2(t.m) + z2(t.d)]) lies.zahl(A, { ziel: zahlForm(ziel), ziffern: 8 }, treffer);
  }
};

let E = [];
function setze(liste) { E = uebersetzen(liste); }

// Schwärzt auf einer Seite alles, was auf der Liste steht. w.hit = Nummern der gefundenen Einträge
function detect(p) {
  for (const w of p.words) w.hit = [];
  const merke = (w, n) => { if (!w.hit.includes(n)) w.hit.push(n); };
  p.treffer = E.map(() => 0);
  const S = p.rowsW.map(abschnitte);
  const rechts = Math.max(0, ...p.words.map(w => w.x1)), links = Math.min(rechts, ...p.words.map(w => w.x0));
  // Fortsetzung eines Abschnitts in der nächsten Zeile darunter
  const darunter = (A, r) => {
    const l = A.ws[A.ws.length - 1], a0 = A.ws[0], h = l.y1 - l.y0;
    for (let k = r + 1; k < S.length && k <= r + 2; k++) for (const N of S[k]) {
      const n0 = N.ws[0], nl = N.ws[N.ws.length - 1];
      if (n0.y0 - l.y1 < h * 1.2 && n0.y0 > l.y0 && Math.abs(n0.x0 - a0.x0) < h * 4 && nl.x1 > a0.x0) return N;
    }
    return null;
  };
  // Alle Einträge in einem Abschnitt suchen. ueber: nur Treffer, die über den Zeilenumbruch hinweggehen
  const lauf = (A, ueber) => E.forEach((e, n) => {
    const gez = new Set();
    for (const t of e.auftraege) {
      if (ueber && t.art === 'plz') continue;
      lies[t.art](A, t, (i, j) => {
        if (ueber && !ueber(i, j)) return;
        const neu = ueber ? !A.ws.slice(i, j + 1).some(w => w.hit.includes(n)) : ![...gez].some(k => k >= i && k <= j);
        for (let k = i; k <= j; k++) { gez.add(k); merke(A.ws[k], n); }
        if (neu) p.treffer[n]++;
      });
    }
  });
  S.forEach((teile, r) => teile.forEach(A => {
    const N = darunter(A, r), l = A.ws[A.ws.length - 1];
    A.weiter = N && l.x1 > rechts - (rechts - links) * 0.15 ? N.ws[0] : null;      // Text läuft in der nächsten Zeile weiter
    lauf(A);
    if (!N) return;
    if (/\p{L}-$/u.test(l.t) && /^\p{Ll}/u.test(N.ws[0].t)) {                         // getrennt: „Muster-“ / „mann“
      const beide = { ...l, t: l.t.slice(0, -1) + N.ws[0].t, hit: [...l.hit] }, m = A.ws.length - 1;
      lauf(suchbar([...A.ws.slice(0, -1), beide, ...N.ws.slice(1, 8)]), (i, j) => i <= m && j >= m);
      for (const n of beide.hit) { merke(l, n); merke(N.ws[0], n); }
    } else {                                                                          // umgebrochen: IBAN, Datum, Name über zwei Zeilen
      const a = A.ws.slice(-8), b = N.ws.slice(0, 8); lauf(suchbar([...a, ...b]), (i, j) => i < a.length && j >= a.length);
    }
  }));
}

const isOn = w => w.user !== undefined ? w.user : !!(w.hit && w.hit.length);
const inBox = (m, x, y) => x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1;
// Rechtecke, die geschwärzt werden (Wörter einer Zeile werden zu einem Balken verbunden)
function rectsOf(p) {
  const R = [];
  for (const row of p.rowsW) {
    let cur = null;
    for (const w of row) {
      if (!isOn(w)) { cur = null; continue; }
      const h = w.y1 - w.y0, pad = Math.max(2, h * 0.12), px = Math.max(3, h * 0.2);
      const r = [w.x0 - px, w.y0 - pad, w.x1 + px, w.y1 + pad];
      if (cur && r[0] - cur[2] < h * 1.2) { cur[0] = Math.min(cur[0], r[0]); cur[1] = Math.min(cur[1], r[1]); cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.max(cur[3], r[3]); }
      else { cur = r; R.push(cur); }
    }
  }
  for (const m of p.manual) R.push([m.x0, m.y0, m.x1, m.y1]);
  return R;
}
G.Regeln = { FELDER, uebersetzen, setze, eintraege: () => E, detect, toRows, rectsOf, isOn, inBox };
})(typeof self !== 'undefined' ? self : globalThis);
