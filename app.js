/* DatenSchutzSchild – Bedienung (Start, Liste, Prüfen, Ergebnis). Alles auf dem Gerät. */
(function () {
'use strict';
const VERSION = '2.8';
const $ = s => document.querySelector(s);
const MAX_SEITEN = 100;

// ---------- Gespeicherte Liste (nur auf diesem Gerät) ----------
const lade = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const speichere = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const LEER = () => ({ namen: '', geburt: '', adressen: '', nummern: '', sonstiges: '' });
// Angaben aus Version 1 übernehmen, damit nichts neu getippt werden muss
function uebernehmen() {
  const m = lade('dss2-me', null) || {}, l = lade('dss2-liste', []) || [], L = LEER();
  const z = (...x) => x.map(y => String(y || '').trim()).filter(Boolean).join('\n');
  L.namen = z([m.vorname, m.nachname].filter(Boolean).join(' '), ...l.map(x => String(x).replace(/\*/g, '')));
  L.geburt = z(m.geb);
  L.adressen = z([m.strasse, [m.plz, m.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  L.nummern = z(m.nummern); L.sonstiges = z(m.gebort);
  if (Object.values(L).some(Boolean) && speichere('dss3-liste', L)) try { ['dss2-me', 'dss2-liste', 'dss2-einst', 'dss2-auto', 'dss2-me-spaeter'].forEach(k => localStorage.removeItem(k)); } catch (e) { }
  return L;
}
let LISTE = Object.assign(LEER(), lade('dss3-liste', null) || uebernehmen());
const anzahlEintraege = () => Regeln.uebersetzen(LISTE).filter(e => !e.problem).length;

// ---------- Zustand ----------
let seiten = [];          // fertige Seiten
let akt = 0;              // aktuelle Seite in „Prüfen“
let arbeitet = false;
let kameraOffen = false;

// ---------- Kleine Helfer ----------
let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 3800); }
function zeige(id) { ['start', 'pruefen', 'ergebnis'].forEach(x => $('#' + x).hidden = x !== id); const f = document.activeElement; if (f && f !== document.body && f.blur) f.blur(); window.scrollTo(0, 0); }
function arbeit(an, titel, text, anteil) { $('#arbeit').hidden = !an; if (titel) $('#aTitel').textContent = titel; $('#aText').textContent = text || ''; $('#aBalken').style.width = Math.round((anteil || 0) * 100) + '%'; }
let wl = null;
async function wachAn() { try { wl = await navigator.wakeLock.request('screen'); } catch (e) { } }
function wachAus() { try { wl && wl.release(); } catch (e) { } wl = null; }
function status(klasse, text) { const s = $('#status'); s.className = 'status ' + klasse; $('#statusText').textContent = text; }
const el = (tag, klasse, text) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (text !== undefined) e.textContent = text; return e; };

// ---------- Meine Liste ----------
const NAMEN = { namen: 'Namen', geburt: 'Geburtsdaten', adressen: 'Adressen', nummern: 'Nummern', sonstiges: 'Sonstiges' };
function listeZeigen() {
  const n = anzahlEintraege();
  $('#liTitel').textContent = n ? n + (n === 1 ? ' Eintrag' : ' Einträge') : 'Noch leer';
  $('#liInfo').textContent = n ? 'Das wird geschwärzt' : 'Trag zuerst deine Daten ein';
  startTexte();
}
// Sind noch Seiten offen, kommt Neues dazu. Das steht dann auch auf den Knöpfen
function startTexte() {
  const da = seiten.length > 0; $('#scanText').textContent = da ? 'Weiteren Brief fotografieren' : anzahlEintraege() ? 'Brief fotografieren' : 'Meine Daten eintragen';
  $('#btnPdf').textContent = da ? 'PDFs dazu' : 'PDFs öffnen'; $('#btnFoto').textContent = da ? 'Fotos dazu' : 'Fotos auswählen';
}
// Vorlesehilfe und Tastatur landen im geöffneten Blatt und danach wieder beim Knopf
let vorher = null;
const fokus = id => { vorher = document.activeElement; $(id).focus({ preventScroll: true }); }, fokusZurueck = () => { if (vorher && vorher.isConnected && vorher.focus) vorher.focus({ preventScroll: true }); vorher = null; };
let listeGemerkt = '';
const feld = k => $('#li-' + k);
const eingabe = () => { const L = LEER(); for (const k of Regeln.FELDER) L[k] = feld(k).value.trim(); return L; };
function problemeZeigen(E) { for (const k of Regeln.FELDER) $('#lp-' + k).textContent = E.filter(e => e.feld === k && e.problem).map(e => '„' + e.text + '“: ' + e.problem).join(' '); }
function listeAuf() {
  for (const k of Regeln.FELDER) feld(k).value = LISTE[k] || '';
  problemeZeigen([]); listeGemerkt = ''; $('#gefBlatt').hidden = $('#fastBlatt').hidden = true; $('#liBlatt').hidden = false; $('#liBlatt .karte').scrollTop = 0; fokus('#liKopf');
}
$('#btnListe').onclick = listeAuf;
$('#liAbbrechen').onclick = () => {
  const alt = LEER(); for (const k in alt) alt[k] = String(LISTE[k] || '').trim();
  if (JSON.stringify(eingabe()) !== JSON.stringify(alt) && !confirm('Änderungen an der Liste verwerfen?')) return;
  $('#liBlatt').hidden = true; fokusZurueck(); updateVersuchen();
};
$('#liSichern').onclick = () => {
  const vorher = JSON.stringify(LISTE); LISTE = eingabe(); if (JSON.stringify(LISTE) !== vorher) Regeln.vergiss(true);      // neue Liste: „Nicht schwärzen“ nochmal fragen
  const ok = speichere('dss3-liste', LISTE); listeZeigen();
  if (seiten.length) { if (JSON.stringify(LISTE) !== vorher) seiten.forEach(s => { s.ok = ''; }); Kern.alleNeuPruefen(seiten, LISTE); if (!$('#pruefen').hidden) geaendert(); }
  const E = Regeln.uebersetzen(LISTE), fehler = E.filter(e => e.problem), jetzt = JSON.stringify(LISTE);
  if (fehler.length && listeGemerkt !== jetzt) {        // einmal hinweisen, beim zweiten „Sichern“ schließen
    listeGemerkt = jetzt; problemeZeigen(E); $('#lp-' + fehler[0].feld).scrollIntoView({ block: 'center' }); return;
  }
  $('#liBlatt').hidden = true; fokusZurueck(); updateVersuchen();
  toast(ok ? 'Gespeichert, nur auf diesem Gerät.' : 'Speichern ging nicht. Die Liste gilt nur, bis du die App schließt.');
};
$('#btnAllesLoeschen').onclick = () => {
  if (!confirm('Deine ganze Liste von diesem Gerät löschen?')) return;
  try { localStorage.removeItem('dss3-liste'); } catch (e) { }
  LISTE = LEER(); seiten.forEach(s => { s.ok = ''; }); if (seiten.length) Kern.alleNeuPruefen(seiten, LISTE); listeZeigen(); toast('Gelöscht.');
};
$('#btnLog').onclick = async () => {
  const t = 'DatenSchutzSchild ' + VERSION + ' · ' + navigator.userAgent + '\n' + (Kern.LOG.join('\n') || 'Keine Fehler.');
  try { await navigator.clipboard.writeText(t); toast('Kopiert.'); } catch (e) { toast('Kopieren ging nicht. Mach bitte einen Screenshot.'); }
};
$('#klappLog').addEventListener('toggle', () => { $('#logText').textContent = Kern.LOG.length ? Kern.LOG.join('\n') : 'Keine Fehler.'; });

function wartetZeigen() { const n = seiten.length; $('#wartet').hidden = !n; $('#wartetText').textContent = n === 1 ? '1 Seite ist offen.' : n + ' Seiten sind offen.'; startTexte(); }
function pruefenAuf() { $('#toast').hidden = true; durchsehen(false); spaeter = false; zeige('pruefen'); seiteZeigen(); }
$('#btnVerwerfen').onclick = () => { if (confirm(seiten.length === 1 ? 'Die offene Seite verwerfen?' : 'Alle ' + seiten.length + ' offenen Seiten verwerfen?')) neuesDokument(); };
$('#btnZurPruefung').onclick = () => { if (seiten.length) pruefenAuf(); };

// ---------- Foto aufnehmen und Dateien öffnen ----------
// Es wird die normale iPhone-Kamera benutzt: volle Schärfe, du drückst selbst auf den Auslöser.
// zielBrief: Neue Fotos gehören zu diesem Brief. Sonst sind sie ein eigener
let zielBrief = 0;
function fotografieren() {
  if (arbeitet) return;
  if (!anzahlEintraege() && !seiten.length) { listeAuf(); return; }
  Kern.LESER.stopp();      // Speicher frei machen, solange die Kamera offen ist
  kameraOffen = true; $('#inKamera').click();
}
for (const id of ['inKamera', 'inFoto', 'inPdf', 'inOrdner']) {      // solange eine Auswahl offen ist, lädt kein Update die App neu
  $('#' + id).addEventListener('click', e => {
    if (id !== 'inKamera' && !anzahlEintraege() && !seiten.length) { e.preventDefault(); listeAuf(); toast('Trag zuerst ein, was geschwärzt werden soll.'); return; }
    kameraOffen = true;
  });
  $('#' + id).addEventListener('cancel', () => { kameraOffen = false; zielBrief = 0; updateVersuchen(); });
}
$('#btnScan').onclick = () => { zielBrief = 0; fotografieren(); };
$('#btnPlus').onclick = () => { if (arbeitet) return; $('#dazuBlatt').hidden = false; fokus('#dazuKopf'); };
const dazuZu = () => { $('#dazuBlatt').hidden = true; fokusZurueck(); };
$('#dazuZu').onclick = dazuZu; const dazuWahl = (id, zu, los) => { $(id).onclick = () => { dazuZu(); zielBrief = zu && seite() ? seite().brief : 0; los(); }; };
dazuWahl('#dazuFoto', true, fotografieren); dazuWahl('#dazuBilder', true, () => $('#inFoto').click());
dazuWahl('#neuFoto', false, fotografieren); dazuWahl('#neuBilder', false, () => $('#inFoto').click()); dazuWahl('#dazuPdf', false, () => $('#inPdf').click());
$('#btnPdf').onclick = () => $('#inPdf').click(); $('#btnFoto').onclick = () => { zielBrief = 0; $('#inFoto').click(); };
for (const id of ['inKamera', 'inFoto']) $('#' + id).addEventListener('change', e => {
  kameraOffen = false; const alle = e.target.files.length, files = [...e.target.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || '')); e.target.value = '';
  const fremd = alle - files.length, hinweis = fremd ? [fremd === 1 ? 'Eine Datei ist kein Bild und wurde nicht übernommen.' : fremd + ' Dateien sind keine Bilder und wurden nicht übernommen.'] : [];
  if (files.length) verarbeiten(files.map(f => ({ art: 'foto', blob: f })), hinweis); else { if (fremd) alert(hinweis[0]); updateVersuchen(); }
});
for (const id of ['inPdf', 'inOrdner']) $('#' + id).addEventListener('change', e => {
  kameraOffen = false; const files = [...e.target.files]; e.target.value = ''; if (files.length && !arbeitet) sammelDazu(files); else updateVersuchen();
});

// ---------- PDFs sammeln: in mehreren Schritten auswählen, dann alles auf einmal lesen ----------
// Das iPhone nimmt in der Dateiauswahl beim Antippen sofort EINE Datei. Darum wird hier gesammelt, bis alles da ist
let sammel = [], zaehlt = false, briefNr = 0;
const istPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''), istBild = f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || '');
function sammelDazu(files) {
  let doppelt = 0, fremd = 0;
  for (const f of files.sort((x, y) => (x.webkitRelativePath || x.name).localeCompare(y.webkitRelativePath || y.name, 'de', { numeric: true }))) {
    if (/^\./.test(f.name || '')) continue;                                  // versteckte Systemdateien in Ordnern
    if (!istPdf(f) && !istBild(f)) { fremd++; continue; }
    if (sammel.some(x => x.datei.name === f.name && x.datei.size === f.size && (!x.datei.webkitRelativePath || !f.webkitRelativePath || x.datei.webkitRelativePath === f.webkitRelativePath))) { doppelt++; continue; }
    sammel.push({ datei: f, bild: !istPdf(f), seiten: istPdf(f) ? 0 : 1, fehler: '' });
  }
  if ($('#sammelBlatt').hidden) { $('#dazuBlatt').hidden = true; $('#sammelBlatt').hidden = false; $('#sammelBlatt .karte').scrollTop = 0; fokus('#sammelKopf'); }
  const m = []; if (doppelt) m.push(doppelt === 1 ? 'Eine Datei war schon in der Liste.' : doppelt + ' Dateien waren schon in der Liste.'); if (fremd) m.push(fremd === 1 ? 'Eine Datei ist keine PDF und wurde weggelassen.' : fremd + ' Dateien sind keine PDFs und wurden weggelassen.');
  $('#sammelInfo').textContent = m.join(' '); sammelZeigen(); sammelZaehlen();
}
// Seiten zählen: immer nur eine PDF offen, sonst wird der Speicher bei 30 Dateien knapp
async function sammelZaehlen() {
  if (zaehlt) return; zaehlt = true;
  try {
    for (let x; (x = sammel.find(x => !x.seiten && !x.fehler));) {
      try { const d = await pdfAuf(x.datei); x.seiten = d.numPages; pdfZu(d); if (!x.seiten) x.fehler = 'ist leer.'; }
      catch (e) { Kern.log('PDF öffnen: ' + (e && (e.name + ' ' + e.message))); x.fehler = e && e.name === 'PasswordException' ? 'hat ein Passwort.' : e && e.message === 'zu langsam' ? 'antwortet nicht. Ist sie schon ganz auf dem Handy?' : 'lässt sich nicht öffnen.'; }
      sammelZeigen();
    }
  } finally { zaehlt = false; sammelZeigen(); }
}
// Hängt eine Datei (zum Beispiel noch nicht aus der iCloud geladen), geht es nach 25 Sekunden ohne sie weiter
const pdfAuf = datei => { const p = Kern.pdfOeffnen(datei); let zeit, spaet = false; return Promise.race([p, new Promise((_, n) => { zeit = setTimeout(() => { spaet = true; n(new Error('zu langsam')); }, 25000); })]).finally(() => { clearTimeout(zeit); if (spaet) p.then(pdfZu, () => { }); }); };
const pdfZu = d => { try { const l = d && d.loadingTask; l && l.destroy && l.destroy(); } catch (e) { } };
function sammelZeigen() {
  const L = $('#sammelListe'), gut = sammel.filter(x => x.seiten), n = gut.reduce((a, x) => a + x.seiten, 0), platz = MAX_SEITEN - seiten.length, offen = sammel.some(x => !x.seiten && !x.fehler); L.innerHTML = '';
  sammel.forEach(x => {
    const z = el('div', 'zeile'), t = el('span', 'text'), b = el('button', 'wz', '✕'); b.type = 'button'; b.setAttribute('aria-label', x.datei.name + ' herausnehmen');
    t.append(el('b', '', x.datei.name || 'PDF'), el('small', x.fehler ? 'schlecht' : '', x.fehler ? 'Wird weggelassen: ' + x.fehler : x.seiten ? x.seiten + (x.seiten === 1 ? ' Seite' : ' Seiten') : 'Wird geprüft …'));
    b.onclick = () => { sammel = sammel.filter(y => y !== x); sammelZeigen(); }; z.append(t, b); L.append(z);
  });
  if (!sammel.length) L.append(el('p', 'grau leer', 'Noch keine PDF ausgewählt.'));
  const zuViel = n > platz, riesig = gut.find(x => x.seiten > MAX_SEITEN), weg = sammel.filter(x => x.fehler);
  $('#sammelProblem').textContent = riesig ? '„' + riesig.datei.name + '“ hat ' + riesig.seiten + ' Seiten. Mehr als ' + MAX_SEITEN + ' schafft die App nicht. Nimm sie mit ✕ heraus.' : zuViel ? 'Zusammen sind das ' + n + ' Seiten. Es passen noch ' + Math.max(0, platz) + '. Nimm ein paar PDFs mit ✕ heraus und mach sie danach.' : weg.length ? wegText(weg) : '';
  $('#sammelLos').disabled = offen || !n || zuViel;
  $('#sammelLos').textContent = offen ? 'Einen Moment …' : !n ? 'Lesen' : (gut.length === 1 ? '1 Datei' : gut.length + ' Dateien') + ' lesen (' + n + (n === 1 ? ' Seite)' : ' Seiten)');
}
const wegText = W => (W.length === 1 ? 'Wird weggelassen: ' : W.length + ' Dateien werden weggelassen: ') + W.slice(0, 5).map(x => '„' + x.datei.name + '“ ' + x.fehler.replace(/\.$/, '')).join('; ') + (W.length > 5 ? ' …' : '');
function sammelSchliessen() { sammel = []; $('#sammelInfo').textContent = ''; $('#sammelListe').innerHTML = ''; $('#sammelBlatt').hidden = true; }
$('#sammelMehr').onclick = () => $('#inPdf').click(); $('#sammelOrdner').onclick = () => $('#inOrdner').click();
$('#sammelZu').onclick = () => { if (sammel.length > 1 && !confirm('Die Auswahl mit ' + sammel.length + ' Dateien verwerfen?')) return; sammelSchliessen(); fokusZurueck(); updateVersuchen(); };
$('#sammelLos').onclick = () => {
  const q = []; for (const x of sammel) if (x.seiten) { const brief = ++briefNr; for (let i = 1; i <= x.seiten; i++) q.push(x.bild ? { art: 'foto', blob: x.datei, brief } : { art: 'pdf', datei: x.datei, nr: i, brief }); }
  const merk = sammel, weg = merk.filter(x => x.fehler); sammelSchliessen();
  // Gleich am Anfang abgebrochen? Dann ist die Auswahl nicht verloren
  if (q.length) verarbeiten(q, weg.length ? [wegText(weg)] : []).then(neu => { if (abbruch && !neu) { sammel = merk; $('#sammelBlatt').hidden = false; sammelZeigen(); fokus('#sammelKopf'); } });
};

