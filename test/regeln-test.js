// Prüft die Schwärz-Regeln ohne Browser. Aufruf: node test/regeln-test.js
// In den Beispielen steht [eckig], was schwarz werden muss. Alles andere muss lesbar bleiben.
require('../regeln.js');
const R = globalThis.Regeln;
const LISTE = {
  namen: 'Max Mustermann\nAnna-Lena Mustermann\nKhalid El Amrani\nMurat',
  geburt: '07.01.1986\n3.11.2015',
  adressen: 'Musterstraße 12, 45130 Essen\nAm Alten Markt 5a',
  nummern: '35502//0012345\nKundennummer: 99887766\nDE89 3704 0044 0532 0130 00\nAZ 551 C 88/26\n0201 4455667\nVertragskontonummer 2003 4455 01',
  sonstiges: 'max.mustermann@example.com\nFahrradclub Nord'
};
const F = [
  // Namen: immer ganz, nie halb
  'Herrn [Max Mustermann]', '[Mustermann, Max]', 'Sehr geehrter Herr [Mustermann,]', 'Hallo [Max,]', '[MAX MUSTERMANN]', 'Kind: [Anna-Lena] wohnt dort', '[Anna Lena Mustermann]',
  '[M. Mustermann]', '[Max Peter Mustermann]', 'Frau [Anna-Lena Mustermann]', 'Herr [Khalid El Amrani]', 'Herr [El Amrani]', 'Herr [Elamrani]', 'Herr [Khalid El-Amrani]', '[Mustermanns] Antrag', 'Nachname: [Mustermann] Vorname: [Max]', '[Murat] Yilmaz',
  'Name:[Mustermann]',
  // andere Personen und normale Wörter bleiben
  'Frau Erika Schulz', 'Herr Max Schulz', 'Anna Becker', 'Stadtwerke Essen GmbH', 'Das ist das Muster eines Mannes', 'Maximal 3 Tage', 'Mustermannstraße 4',
  // Geburtsdaten
  'geb. am [07.01.1986]', 'geboren [7. Januar 1986] in Essen', 'geb.[07.01.86]', '[1986-01-07]', '[7.1.1986]', 'am [03.11.2015] geboren', 'Datum: 08.01.1986', 'vom 07.01.2026', 'Geburtsdatum [0 7 0 1 1 9 8 6]', 'Fällig am 07.02.1986', '[07. 01. 1986]',
  // Adressen
  '[Musterstraße 12]', '[Musterstr. 12,] [45130 Essen]', '[Muster Straße 12]', '[Musterstrasse 12a]', '[MUSTERSTRAẞE 12]', 'Musterstraße 99', '[Musterstr.12]', '[45130 Essen]', '45127 Essen', '[D-45130 Essen]', '[MusterstraBe 12]', 'Amt, Hafenweg 3, [45130] Bochum', '[Am Alten Markt 5 a]', 'Am Alten Markt 77',
  // Nummern: Leerzeichen und Trennzeichen egal
  'BG-Nummer: [35502//0012345]', 'BG-Nr. [35502BG0012345]', 'BG-Nummer 35502//0012399', 'Kundennummer:[99887766]', 'Kd-Nr. [998 877 66]', 'Rechnung 199887766', 'Rechnung 998877661', 'IBAN [DE89 3704 0044 0532 0130 00]', '[DE89370400440532013000]', 'IBAN DE12 5001 0517 0648 4898 90',
  'Az.: [551 C 88/26]', 'Az.: 551 C 89/26', 'Tel. [0201/4455667]', 'Tel. [+49 201 4455667]', 'Tel. [+49 (0) 201 44 55 66 7]', 'Vertragskonto [2003445501]', 'Betrag 45,13 EUR', 'Es soll so los sein',
  // Sonstiges
  'Mail: [max.mustermann@example.com]', 'info@example.com', 'Mitglied im [Fahrradclub Nord] seit 2020', 'Fahrradclub Süd'
];
let x = 0, falsch = 0, zusatz = 0;
function seite(zeilen, c) {
  const words = []; const soll = []; let an = false;
  zeilen.forEach((z, r) => { x = 0; for (let t of z.split(' ')) {
    if (t.includes('[') && !t.startsWith('[')) { const [a, b] = t.split('['); if (/:$/.test(a)) { an = true; words.push({ t: a, x0: x, x1: x + 10 * a.length, y0: r * 30, y1: r * 30 + 20, c }); x += 10 * a.length + 1; words.push({ t: b.replace(']', ''), x0: x, x1: x + 10 * b.length, y0: r * 30, y1: r * 30 + 20, c }); soll.push(b.replace(']', '')); x += 10 * (a + b).length + 8; if (b.includes(']')) an = false; continue; } }
    if (t.includes('[')) an = true; const nu = t.replace(/[\[\]]/g, ''); words.push({ t: nu, x0: x, x1: x + 10 * nu.length, y0: r * 30, y1: r * 30 + 20, c }); x += 10 * nu.length + 8; if (an) soll.push(nu); if (t.includes(']')) an = false; } });
  const s = { w: 2000, h: 3000, manual: [], rowsW: R.toRows(words) }; s.words = s.rowsW.flat(); R.detect(s); return { s, soll };
}
function pruefe(name, zeilen, c) { const { s, soll } = seite(zeilen, c); const ist = s.words.filter(R.isOn).map(w => w.t); if (ist.join(' ') !== soll.join(' ')) { falsch++; console.log('FEHLER ' + name + '\n   schwarz: ' + ist.join(' ') + '\n   soll:    ' + soll.join(' ')); } }
R.setze(LISTE);
R.eintraege().forEach(e => { if (e.problem) { falsch++; console.log('FEHLER Eintrag', e); } });
for (const z of F) pruefe(z, [z]);
pruefe('Trennung', ['Sehr geehrter Herr [Muster-]', '[mann,] wir schreiben Ihnen']);
const V = 'Dies ist eine lange volle Zeile bis zum rechten Rand hin ';   // damit die Zeile darunter als Fortsetzung gilt
pruefe('IBAN über zwei Zeilen', [V + 'auf [DE89 3704 0044 0532', '0130 00] überwiesen wird es']);
pruefe('Datum über zwei Zeilen', [V + 'am [7. Januar', '1986] geboren sind Sie']);
pruefe('Nachname über zwei Zeilen', [V + 'Herr [Khalid El', 'Amrani] wohnt dort']);
pruefe('Vor- und Nachname über zwei Zeilen', [V + 'Herr [Max', 'Mustermann] wohnt dort']);
pruefe('andere Person über zwei Zeilen', [V + 'Herr Max', 'Schneider wohnt dort']);
pruefe('Formular: Vorname allein in der Zeile', ['Vorname: [Max]', 'Straße unbekannt ' + V]);
pruefe('Straße getrennt', [V + 'wohnhaft [Muster-', 'straße 12, 45130 Essen] seit langem']);
pruefe('Kindergeld in der nächsten Zeile', [V + 'für [Max]', 'Kindergeld bewilligt wurde hier']);
// Funde der neutralen Prüfung
const EXTRA = [
  [{ namen: 'Ben Müller\nBen El Amrani' }, ['Sehr geehrter Herr [Müller]', '[Müller, Ben]', 'Herr [Ben Anton Müller]', 'Hallo [Ben,]', 'Herr [Ben El Amrani]', 'Herr [Amrani]']],
  [{ namen: 'von der Heide\nMax von der Heide' }, ['Herr [von der Heide]', 'Herr [Max von der Heide]', 'Von der Schule kam nichts']],
  [{ namen: 'Max Mustermann' }, ['Vorname: [Max] Geschlecht: männlich', 'Für [Max] Kindergeld bewilligt', 'Name [Mustermann] Vorname [Max] Geburtsdatum', 'Zeuge Max Schneider Beklagter [Mustermann]', 'Max-Planck-Straße 5', '[HerrnMaxMustermann]', '[HerrMustermann]', 'Vorname [Max] Schmidt', 'Max Schneider wohnt hier']],
  [{ namen: 'Anna-Elena Schmidt\nMaria Costa-Esposito\nKhalid Amrani' }, ['[Anna-Elena Schmidt]', 'Hallo [Anna-Elena,]', 'Frau [Costa-Esposito]', 'Frau [Maria Costa-Esposito]', '[Khalids] Antrag']],
  [{ namen: 'Wei Li\nMin Han' }, ['Frau [Li]', '[Wei Li]', 'nach SGB II und Abschnitt II', 'Herr Hans Maier']],
  [{ namen: 'Peter Klein' }, ['Herr [Klein]', 'ein klein wenig', '[Peter Klein]']],
  [{ geburt: '07.01.1926' }, ['am 07.01.2026 fällig', 'geb. [07.01.1926]', 'geb. [07.01.26]']],
  [{ adressen: 'Maria-Elisabeth-Straße 3\nAm Alten Markt 5a\nMusterstraße 12 Hinterhaus\nRingweg 7 2. OG, 45130 Essen\nStraße des 17. Juni 135' }, ['[Maria-Elisabeth-Straße 3]', 'Sie wohnen [am Alten Markt 5a]', '[Musterstraße 12]', '[Musterstr. 12] Hinterhaus', '[Ringweg 7]', 'Betrag 45.130,00 EUR', '[Straße des 17. Juni 135]']],
  [{ nummern: 'Kundennummer 12345678 (Strom)\n22334455 - Gas\nAusweis C01X0A47\nNr. 4711\nTelefon privat 0201 4455667\n1234' }, ['Kunde [12345678]', 'Nr. [2233 4455]', '[C01X0A47]', 'Rechnung [4711]', 'Tel. [+49 201 4455667]', 'um 12.34 Uhr', 'um 12:34 Uhr', 'Code [1234]']]
];
for (const [l, Z] of EXTRA) { R.setze(l); R.eintraege().forEach(e => { if (e.problem) { falsch++; console.log('FEHLER Eintrag', e); } }); for (const z of Z) { zusatz++; pruefe(z, [z]); } }
R.setze(LISTE);
// schlecht gelesene Wörter (geringe Sicherheit): kleine Fehler sind erlaubt
for (const z of ['Herrn [Max Mustermamn]', 'Herrn [Max Mu5termann]', 'Herrn [Mex Mustermann]', '[Musterstrase 12]', 'Nr. [9988776G]', 'geb. [07.01.l986]', 'Frau Erika Schulz', 'Es soll so los sein']) pruefe('unscharf: ' + z, [z], 0.7);
// Leere Liste schwärzt nichts
R.setze({}); pruefe('leere Liste', ['Herrn Max Mustermann 45130 Essen 99887766']);
// Einträge ohne Nummer werden gemeldet
const pr = R.uebersetzen({ nummern: 'Aktenzeichen', geburt: 'morgen' }); if (!pr.every(e => e.problem)) { falsch++; console.log('FEHLER Hinweise'); }
console.log(falsch ? falsch + ' FEHLER' : 'ALLE ' + (F.length + 19 + zusatz) + ' REGEL-TESTS BESTANDEN'); process.exit(falsch ? 1 : 0);
