/* DatenSchutzSchild – Schwärz-Regeln. Läuft nur auf dem Gerät, sendet nichts.
   Grundsatz: Geschwärzt wird NUR, was der Nutzer in seine Liste eingetragen hat. Die App rät nicht.
   Fast gleiche Wörter („Mistermann“ statt „Mustermann“) werden nur gelb markiert: Der Nutzer entscheidet.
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
const langForm = t => falten(t).replace(/[^\p{L}\d]/gu, '').replace(/stra(ss?|b|8)e$/, 'str').replace(/[0158i]/g, c => ALS_BUCHSTABE[c]);   // wie wortForm, aber „ue“ bleibt „ue“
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
// Wie abstand, aber zwei vertauschte Buchstaben zählen als EIN Fehler („Mustemrann“)
function tippfehler(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let u = null, v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i]; let mn = i;
    for (let j = 1; j <= b.length; j++) {
      n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n[j] = Math.min(n[j], u[j - 2] + 1);
      if (n[j] < mn) mn = n[j];
    }
    if (mn > max + 1) return max + 1;
    u = v; v = n;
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
const teil = t => ({ ziel: form(t), roh: kurzRoh(t), txt: t, lang: stuecke(t).map(langForm).join(''), eigen: String(t).split(/\s+/).filter(heisstNach).map(form) });   // eigen: Wörter im Eintrag, die wie ein Gebäude klingen („Meyer-Althaus“)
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
    if (s) A.push({ art: 'strasse', ziel: form(s[1]), nr: s[2], txt: s[1] });
    else if (/\p{L}/u.test(teilText)) A.push(/(stra(ß|ss)e|str\.?|weg|platz|allee|gasse|ring|damm|ufer)$/i.test(teilText) ? { art: 'strasse', ziel: form(teilText), nr: '', txt: teilText } : { art: 'wort', ...teil(teilText), gross: gross(teilText) });
    else A.push(...nummerAuftraege(teilText));
  }
  return A;
}
function sonstAuftraege(text) {
  const ganz = form(text) ? [{ art: 'wort', ...teil(text), gross: !/@/.test(text) && gross(text), klein: true }] : [];
  if (/@/.test(text) || ziffern(text) < 3) return ganz;
  // „Kita Sonnenblume 123“: der ganze Text zählt. Die Nummer allein wird ab 5 Ziffern schwarz, kürzere werden nur gefragt
  const worte = text.split(/\s+/).some(x => { const b = x.replace(/[^\p{L}]/gu, ''); return b.length >= 4 && !/\d/.test(x) && !ETIKETT.test(b); });
  const nummer = nummerAuftraege(text);
  return !worte ? nummer : [...ganz, ...nummer.map(a => a.ziffern >= 5 ? a : { ...a, frag: true })];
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
  // F: jedes Wort vereinheitlicht · klar: alles sicher gelesen, dann braucht es keine Suche nach Lesefehlern
  return { ws, W: bau(wortForm), Z: bau(zahlForm), lang() { return this.L = this.L || bau(langForm); }, roh, pos, F: ws.map(w => form(w.t)), klar: ws.every(w => w.c === undefined || w.c >= SICHER) };
}
// Schneller Vorab-Test: Welche Zeichen kommen vor? Zu verschieden = kann nicht fast gleich sein (spart fast die ganze Rechenzeit)
const bit = c => { const k = c.charCodeAt(0); return 1 << (k >= 97 ? (k - 97) % 26 : 26 + k % 6); };
const zeichen = t => { let m = 0; for (const c of t) m |= bit(c); return m; };
const anzahlBits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const zuVerschieden = (F, a, n, Z, max) => { F.bits = F.bits || Array.from(F.s, bit); let m = 0; for (let x = a; x < a + n; x++) m |= F.bits[x]; return anzahlBits(m ^ Z) > max; };
const sicherheit = (ws, i, j) => { let c = 1; for (let k = i; k <= j; k++) c = Math.min(c, ws[k].c === undefined ? 1 : ws[k].c); return c; };

// Ziel in einem Abschnitt suchen -> [[erstes Wort, letztes Wort], …]
function suche(A, F, ziel, immerUngenau) {
  const R = []; if (!ziel) return R;
  let ab = -1;
  while ((ab = F.s.indexOf(ziel, ab + 1)) >= 0) if (F.start.has(ab) && F.ende.has(ab + ziel.length)) R.push([F.von[ab], F.von[ab + ziel.length - 1], true]);
  const k = ziel.length < 5 ? 0 : ziel.length < 9 ? 1 : 2; if (!k || (!immerUngenau && A.klar)) return R;
  const K = [], Z = zeichen(ziel);
  for (const a of F.start) for (let n = Math.max(1, ziel.length - k); n <= ziel.length + k; n++) {
    const b = a + n; if (!F.ende.has(b) || zuVerschieden(F, a, n, Z, 2 * k)) continue; const i = F.von[a], j = F.von[b - 1];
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
// … außer der Eintrag selbst heißt so
const gebaeude = (t, ...teile) => { if (!heisstNach(t)) return false; const f = form(t); return !teile.some(x => x && x.eigen.some(e => abstand(e, f, 2) <= 2)); };

// Ein Wort oder einen Namensteil finden, auch mit Genitiv-s („Mustermanns Antrag“)
function sucheTeil(A, t) {
  const L = [...suche(A, A.W, t.ziel), ...(t.ziel.length >= 4 ? suche(A, A.W, t.ziel + 's').filter(r => r[2]) : [])];
  return t.roh ? L.filter(([i, j]) => A.ws.slice(i, j + 1).some(w => stuecke(w.t).some(s => falten(s) === t.roh)) || j > i) : L;
}
// Hausnummer hinter dem Straßennamen, auch „Musterstraße Nr. 12“. Passt die Zahl hinter „Nr.“ nicht, ist es vielleicht eine Rechnungsnummer: dann zählt sie nicht
function hausnummer(ws, j, soll) {
  const klebt = ws[j].t.match(/\p{L}\.?(\d+)\s?[a-zA-Z]?$/u), wort = /^(haus)?(nr|no|nummer)\.?:?$/i, zahl = w => w && (w.t.match(/^(\d{1,4})[a-zA-Z]?[,.;)]?$/) || [])[1];
  const bei = ws[j + 2] && soll && wort.test(ws[j + 1].t) && zahl(ws[j + 2]) === soll ? j + 2 : j + 1, n = ws[bei];
  const nr = klebt ? klebt[1] : n && ((soll && n.t.match(/^(?:haus)?nr\.?(\d{1,4})[a-zA-Z]?[,.;)]?$/i) || [])[1] === soll && soll ? soll : (n.t.match(/^(\d{1,4})(?:[a-zA-Z]?|[-\/].*)[,.;)]?$/) || [])[1]);
  return { klebt, n, nr, bei };
}
const lies = {
  wort(A, t, treffer) {
    for (const [i, j] of sucheTeil(A, t)) if ((!t.gross || gross(A.ws[i].t) || /@/.test(A.ws[i].t)) && !gebaeude(A.ws[j].t, t)) treffer(i, j);
  },
  name(A, t, treffer) {
    const { ws, F } = A, ok = i => (gross(ws[i].t) || /@/.test(ws[i].t)) && !gebaeude(ws[i].t, t.nach, ...t.vor);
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
    if (t.frag) return;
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
      const { klebt, n, nr, bei } = hausnummer(ws, j, t.nr);
      if (nr && t.nr && nr !== t.nr && (klebt ? ws[j] : n).c >= SICHER) continue;       // sicher andere Hausnummer = andere Adresse
      if (nr && t.nr && nr !== t.nr && n && n.c === undefined) continue;
      let b = j; if (nr && !klebt) { b = bei; const z = ws[bei + 1]; if (z && /^[a-hA-H][,.]?$/.test(z.t)) b = bei + 1; }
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

// ---------- Fast gleiche Wörter: nur fragen, nie von selbst schwärzen ----------
// Ein Zeichen Unterschied, bei langen Wörtern (ab 9 Buchstaben) zwei. Kurze Wörter nur, wenn der Rest des Namens daneben steht.
const stufe = n => n < 5 ? 0 : n < 9 ? 1 : 2;
const kahl = t => String(t).replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
const ohnePh = t => t.replace(/ph/g, 'f');                    // Stephan = Stefan
const unterschied = (a, b, k) => Math.max(1, tippfehler(ohnePh(a), ohnePh(b), k));
function sucheFast(F, ziel, k) {                                // -> [[erstes Wort, letztes Wort, Unterschied], …]
  const R = []; if (!k) return R; const Z = zeichen(ziel), max = 2 * k + (/ph|f/.test(ziel) ? 3 : 0);
  for (const a of F.start) for (let n = Math.max(2, ziel.length - k - 1); n <= ziel.length + k + 1; n++) {
    if (!F.ende.has(a + n) || zuVerschieden(F, a, n, Z, max)) continue;
    const t = F.s.slice(a, a + n); if (t === ziel) continue;    // genau gleich: darüber haben die Regeln oben schon entschieden
    const d = unterschied(t, ziel, k); if (d <= k) R.push([F.von[a], F.von[a + n - 1], d]);
  }
  return R;
}
// Alltagswörter („Kunde“ bei „Kunze“) nicht fragen, außer der Eintrag ist selbst so ein Wort
const alltag = (ws, i, j, txt) => i === j && KEIN_NAME.test(kahl(ws[i].t)) && !KEIN_NAME.test(kahl(txt));
// Ein Name oder Wort. Aus zwei Wörtern zusammengesetzt („Es sei“ = „Essel“) nur bei langen oder mehrteiligen Einträgen
// kurz = auch sehr kurze Wörter (ab 3 Buchstaben), der Aufrufer prüft dann die Nachbarwörter
function fastTeil(A, t, kurz) {
  const { ws } = A, knapp = kurz && !stufe(t.lang.length) && t.lang.length >= 3 ? 1 : 0;
  const L = []; for (const [F, z] of t.lang !== t.ziel ? [[A.W, t.ziel], [A.lang(), t.lang]] : [[A.W, t.ziel]]) {
    const k = stufe(z.length) || knapp; L.push(...sucheFast(F, z, k)); if (z.length >= 4) L.push(...sucheFast(F, z + 's', k).filter(([, j]) => /s[^\p{L}]*$/iu.test(ws[j].t)));
  }
  // Ein Wort zu viel dabei („Mistermann Az“)? Dann zählt die kürzere Stelle
  const kuerzer = (i, j, d) => i < j && [A.F.slice(i, j), A.F.slice(i + 1, j + 1)].some(x => { const s = x.join(''); return s === t.ziel || unterschied(s, t.ziel, d) <= d; });
  return L.filter(([i, j, d]) => (i === j || t.ziel.length >= 9 || stuecke(t.txt).length > 1) && ws.slice(i, j + 1).every(w => /\p{L}/u.test(w.t)) && !kuerzer(i, j, d) && !gebaeude(ws[j].t, t) && !alltag(ws, i, j, t.txt));
}
// Genau gleich, aber klein geschrieben („max mustermann“, „www.mustermann-bau.de“): nur fragen, denn „klein“ und „lang“ sind auch normale Wörter
const kleinStellen = (A, t) => sucheTeil(A, t).filter(([i, j, genau]) => genau && !gross(A.ws[i].t) && !/@/.test(A.ws[i].t) && !gebaeude(A.ws[j].t, t) && !alltag(A.ws, i, j, ''));
// Nachnamen, die klein geschrieben normale Wörter sind. Sie werden nur gefragt, wenn der Vorname daneben steht
const KLEINWORT = /^(schnell|ehrlich|gro(ß|ss)|klein|lang|kurz|schwarz|wei(ß|ss)|braun|rot|gr(ü|ue)n|grau|gelb|blau|stark|reich|ernst|fr(ö|oe)hlich|lustig|k(ü|ue)hn|lieb|sanft|h(ü|ue)bsch|sch(ö|oe)n|breit|dick|d(ü|ue)nn|hoch|tief|frei|freundlich|still|scharf|spitz|s(ü|ue)(ß|ss)|bitter|kalt|warm|hei(ß|ss)|hart|weich|flei(ß|ss)ig|treu|fromm|gut|besser|b(ö|oe)s|wild|munter|redlich|sicher|krumm|rund|golden|selig|danke|gern|heute|morgen|immer|ganz|halb|sieben|voll|leer|fertig|wunderlich|eilig|richtig|jung|alt|neu|klug|gerecht|heilig|sauer|sauber|billig|wichtig|bekannt|gesund|krank|m(ü|ue)de|lebendig|langsam|bereit|einfach|zufrieden)(e[rnsm]?)?$/i;
const imNetzwort = w => /[\p{L}\d][._\/-]\p{L}/u.test(w.t);
const fast = {
  wort(A, t, frage) {
    if (t.gross) for (const [i, j] of kleinStellen(A, t)) if (t.klein ? t.ziel.length >= 4 : (t.ziel.length >= 6 && !KLEINWORT.test(kahl(A.ws[i].t))) || (t.ziel.length >= 4 && imNetzwort(A.ws[i]))) frage(i, j, 1);
    for (const [i, j, d] of fastTeil(A, t)) if (!t.gross || gross(A.ws[i].t) || /@/.test(A.ws[i].t)) frage(i, j, d);
  },
  name(A, t, frage) {
    const { ws, F } = A, ok = i => !!ws[i] && (gross(ws[i].t) || /@/.test(ws[i].t)) && !gebaeude(ws[i].t, t.nach, ...t.vor);
    const genau = T => { const S = new Set(); for (const v of T) for (const [i, j] of sucheTeil(A, v)) if (ok(i) || ok(j)) for (let k = i; k <= j; k++) S.add(k); return S; };
    const vorn = genau(t.vor), hinten = genau(t.kern ? [t.nach, t.kern] : [t.nach]);
    // Steht der Vorname daneben (genau, als Buchstabe oder fast gleich), reichen auch kurze Wörter: „Max Beek“ bei „Max Beck“
    const nahVor = i => ok(i) && !alltag(ws, i, i, '') && t.vor.some(v => Math.min(v.ziel.length, F[i].length) >= 3 && unterschied(F[i], v.ziel, 1) <= 1);
    const istVor = i => ok(i) && (vorn.has(i) || nahVor(i) || t.vor.some(v => F[i].length === 1 && F[i] === v.ziel[0]));
    const kleinVor = new Set(t.vor.flatMap(v => kleinStellen(A, v)).flatMap(([i, j]) => [i, j]));
    for (const z of t.kern ? [t.nach, t.kern] : [t.nach]) for (const [i, j] of kleinStellen(A, z)) {
      const da = x => kleinVor.has(x) || vorn.has(x); let a = i, b = j;
      while (da(a - 1)) a--; if (a === i && (/,$/.test(ws[j].t) || kleinVor.has(b + 1))) while (da(b + 1)) b++;
      if (a < i || b > j || (z.ziel.length >= 6 && !KLEINWORT.test(kahl(ws[i].t))) || (z.ziel.length >= 4 && imNetzwort(ws[i]))) frage(i, j, 1, a, b);
    }
    const trennt = i => /[;:.]$/.test(ws[i].t) && F[i].length > 1;
    for (const z of t.kern ? [t.nach, t.kern] : [t.nach]) {
      const k = stufe(z.lang.length);
      for (const [i, j, d] of fastTeil(A, z, true)) {
        if (!ok(i) && !(j > i && ok(j))) continue;
        let a = i, b = j;
        while (istVor(a - 1) && !trennt(a - 1) && !/,$/.test(ws[a - 1].t)) a--;
        if (a === i && vorn.has(i - 2) && nachnameMoeglich(ws[i - 1]) && !trennt(i - 1) && !trennt(i - 2)) a = i - 2;      // „Max Peter Mistermann“
        if (/,$/.test(ws[j].t) || a === i) while (b < j + 3 && istVor(b + 1) && !trennt(b)) b++;
        if (k || a < i || b > j) frage(i, j, d, a, b);
      }
    }
    for (const v of t.vor) {
      for (const i of hinten) for (const n of [i - 1, i + 1]) if (ws[n] && !hinten.has(n) && !vorn.has(n) && nahVor(n) && !trennt(Math.min(i, n)) && (n < i || /,$/.test(ws[i].t))) frage(n, n, 1);
      if (!t.allein) continue;
      for (const [i, j, d] of fastTeil(A, v)) {
        if (!ok(i)) continue;
        const n = ws[j + 1] || A.weiter;                        // anderer Nachname dahinter = andere Person
        if (n && nachnameMoeglich(n) && !/[,;:.!?)]$/.test(ws[j].t) && !(ws[i - 1] && VORNAME_FELD.test(ws[i - 1].t)) && !hinten.has(j + 1)) continue;
        frage(i, j, d);
      }
    }
  },
  strasse(A, t, frage) {
    // Straße stimmt, Hausnummer um ein Zeichen anders: Lesefehler oder Nachbarhaus? Fragen
    if (t.nr) for (const [i, j, genau] of suche(A, A.W, t.ziel)) {
      const { klebt, nr, bei } = hausnummer(A.ws, j, t.nr); if (genau && nr && nr !== t.nr && Math.max(nr.length, t.nr.length) > 1 && tippfehler(nr, t.nr, 1) === 1 && A.ws.slice(i, j + 1).some(w => gross(w.t))) frage(i, klebt ? j : bei, 1);
    }
    const { ws } = A, L = t.ziel.replace(/str$/, '').length, k = stufe(L);
    for (const [i, j, d] of sucheFast(A.W, t.ziel, k || (L >= 3 ? 1 : 0))) {
      if (!ws.slice(i, j + 1).some(w => gross(w.t)) || !/\p{L}/u.test(ws[j].t) || alltag(ws, i, j, t.txt)) continue;
      const { klebt, nr, bei } = hausnummer(ws, j, t.nr);
      if (nr && t.nr ? nr !== t.nr : !k) continue;             // andere Hausnummer = andere Adresse
      frage(i, j, d, i, nr && !klebt ? bei : j);
    }
  },
  // Nummern: nur ein Fehler. Bei 5 bis 7 Ziffern muss die Länge stimmen, und Beträge oder Postleitzahlen zählen nicht
  zahl(A, t, frage) {
    if (t.frag) { lies.zahl(A, { ...t, frag: false }, (i, j) => frage(i, j, 1)); return; }
    if (t.iban || t.ziffern < 5) return; const kurz = t.ziffern < 8; const nur = w => w && /^\d+$/.test(w.t);
    for (const [i, j, d] of sucheFast(A.Z, t.ziel, 1)) {
      const text = A.ws.slice(i, j + 1).map(w => w.t).join(' ');
      if (kurz) {
        const n = A.ws[j + 1];
        if (ziffern(text) !== t.ziffern || (!t.punkt && /\d[.,:]\d/.test(text)) || (n && /^(€|eur|euro)/i.test(n.t)) || (t.ziffern === 5 && n && nachnameMoeglich(n))) continue;
      }
      if (ziffern(text) < t.ziffern - 1 || datumsangaben(text).length || nur(A.ws[i - 1]) || nur(A.ws[j + 1])) continue;
      frage(i, j, d);
    }
  },
  // Geburtsdatum mit einem Zahlendreher. Daten aus den letzten zwei Jahren sind meist Briefdaten: nur fragen, wenn „geb.“ davor steht
  datum(A, t, frage) {
    const z = x => String(x.d).padStart(2, '0') + String(x.m).padStart(2, '0') + x.j;
    for (const g of datumsangaben(A.roh)) {
      if (g.kurz || tippfehler(z(g), z(t), 1) !== 1 || (g.j > new Date().getFullYear() - 2 && !/geb/i.test(A.roh.slice(Math.max(0, g.a - 25), g.a)))) continue;
      const I = []; A.pos.forEach((p, i) => { if (p[0] < g.b && p[1] > g.a) I.push(i); }); if (I.length) frage(I[0], I[I.length - 1], 1, I[0], I[I.length - 1], 'd' + z(g));
    }
  }
};
// Antworten des Nutzers, gelten für das ganze Dokument: Schlüssel -> true (schwärzen) / false (nicht)
const ANTWORT = new Map();

let E = [];
function setze(liste) { E = uebersetzen(liste); }

// Schwärzt auf einer Seite alles, was auf der Liste steht. w.hit = Nummern der gefundenen Einträge
function detect(p) {
  for (const w of p.words) { w.hit = []; w.fast = []; }
  const nochmal = [];       // alle durchsuchten Abschnitte, für die Suche nach fast gleichen Wörtern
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
    lauf(A); nochmal.push([A]);
    if (!N) return;
    if (/\p{L}-$/u.test(l.t) && /^\p{Ll}/u.test(N.ws[0].t)) {                         // getrennt: „Muster-“ / „mann“
      const beide = { ...l, t: l.t.slice(0, -1) + N.ws[0].t, hit: [...l.hit], aus: [l, N.ws[0]] }, m = A.ws.length - 1;
      const B = suchbar([...A.ws.slice(0, -1), beide, ...N.ws.slice(1, 8)]), ueber = (i, j) => i <= m && j >= m;
      lauf(B, ueber); nochmal.push([B, ueber]);
      for (const n of beide.hit) { merke(l, n); merke(N.ws[0], n); }
    } else {                                                                          // umgebrochen: IBAN, Datum, Name über zwei Zeilen
      const a = A.ws.slice(-8), b = N.ws.slice(0, 8), B = suchbar([...a, ...b]), ueber = (i, j) => i < a.length && j >= a.length;
      lauf(B, ueber); nochmal.push([B, ueber]);
    }
  }));
  fastGleiche(p, nochmal);
}

// Schlüssel einer Frage: gleiche Schreibweise (groß/klein und Satzzeichen egal) = gleiche Frage. Nichts anderes zusammenwerfen!
const schluessel = t => falten(t).replace(/[^\p{L}\d]/gu, '');
// Sucht fast gleiche Wörter. Ergebnis: p.fast = [{ key, text, d, kern: [Wörter], alle: [mit Vorname], n: [Nummern der Einträge] }], w.fast = [Schlüssel]
function fastGleiche(p, abschnitteAlle) {
  const K = [];
  for (const [A, ueber] of abschnitteAlle) E.forEach((e, n) => {
    for (const t of e.auftraege) if (fast[t.art]) fast[t.art](A, t, (i, j, d, a = i, b = j, key) => {
      if (ueber && !ueber(a, b)) return;
      const echt = (x, y) => A.ws.slice(x, y + 1).flatMap(w => w.aus || [w]);
      const kern = echt(i, j); if (kern.every(w => w.hit.length)) return;                // ist schon schwarz
      const text = kahl(A.ws.slice(i, j + 1).map(w => w.t).join(' '));
      K.push({ key: key || schluessel(text), text, d, kern, alle: echt(a, b), n: [n] });
    });
  });
  p.fast = [];
  for (const k of K.sort((x, y) => x.d - y.d || y.alle.length - x.alle.length)) {
    const da = p.fast.find(f => f.kern.some(w => k.kern.includes(w)));                  // dieselbe Stelle nur einmal fragen
    if (da) { if (!da.n.includes(k.n[0])) da.n.push(k.n[0]); continue; }
    p.fast.push(k); for (const w of k.alle) if (!w.fast.includes(k.key)) w.fast.push(k.key);
  }
}
const antworte = (key, wert) => { if (wert === undefined) ANTWORT.delete(key); else ANTWORT.set(key, wert); };
const vergiss = nurNein => { for (const [k, v] of [...ANTWORT]) if (!nurNein || !v) ANTWORT.delete(k); };
// Gelb = der Nutzer muss noch entscheiden
const offeneFragen = w => w.user === undefined && !isOn(w) ? (w.fast || []).filter(k => !ANTWORT.has(k)) : [];
// „Max Beek“ gefunden? Dann gehört auch „Herr Beek“ auf jeder anderen Seite dazu: gleiche Schreibweise = gleiche Frage
function verknuepfen(seiten) {
  const M = new Map(); for (const s of seiten) for (const f of s.fast || []) if (f.kern.length === 1 && /\p{L}/u.test(f.text) && !M.has(f.key)) M.set(f.key, f);
  if (M.size) for (const s of seiten) for (const w of s.words) {
    if (w.hit.length || !gross(w.t)) continue; if (w.schl === undefined) w.schl = schluessel(w.t);
    const f = M.get(w.schl); if (!f || w.fast.includes(f.key)) continue;
    w.fast.push(f.key); s.fast.push({ ...f, kern: [w], alle: [w] });
  }
}
// Alle Fragen über alle Seiten, jedes Wort nur einmal: [{ key, text, d, n, anzahl, stellen: [{ seite, vor, mitte, nach }], antwort, offen }]
function fragen(seiten) {
  verknuepfen(seiten);
  const M = new Map();
  seiten.forEach((s, nr) => (s.fast || []).forEach(f => {
    let g = M.get(f.key);
    if (!g) M.set(f.key, g = { key: f.key, text: f.text, d: f.d, n: [], anzahl: 0, stellen: [], seiten: [], antwort: ANTWORT.get(f.key), offen: false });
    if (g.stellen.length < 20) {                                  // Umgebung der Stelle, gleiche Sätze nur einmal
      const z = s.rowsW.find(r => r.includes(f.kern[0])) || f.kern, a = z.indexOf(f.kern[0]), b = Math.max(a, z.indexOf(f.kern[f.kern.length - 1]));
      const T = (x, y) => z.slice(Math.max(0, x), y).map(w => w.t).join(' '), st = { seite: nr, vor: T(a - 4, a), mitte: T(a, b + 1), nach: T(b + 1, b + 5) };
      if (!g.stellen.some(x => x.vor === st.vor && x.nach === st.nach)) g.stellen.push(st);
    }
    if (!g.seiten.includes(nr)) g.seiten.push(nr);
    g.anzahl++; f.n.forEach(n => { if (!g.n.includes(n)) g.n.push(n); }); if (f.alle.some(w => offeneFragen(w).includes(f.key))) g.offen = true;
  }));
  return [...M.values()];
}
// Wort von Hand umschalten. Entspricht das Ergebnis der Automatik, wird nichts festgehalten (sonst bliebe es später trotz Eintrag lesbar)
function umschalten(w) { const soll = !isOn(w); w.user = undefined; if (isOn(w) !== soll) w.user = soll; }

const isOn = w => w.user !== undefined ? w.user : !!(w.hit && w.hit.length) || (w.fast || []).some(k => ANTWORT.get(k) === true);
const inBox = (m, x, y) => x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1;
// Rechtecke, die geschwärzt werden (Wörter einer Zeile werden zu einem Balken verbunden)
function balken(p, an) {
  const R = [];
  for (const row of p.rowsW) {
    let cur = null;
    for (const w of row) {
      if (!an(w)) { cur = null; continue; }
      const h = w.y1 - w.y0, pad = Math.max(2, h * 0.12), px = Math.max(3, h * 0.2);
      const r = [w.x0 - px, w.y0 - pad, w.x1 + px, w.y1 + pad];
      if (cur && r[0] - cur[2] < h * 1.2) { cur[0] = Math.min(cur[0], r[0]); cur[1] = Math.min(cur[1], r[1]); cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.max(cur[3], r[3]); }
      else { cur = r; R.push(cur); }
    }
  }
  return R;
}
const rectsOf = p => [...balken(p, isOn), ...p.manual.map(m => [m.x0, m.y0, m.x1, m.y1])];
const gelbeOf = p => balken(p, w => offeneFragen(w).length > 0);      // nur für die Anzeige, kommt nie in die Datei
G.Regeln = { FELDER, uebersetzen, setze, eintraege: () => E, detect, toRows, rectsOf, gelbeOf, isOn, inBox, fragen, offeneFragen, antworte, vergiss, umschalten };
})(typeof self !== 'undefined' ? self : globalThis);