// ---------- Verarbeiten ----------
let abbruch = false;
// Restzeit schätzen, sobald ein paar Seiten durch sind
const rest = (i, n, t0) => { if (i < 3 || n < 8) return ''; const m = Math.ceil((Date.now() - t0) / i * (n - i) / 60000); return m > 1 ? ' · noch etwa ' + m + ' Min.' : ' · noch unter 1 Min.'; };
$('#aAbbrechen').onclick = () => { abbruch = true; Kern.LESER.stopp(); $('#aText').textContent = 'Wird abgebrochen …'; };
async function verarbeiten(quellen, hinweise = []) {
  if (arbeitet) { toast('Einen Moment, es wird noch gelesen.'); return; }
  const platz = Math.max(0, MAX_SEITEN - seiten.length), gewollt = quellen.length, vorher = seiten.length;
  if (gewollt > platz) { hinweise.push('Mehr als ' + MAX_SEITEN + ' Seiten auf einmal gehen nicht.'); quellen = quellen.slice(0, platz); }
  if (!quellen.length) { alert(hinweise.join('\n')); return; }
  arbeitet = true; abbruch = false; wachAn(); $('#aAbbrechen').hidden = false;
  const erste = seiten.length, n = quellen.length, t0 = Date.now(); let fehler = 0, doc = null, docVon = null;
  // Jede PDF ist ein eigener Brief, zusammen ausgewählte Fotos auch, außer sie gehören ausdrücklich zu einem offenen
  const ziel = zielBrief, fotoBrief = ziel || ++briefNr, schlecht = []; zielBrief = 0;
  try {
    for (let i = 0; i < n && !abbruch; i++) {
      const stand = (text, anteil) => { if (!abbruch) arbeit(true, n > 1 ? 'Seite ' + (i + 1) + ' von ' + n + rest(i, n, t0) : 'Brief wird gelesen', text, (i + (anteil || 0)) / n); };
      stand('', 0);
      try {
        const q = quellen[i];
        if (q.datei && docVon !== q.datei) { pdfZu(doc); doc = null; docVon = q.datei; doc = await pdfAuf(q.datei); }      // immer nur eine PDF offen
        if (q.datei) q.pdf = doc; if (q.art === 'pdf' && !q.pdf) throw new Error('PDF nicht offen');
        const s = await Kern.seiteVerarbeiten(q, LISTE, stand, () => abbruch); s.brief = q.brief || fotoBrief;
        if (abbruch) Kern.seiteFrei(s); else seiten.push(s);
      }
      catch (e) { if (!abbruch) { fehler++; const q = quellen[i], d = q.datei || q.blob; schlecht.push(d && d.name ? '„' + d.name + '“' + (q.nr ? ', Seite ' + q.nr : '') : 'Foto ' + (i + 1)); Kern.log('Seite ' + (i + 1) + ': ' + (e && e.message)); } }
      quellen[i] = null;
    }
  } finally {
    pdfZu(doc);
    Kern.LESER.stopp(); arbeit(false); $('#aAbbrechen').hidden = true; wachAus(); arbeitet = false;
  }
  if (fehler) hinweise.push((fehler === 1 ? 'Eine Seite konnte nicht geöffnet werden: ' : fehler + ' Seiten konnten nicht geöffnet werden: ') + schlecht.slice(0, 5).join('; ') + (fehler > 5 ? ' …' : ''));
  if (abbruch) hinweise.push('Du hast abgebrochen.');
  // Fehlt etwas, muss man es sehen: Das Fenster bleibt stehen, bis man „OK“ tippt
  const neu = seiten.length - vorher, melden = () => { if (hinweise.length && !(abbruch && !neu && hinweise.length === 1)) alert((neu < gewollt ? 'Achtung: Nur ' + neu + ' von ' + gewollt + (gewollt === 1 ? ' Seite' : ' Seiten') + ' übernommen.\n\n' : '') + hinweise.join('\n')); };
  if (!seiten.length) { zeige('start'); wartetZeigen(); melden(); updateVersuchen(); return neu; }
  // „Nicht schwärzen“ galt nur für die Briefe von vorhin: Steht das Wort auch in den neuen, wird neu gefragt
  if (neu) for (const f of Regeln.fragen(seiten)) if (f.antwort === false && f.seiten.some(i => i >= erste)) Regeln.antworte(f.key);
  akt = Math.min(erste, seiten.length - 1);
  if (ziel && neu) { const dazu = seiten.splice(erste), k = seiten.map(s => s.brief).lastIndexOf(ziel) + 1; seiten.splice(k, 0, ...dazu); akt = k; }
  pruefenAuf(); if (hinweise.length) setTimeout(melden, 60);
  return neu;
}

// ---------- Prüfen: Anzeige mit Zoomen ----------
const cv = $('#cv'), cx = cv.getContext('2d');          // unten: der Brief
const cb = $('#balken'), bx = cb.getContext('2d');       // darüber: Balken und Kasten (schnell neu gemalt, ohne den Brief)
let gemalt = '';
const finger = new Map(); let geste = null, zug = null, tipp = null;
let V = { s: 1, ox: 0, oy: 0 }, BILD = null, bildVon = null, modus = 'wort', durch = false, groesse = null, hg = '#d9e5ff';
const seite = () => seiten[akt];
const passend = () => { const s = seite(); return s && cv.clientWidth ? Math.min(cv.clientWidth / s.w, cv.clientHeight / s.h) : 1; };
const grenze = z => Math.max(passend(), Math.min(passend() * 10, z));
function begrenzen() {
  const s = seite(); if (!s) return; const vw = cv.clientWidth / V.s, vh = cv.clientHeight / V.s;
  V.ox = s.w <= vw ? (s.w - vw) / 2 : Math.max(0, Math.min(s.w - vw, V.ox));
  V.oy = s.h <= vh ? (s.h - vh) / 2 : Math.max(0, Math.min(s.h - vh, V.oy));
}
function einpassen() { const s = seite(); if (!s) return; V.s = passend(); V.ox = V.oy = 0; begrenzen(); groesse = { w: cv.clientWidth, h: cv.clientHeight, p: V.s }; }
// Punkt (mx,my) auf dem Bildschirm bleibt beim Zoomen an seiner Stelle
function zoomAuf(z, mx, my) { const ix = V.ox + mx / V.s, iy = V.oy + my / V.s; V.s = grenze(z); V.ox = ix - mx / V.s; V.oy = iy - my / V.s; begrenzen(); zeichne(); }
// Ändert sich die Größe der Anzeige (Leisten, Drehen), bleibt der Ausschnitt stehen
function groesseNeu() {
  if ($('#pruefen').hidden || !seite() || !cv.clientWidth) return;
  if (!groesse || !groesse.w) { einpassen(); zeichne(); return; }
  if (groesse.w === cv.clientWidth && groesse.h === cv.clientHeight) return;
  const mx = V.ox + groesse.w / V.s / 2, my = V.oy + groesse.h / V.s / 2, f = V.s / groesse.p;
  V.s = passend() * (f < 1.01 ? 1 : f); V.ox = mx - cv.clientWidth / V.s / 2; V.oy = my - cv.clientHeight / V.s / 2;
  groesse = { w: cv.clientWidth, h: cv.clientHeight, p: passend() }; geste = null; zug = null; begrenzen(); zeichne();
}
if (window.ResizeObserver) new ResizeObserver(groesseNeu).observe($('#buehne'));
window.addEventListener('resize', groesseNeu);

let zq = 0; function zeichne() { if (!zq) zq = requestAnimationFrame(() => { zq = 0; malen(); }); }
function malen() {
  const s = seite(); const d = Math.min(window.devicePixelRatio || 1, 3);
  const w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (!w || !h) return;
  const da = !!(s && BILD && bildVon === s.id), k = d * V.s, schnell = !!geste && !zug && (geste.art === 'zoom' || geste.bewegt);
  // Den Brief nur neu malen, wenn sich der Ausschnitt geändert hat. Antippen und Kasten brauchen das nicht.
  const soll = [w, h, hg, da && s.id, V.s, V.ox, V.oy, schnell].join('|');
  if (soll !== gemalt) {
    gemalt = soll;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = hg; cx.fillRect(0, 0, w, h);
    if (da) { cx.setTransform(k, 0, 0, k, -V.ox * k, -V.oy * k); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = schnell ? 'low' : 'high'; cx.drawImage(BILD, 0, 0, s.w, s.h); }
  }
  if (cb.width !== w || cb.height !== h) { cb.width = w; cb.height = h; }
  bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, w, h); if (!da) return;
  bx.setTransform(k, 0, 0, k, -V.ox * k, -V.oy * k);
  bx.fillStyle = durch ? 'rgba(0,0,0,.66)' : '#000';
  for (const r of Regeln.rectsOf(s)) bx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
  // Gelb = noch offen. Nur hier auf dem Bildschirm, die fertige Datei kennt kein Gelb
  bx.fillStyle = 'rgba(255,196,0,.45)'; for (const r of Regeln.gelbeOf(s)) bx.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
  if (zug && zug.x1 !== undefined) {
    const x = Math.min(zug.x, zug.x1), y = Math.min(zug.y, zug.y1), b = Math.abs(zug.x1 - zug.x), t = Math.abs(zug.y1 - zug.y);
    bx.fillStyle = 'rgba(0,122,255,.25)'; bx.fillRect(x, y, b, t); bx.strokeStyle = '#007aff'; bx.lineWidth = 2 / V.s; bx.strokeRect(x, y, b, t);
  }
}
function bildWeg() { if (BILD && BILD.close) BILD.close(); BILD = null; bildVon = null; }
function bildHolen() {
  const s = seite(); if (!s || bildVon === s.id) return;
  bildWeg(); bildVon = s.id;       // immer nur EIN großes Bild im Speicher
  Kern.bildFuerAnzeige(s.blob).then(b => { if (bildVon === s.id) { BILD = b; zeichne(); } else if (b.close) b.close(); })
    .catch(e => { Kern.log('Anzeige: ' + e.message); if (bildVon === s.id) bildVon = null; toast('Die Seite kann gerade nicht angezeigt werden.'); });
}
// Zurück aus einer anderen App: Das iPhone kann Bilder inzwischen aus dem Speicher geworfen haben -> frisch laden
function wiederDa() { if (document.hidden || $('#pruefen').hidden || !seite() || arbeitet) return; finger.clear(); geste = null; zug = null; gemalt = ''; bildVon = null; bildHolen(); zeichne(); }
document.addEventListener('visibilitychange', wiederDa); window.addEventListener('pageshow', e => { if (e.persisted) wiederDa(); });
function seiteZeigen() {
  const s = seite(); if (!s) return;
  hg = getComputedStyle($('#pruefen')).backgroundColor || hg; zug = null; geste = null; tipp = null; gemalt = ''; finger.clear();
  $('#pTitel').textContent = seiten.length === 1 ? 'Prüfen' : 'Seite ' + (akt + 1) + ' von ' + seiten.length;
  $('#btnVor').disabled = akt === 0; $('#btnNach').disabled = akt >= seiten.length - 1; $('#btnVor').hidden = $('#btnNach').hidden = seiten.length < 2;
  streifenZeigen(); geaendert(); einpassen(); bildHolen(); zeichne();
}
function geaendert() {
  const s = seite(); const w = $('#warnung'); w.hidden = !s.warn; w.textContent = s.warn || '';
  const G = Kern.gefunden(seiten).filter(g => !g.problem), ja = G.filter(g => g.n).length;
  $('#btnGefunden').className = 'gefunden' + (ja && ja === G.length ? ' gut' : '');      // grün nur, wenn wirklich alles gefunden wurde
  $('#gefText').textContent = !G.length ? 'Liste ist leer' : ja ? ja + ' von ' + G.length + ' gefunden' : 'Nichts gefunden';
  const n = Regeln.rectsOf(s).length; $('#zaehler').textContent = n + (n === 1 ? ' Stelle' : ' Stellen') + ' auf dieser Seite schwarz'; const BR = [...new Set(seiten.map(x => x.brief))]; if (BR.length > 1) $('#zaehler').textContent = 'Brief ' + (BR.indexOf(s.brief) + 1) + ' von ' + BR.length + ' · ' + n + (n === 1 ? ' Stelle' : ' Stellen') + ' schwarz';
  // Die Leiste bleibt nach dem Entscheiden stehen: So springt der Brief nicht, und man kann es sich anders überlegen
  const F = Regeln.fragen(seiten), offen = F.filter(f => f.offen).length, b = $('#btnFast'); b.hidden = !F.length; b.className = 'gefunden ' + (offen ? 'frage' : 'gut');
  $('#fastText').textContent = offen === 1 ? '1 Frage offen' : offen ? offen + ' Fragen offen' : 'Fragen geklärt';
  if (offen > offenVorher) spaeter = false; offenVorher = offen; frageZeigen(F.find(f => f.offen));
  zeichne();
}
// Die nächste offene Frage steht unten, wo sonst Werkzeuge und „PDF erstellen“ sind. Beide Teile sind immer gleich hoch, so springt der Brief nicht
let spaeter = false, offenVorher = 0, frageJetzt = null;
function frageZeigen(f) {
  const an = !!f && !spaeter; if (an && modus === 'kasten') setzeModus('wort', true);      // sonst ließe sich Gelb nicht antippen
  frageJetzt = an ? f : null; $('#frage').classList.toggle('weg', !an); $('#fertigTeil').classList.toggle('weg', an); if (!an) return;
  const E = Regeln.eintraege(), S = f.seiten.map(s => s + 1);
  $('#frWort').textContent = '„' + f.text + '“ schwärzen?'; $('#frWort').classList.toggle('lang', f.text.length > 12);
  $('#frText').textContent = 'In deiner Liste: ' + f.n.map(n => E[n] && E[n].text).filter(Boolean).join(', ') + ' · ' + f.anzahl + '-mal' + (S.includes(akt + 1) ? '' : ' auf Seite ' + S.slice(0, 3).join(', ') + (S.length > 3 ? ' …' : ''));
}
function frageAntwort(wert) {
  if (!frageJetzt) return; Regeln.antworte(frageJetzt.key, wert); geaendert(); kurzSperren();
}
function kurzSperren() {
  const u = $('.unten'); u.classList.add('kurzZu'); setTimeout(() => u.classList.remove('kurzZu'), 400);      // ein zweiter schneller Tipper trifft sonst schon den nächsten Knopf
}
$('#frJa').onclick = () => frageAntwort(true); $('#frNein').onclick = () => frageAntwort(false);
$('#frInfo').onclick = () => fastAuf(); $('#frSpaeter').onclick = () => { spaeter = true; geaendert(); kurzSperren(); };
$('#btnGefunden').onclick = () => {
  const L = $('#gefListe'); L.innerHTML = '';
  for (const g of Kern.gefunden(seiten)) {
    const z = el('div', 'zeile'), t = el('span', 'text'); t.append(el('b', '', g.text), el('small', '', g.problem || NAMEN[g.feld]));
    z.append(t, el('span', 'zahl' + (g.n ? ' ja' : ''), g.n ? g.n + '×' : 'nicht gefunden')); L.append(z);
  }
  if (!L.children.length) L.append(el('p', 'klein grau leer', 'In deiner Liste steht noch nichts.'));
  $('#gefBlatt').hidden = false; fokus('#gefKopf');
};

// ---------- Fast gleiche Wörter: du entscheidest, einmal für alle Stellen ----------
function fastAuf(vorFertig) {
  fastZeigen(); if (!$('#fastListe').children.length) return;
  $('#fastInfo').textContent = vorFertig ? 'Bitte entscheide noch bei diesen Wörtern. Danach tippst du wieder auf „PDF erstellen“.' : 'Diese Wörter sind fast wie deine Einträge. Deine Antwort gilt für alle offenen Briefe. Einzelne Stellen kannst du danach im Brief antippen.';
  $('#toast').hidden = true; $('#gefBlatt').hidden = true; $('#fastBlatt').hidden = false; $('#fastBlatt .karte').scrollTop = 0; fokus('#fastTitel');
}
function fastZeigen() {
  const L = $('#fastListe'), F = Regeln.fragen(seiten), E = Regeln.eintraege(); L.innerHTML = '';
  for (const f of F) {
    const k = el('div', 'frageKarte' + (f.offen ? '' : ' fertig')), w = el('p', 'wort', f.text + ' '), saetze = el('div', 'saetze'), wahl = el('div', 'wahl');
    w.append(el('small', '', f.anzahl + '× gefunden'));
    for (const st of f.stellen.slice(0, 4)) {                       // zeigt die Stellen, damit man verschiedene Personen erkennt
      const z = el('p', 'satz'); z.append(seiten.length > 1 ? 'S. ' + (st.seite + 1) + ': ' : '', st.vor ? '… ' + st.vor + ' ' : '', el('mark', '', st.mitte), st.nach ? ' ' + st.nach + ' …' : ''); saetze.append(z);
    }
    if (f.stellen.length > 4) saetze.append(el('p', 'satz grau', 'und weitere Stellen'));
    for (const [wert, text] of [[true, 'Schwärzen'], [false, 'Nicht schwärzen']]) {
      const b = el('button', f.antwort === wert ? 'an' : '', text); b.type = 'button'; b.setAttribute('aria-pressed', f.antwort === wert); b.setAttribute('aria-label', f.text + ': ' + text);
      b.dataset.k = f.key + '|' + wert;
      b.onclick = () => { Regeln.antworte(f.key, wert); geaendert(); fastZeigen(); const n = [...L.querySelectorAll('button')].find(x => x.dataset.k === b.dataset.k); if (n) n.focus({ preventScroll: true }); }; wahl.append(b);
    }
    k.append(w, el('p', 'liste', 'In deiner Liste: ' + f.n.map(n => E[n] && E[n].text).filter(Boolean).join(', ')), saetze, wahl); L.append(k);
  }
  const offen = F.filter(f => f.offen); $('#fastAlle').hidden = offen.length < 2; $('#fastZu').textContent = offen.length ? 'Schließen' : 'Weiter';
}
$('#btnFast').onclick = () => fastAuf();
$('#fastZu').onclick = () => { $('#fastBlatt').hidden = true; fokusZurueck(); };
$('#fastAlle').onclick = () => { Regeln.fragen(seiten).filter(f => f.offen).forEach(f => Regeln.antworte(f.key, true)); geaendert(); fastZeigen(); };
$('#gefZu').onclick = () => { $('#gefBlatt').hidden = true; fokusZurueck(); };
$('#gefListeAuf').onclick = listeAuf;
function streifenZeigen() {
  const st = $('#streifen'); st.hidden = seiten.length < 2; st.innerHTML = ''; if (st.hidden) return;
  seiten.forEach((s, i) => {
    const b = el('button', (i === akt ? 'akt' : '') + (s.warn ? ' warn' : '')); b.type = 'button'; b.dataset.i = i; b.setAttribute('aria-label', 'Seite ' + (i + 1));
    const im = new Image(); im.alt = ''; im.src = s.mini; b.append(im, el('i', '', i + 1)); st.append(b);
  });
  const a = st.querySelector('.akt'); if (a) st.scrollLeft = a.offsetLeft - st.clientWidth / 2 + a.offsetWidth / 2;
}
$('#streifen').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { akt = +b.dataset.i; seiteZeigen(); } });
$('#btnVor').onclick = () => { if (akt > 0) { akt--; seiteZeigen(); } };
$('#btnNach').onclick = () => { if (akt < seiten.length - 1) { akt++; seiteZeigen(); } };
function setzeModus(m, still) {
  modus = m; $('#mWort').setAttribute('aria-pressed', m === 'wort'); $('#mKasten').setAttribute('aria-pressed', m === 'kasten'); $('#mWort').classList.toggle('an', m === 'wort'); $('#mKasten').classList.toggle('an', m === 'kasten');
  if (!still) toast(m === 'wort' ? 'Wort antippen: schwarz oder wieder frei' : 'Mit einem Finger einen Kasten ziehen. Kasten antippen löscht ihn');
}
$('#mWort').onclick = () => setzeModus('wort'); $('#mKasten').onclick = () => setzeModus('kasten');
// Balken sind ganz schwarz wie in der Datei. „Durchsehen“ zeigt kurz, was darunter steht
function durchsehen(an) { durch = an; $('#btnVorschau').classList.toggle('an', an); $('#btnVorschau').setAttribute('aria-pressed', an); zeichne(); }
$('#btnVorschau').onclick = () => durchsehen(!durch);
$('#btnSeiteWeg').onclick = () => {
  if (!confirm(seiten.length === 1 ? 'Dieses Foto verwerfen?' : 'Nur diese Seite verwerfen?')) return;
  Kern.seiteFrei(seiten.splice(akt, 1)[0]); if (!seiten.length) { neuesDokument(); return; }
  akt = Math.min(akt, seiten.length - 1); seiteZeigen();
};
$('#btnZurueck').onclick = () => { zeige('start'); wartetZeigen(); };
$('#zPlus').onclick = () => zoomAuf(V.s * 1.6, cv.clientWidth / 2, cv.clientHeight / 2);
$('#zMinus').onclick = () => zoomAuf(V.s / 1.6, cv.clientWidth / 2, cv.clientHeight / 2);

// Finger: tippen, verschieben, mit zwei Fingern zoomen
const stelle = (x, y) => { const r = cv.getBoundingClientRect(); const mx = x - r.left, my = y - r.top; return { mx, my, x: V.ox + mx / V.s, y: V.oy + my / V.s }; };
function zweiFinger() { const [a, b] = [...finger.values()]; const m = stelle((a.x + b.x) / 2, (a.y + b.y) / 2); return { d: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)), ...m }; }
cv.addEventListener('pointerdown', e => {
  if (!seite() || (e.pointerType === 'mouse' && e.button)) return;
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  if (e.isPrimary) { finger.clear(); geste = null; zug = null; }
  if (finger.size >= 2) return;
  finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (finger.size === 2) { zug = null; const z = zweiFinger(); geste = { art: 'zoom', d: z.d, s: V.s, x: z.x, y: z.y }; zeichne(); return; }
  const o = stelle(e.clientX, e.clientY); geste = { art: 'eins', sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, bewegt: false, o };
  if (modus === 'kasten') zug = { x: o.x, y: o.y };
});
cv.addEventListener('pointermove', e => {
  if (!finger.has(e.pointerId) || !geste) return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (geste.art === 'zoom') {
    if (finger.size < 2) return;
    const z = zweiFinger(); V.s = grenze(geste.s * z.d / geste.d); V.ox = geste.x - z.mx / V.s; V.oy = geste.y - z.my / V.s; begrenzen(); zeichne(); return;
  }
  if (!geste.bewegt && Math.hypot(e.clientX - geste.sx, e.clientY - geste.sy) > 12) geste.bewegt = true;
  if (!geste.bewegt) return;
  if (zug) { const o = stelle(e.clientX, e.clientY); zug.x1 = o.x; zug.y1 = o.y; zeichne(); return; }
  V.ox -= (e.clientX - geste.lx) / V.s; V.oy -= (e.clientY - geste.ly) / V.s; geste.lx = e.clientX; geste.ly = e.clientY; begrenzen(); zeichne();
});
function loslassen(e) {
  if (!finger.has(e.pointerId)) return; finger.delete(e.pointerId); const g = geste, s = seite(); zeichne();
  if (!g || !s) { geste = null; zug = null; return; }
  if (g.art === 'zoom') {      // ein Finger bleibt liegen: damit weiter verschieben, nicht tippen oder zeichnen
    const r = [...finger.values()][0]; geste = r ? { art: 'eins', sx: r.x, sy: r.y, lx: r.x, ly: r.y, bewegt: true, o: null } : null; return;
  }
  geste = null; const z = zug; zug = null;
  if (e.type !== 'pointerup') return;
  if (z && z.x1 !== undefined) {
    const k = { x0: Math.max(0, Math.min(z.x, z.x1)), y0: Math.max(0, Math.min(z.y, z.y1)), x1: Math.min(s.w, Math.max(z.x, z.x1)), y1: Math.min(s.h, Math.max(z.y, z.y1)) };
    if (k.x1 - k.x0 > 6 && k.y1 - k.y0 > 6) { s.manual.push(k); geaendert(); }
    return;
  }
  if (g.bewegt) return;
  // Zweimal schnell auf dieselbe Stelle: zoomen (das erste Tippen wird zurückgenommen).
  // Zwei verschiedene Wörter schnell hintereinander antippen schaltet beide um.
  const jetzt = Date.now();
  if (tipp && tipp.s === s && jetzt - tipp.t < 320 && Math.hypot(tipp.x - e.clientX, tipp.y - e.clientY) < 24) {
    if (tipp.zurueck) tipp.zurueck(); tipp = null; $('#toast').hidden = true; geaendert();
    zoomAuf(V.s > passend() * 1.3 ? passend() : passend() * 3, g.o.mx, g.o.my); return;
  }
  tipp = { t: jetzt, x: e.clientX, y: e.clientY, s, zurueck: antippen(s, g.o.x, g.o.y) };
}
// Kein Finger mehr auf dem Glas: alles vergessen. Sonst hält ein verlorenes Loslass-Signal die Bedienung fest.
['touchend', 'touchcancel'].forEach(n => cv.addEventListener(n, e => { if (e.touches.length) return; const g = geste; setTimeout(() => { if (geste === g && finger.size) { finger.clear(); geste = null; zug = null; zeichne(); } }, 60); }));
cv.addEventListener('pointerup', loslassen); cv.addEventListener('pointercancel', loslassen);
// iPhone: sonst zoomt Safari die ganze App statt nur den Brief
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => { if (!$('#pruefen').hidden) e.preventDefault(); }, { passive: false }));
['touchstart', 'touchmove'].forEach(n => cv.addEventListener(n, e => e.preventDefault(), { passive: false }));
cv.addEventListener('wheel', e => { e.preventDefault(); const o = stelle(e.clientX, e.clientY); zoomAuf(V.s * Math.exp(-e.deltaY / 400), o.mx, o.my); }, { passive: false });

// Antippen: Kasten löschen oder Wort umschalten. Gibt eine Funktion zurück, die es rückgängig macht
function antippen(s, x, y) {
  for (let i = s.manual.length - 1; i >= 0; i--) if (Regeln.inBox(s.manual[i], x, y)) { const k = s.manual.splice(i, 1)[0]; geaendert(); return () => s.manual.splice(i, 0, k); }
  if (modus === 'kasten') { toast('Zum Schwärzen mit dem Finger einen Kasten ziehen.'); return null; }
  let best = null, bd = 1e9;
  for (const w of s.words) {
    const h = w.y1 - w.y0, m = Math.max(4, h * 0.25, 8 / V.s);
    if (x < w.x0 - m || x > w.x1 + m || y < w.y0 - m || y > w.y1 + m) continue;
    const d = Math.max(0, w.x0 - x, x - w.x1) + Math.abs((w.y0 + w.y1) / 2 - y); if (d < bd) { bd = d; best = w; }
  }
  if (!best) { toast('Hier ist kein erkanntes Wort. Nimm „Kasten“ und zieh darüber.'); return null; }
  const offen = Regeln.offeneFragen(best);
  if (offen.length) {                                          // gelbes Wort: gleich alle Stellen schwärzen
    const n = Regeln.fragen(seiten).filter(f => offen.includes(f.key)).reduce((a, f) => a + f.anzahl, 0);
    offen.forEach(k => Regeln.antworte(k, true)); geaendert(); if (n > 1) toast('Alle ' + n + ' Stellen mit diesem Wort sind jetzt schwarz.');
    return () => offen.forEach(k => Regeln.antworte(k));
  }
  const alt = best.user; Regeln.umschalten(best); geaendert(); return () => { best.user = alt; };
}

// ---------- Fertig: PDF bauen und teilen ----------
let ergebnis = null;
const zweifel = s => s.warn ? 'unlesbar' : Regeln.rectsOf(s).length ? '' : 'leer';
const stempel = s => zweifel(s) + JSON.stringify(Regeln.rectsOf(s).map(r => r.map(Math.round)));      // die Bestätigung gilt nur, solange sich an der Schwärzung nichts ändert
$('#btnFertig').onclick = async () => {
  if (!seiten.length || arbeitet) return;
  if (Regeln.fragen(seiten).some(f => f.offen)) { fastAuf(true); return; }      // erst entscheiden, dann fertig
  // Unscharfe Seiten und Seiten ohne Schwärzung nie still in die Datei nehmen: hinblättern, anschauen, bestätigen
  for (;;) {
    const Z = seiten.map((s, i) => i).filter(i => zweifel(seiten[i]) && seiten[i].ok !== stempel(seiten[i])); if (!Z.length) break;
    const u = Z.find(i => zweifel(seiten[i]) === 'unlesbar'), i = u === undefined ? Z[0] : u;
    if (u === undefined && Z.length > 1) { leerAuf(Z); return; }
    if (i !== akt) { akt = i; seiteZeigen(); toast('Schau dir Seite ' + (i + 1) + ' an. Dann tippst du wieder auf „PDF erstellen“.'); return; }
    const s = seiten[i], wo = seiten.length > 1 ? 'Seite ' + (i + 1) + ': ' : '';
    if (!confirm(wo + (zweifel(s) === 'unlesbar' ? 'Die App konnte hier nicht alles lesen. Deine Daten können noch sichtbar sein.' : 'Hier ist nichts geschwärzt.') + '\n\nHast du selbst nachgesehen und willst die Seite so übernehmen?')) return;
    s.ok = stempel(s);
  }
  arbeitet = true; wachAn(); bildWeg(); const bilder = [];
  try {
    const teile = await Kern.seitenBrennen(seiten, (i, n) => arbeit(true, 'Datei wird erstellt', 'Seite ' + (i + 1) + ' von ' + n, i / n), bilder);
    const blob = await Kern.pdfAus(teile), gruppen = [...new Set(seiten.map(s => s.brief))], einzeln = [];
    // Neutrale Namen: Im Dateinamen soll nichts Privates stehen
    if (gruppen.length > 1) for (const [k, g] of gruppen.entries()) einzeln.push({ name: 'Brief-' + String(k + 1).padStart(2, '0') + '-geschwaerzt.pdf', blob: await Kern.pdfAus(teile.filter((t, i) => seiten[i].brief === g)) });
    const d = new Date(); const name = 'Dokument-geschwaerzt-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.pdf';
    ergebnis = { name, blob, einzeln, raus: false }; const viele = einzeln.length > 1;
    $('#btnEinzeln').hidden = !viele; $('#btnEinzeln').textContent = einzeln.length + ' einzelne PDFs teilen'; $('#btnTeilen').textContent = viele ? 'Als eine PDF teilen' : 'Teilen oder sichern'; $('#btnTeilen').className = viele ? 'neben' : 'haupt';
    const st = seiten.reduce((a, s) => a + Regeln.rectsOf(s).length, 0); $('#ergTitel').textContent = !st ? 'Nichts ist geschwärzt' : st === 1 ? '1 Stelle ist schwarz' : st + ' Stellen sind schwarz';
    const B = $('#ergBilder'); B.innerHTML = ''; B.classList.toggle('viele', bilder.length > 1); bilder.forEach((u, i) => { const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.src = u; im.alt = 'Fertige Seite ' + (i + 1); const f = el('figure'); f.append(im); if (viele) { const g = seiten[i].brief; f.append(el('figcaption', '', 'Brief ' + (gruppen.indexOf(g) + 1) + ', Seite ' + (seiten.slice(0, i + 1).filter(s => s.brief === g).length))); } B.append(f); });
    $('#ergInfo').textContent = 'So sieht die Datei aus. ' + seiten.length + (seiten.length === 1 ? ' Seite' : ' Seiten') + (viele ? ' aus ' + einzeln.length + ' Briefen' : '') + ' · ' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' MB';
    zeige('ergebnis');
  } catch (e) { Kern.log('PDF bauen: ' + (e && e.message)); toast('Beim Erstellen ist etwas schiefgegangen. Versuch es mit weniger Seiten.'); bildHolen(); }
  finally { arbeit(false); wachAus(); arbeitet = false; }
};
let teilt = false;
async function teilen(L) {
  if (teilt) return; teilt = true;      // zweimal tippen darf nicht zweimal teilen
  try { await teilenLos(L); } finally { teilt = false; }
}
async function teilenLos(L) {
  const e = ergebnis, F = L.map(x => new File([x.blob], x.name, { type: 'application/pdf' }));
  if (navigator.canShare && navigator.canShare({ files: F })) { try { await navigator.share({ files: F }); e.raus = true; return; } catch (x) { if (x && x.name === 'AbortError') return; Kern.log('Teilen: ' + x.message); } }
  e.raus = true;
  for (const x of L) { const u = URL.createObjectURL(x.blob), a = document.createElement('a'); a.href = u; a.download = x.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); if (L.length > 1) await new Promise(r => setTimeout(r, 350)); }
}
$('#btnTeilen').onclick = () => { if (ergebnis) teilen([ergebnis]); };
$('#btnEinzeln').onclick = () => { if (ergebnis) teilen(ergebnis.einzeln); };
// Mehrere Seiten ohne Schwärzung: alle auf einen Blick statt einzeln nachfragen. Unlesbare Seiten bleiben einzeln
let leerZ = [];
function leerAuf(Z) {
  leerZ = Z.map(i => seiten[i]); $('#leerText').textContent = 'Auf diesen ' + Z.length + ' Seiten ist nichts geschwärzt. Tippe eine Seite an, um sie groß zu sehen.';
  const L = $('#leerListe'); L.innerHTML = '';
  for (const i of Z) { const b = el('button'), im = new Image(); b.type = 'button'; b.setAttribute('aria-label', 'Seite ' + (i + 1) + ' ansehen'); im.src = seiten[i].mini; im.alt = ''; b.append(im, el('i', '', i + 1)); b.onclick = () => { leerSchliessen(); akt = i; seiteZeigen(); }; L.append(b); }
  $('#toast').hidden = true; $('#leerBlatt').hidden = false; $('#leerBlatt .karte').scrollTop = 0; fokus('#leerKopf');
}
const leerSchliessen = () => { $('#leerBlatt').hidden = true; $('#leerListe').innerHTML = ''; };
$('#leerZu').onclick = () => { leerSchliessen(); leerZ = []; fokusZurueck(); };
$('#leerOk').onclick = () => { for (const s of leerZ) s.ok = stempel(s); leerZ = []; leerSchliessen(); $('#btnFertig').onclick(); };
$('#btnNochmal').onclick = () => { ergebnis = null; $('#ergBilder').innerHTML = ''; pruefenAuf(); };
$('#btnNeu').onclick = () => { if (ergebnis && !ergebnis.raus && !confirm('Du hast die Datei noch nicht geteilt oder gesichert. Trotzdem weiter zum neuen Brief?')) return; neuesDokument(); };
function neuesDokument() {
  seiten.forEach(Kern.seiteFrei); seiten = []; akt = 0; ergebnis = null; tipp = null; bildWeg(); Regeln.vergiss();
  durchsehen(false); spaeter = false; setzeModus('wort', true); sammel = []; leerZ = []; offenVorher = 0;
  // Nichts vom alten Brief behalten, auch nicht in versteckten Bildern und Texten
  for (const c of [cv, cb]) c.width = c.height = 0; gemalt = ''; for (const id of ['ergBilder', 'streifen', 'sammelListe', 'leerListe', 'fastListe', 'gefListe', 'frWort', 'frText', 'ergInfo', 'warnung']) $('#' + id).textContent = ''; frageJetzt = null;
  wartetZeigen(); zeige('start'); updateVersuchen();
}

// ---------- Start ----------
listeZeigen(); wartetZeigen();
$('#version').textContent = 'Version ' + VERSION;
setTimeout(() => {
  if (arbeitet) return;
  status('', 'Leseprogramm lädt … (nur beim ersten Mal, am besten im WLAN)');
  Kern.LESER.start().then(() => status('ok', 'Bereit, auch ohne Internet')).catch(e => {
    if (e.message === 'abgebrochen') { status('ok', 'Bereit'); return; }
    Kern.log('Leseprogramm: ' + e.message); status('fehler', 'Leseprogramm lädt nicht. Prüfe das Internet und öffne die App neu');
  });
}, 300);

// Offline-Speicher (Service Worker): Eine neue Version übernimmt erst, wenn gerade nichts offen ist.
let wartend = null, neuLaden = false;
function updateVersuchen() { if (wartend && !seiten.length && !arbeitet && !kameraOffen && $('#liBlatt').hidden && $('#sammelBlatt').hidden) { neuLaden = true; wartend.postMessage('uebernehmen'); wartend = null; } }
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuLaden) { neuLaden = false; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const da = w => { if (w && navigator.serviceWorker.controller) { wartend = w; updateVersuchen(); } };
    da(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') da(w); }); });
  }).catch(e => Kern.log('Offline-Speicher: ' + e.message));
}
window.__dss = { seiten: () => seiten, auswahlOffen: () => kameraOffen, verarbeiten, ansicht: () => ({ ...V, passend: passend() }) };
})();
