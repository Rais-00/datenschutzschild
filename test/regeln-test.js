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
// Fast gleiche Wörter: gelb fragen, nie von selbst schwärzen. {…} = gelb, alles andere darf nicht gelb sein
const GELB = [
  [{ namen: 'Max Mistermann' }, ['Herrn {Max Mustermann}', 'Sehr geehrter Herr {Mustermann,}', 'Name: {Max Mustermann}', '{Mustermanns} Antrag', '{Mustermann,} [Max]', '[Max Mistermann]', 'Max Schneider', 'ein neues Muster']],
  [{ namen: 'Max Mustermann' }, ['{Musterman}', '{Mustermmann}', '{Mustemrann}', '{Max Peter Mistermann}', '{M. Mistermann}', 'Herr {Mex} [Mustermann]', '[Mustermann,] {Mex}', '{mistermann@example.com}', 'Herr Meister', 'Max-Planck-Straße 5', 'Mustermannstraße 4', 'Stadtwerke Musterstadt']],
  [{ namen: 'Max Beck' }, ['{Max Beek}', 'Frau Bock', 'Herr Beek', 'Max Schulz']],
  [{ namen: 'Khalid El Amrani\nStephan Meier' }, ['Herr {Khalid El Amrany}', 'Herr {Amrany}', 'Herr {Khalit} [El Amrani]', 'Hallo {Khalit,}', 'Khalit Schneider', '{Stefan} [Meier]', 'Herr {Meyer}', '{Stefan Meyer}', 'Meine Miete']],
  [{ namen: 'Erika Kunze\nPeter Klein\nWei Li' }, ['Sehr geehrter Kunde', 'Sehr geehrte Frau {Kunze-}'.replace('{Kunze-}', '[Kunze]'), 'kleine Kinder', 'nach SGB II', 'Es sei denn']],
  [{ namen: 'Tim Freitag' }, ['Herr {Freytag}', 'am [Freitag]']],
  [{ geburt: '07.01.1986' }, ['geb. {07.01.1968}', 'geb. {08.01.1986}', 'Datum 07.01.2026', 'geb. 09.12.1977']],
  [{ adressen: 'Musterstraße 12, 45130 Essen\nBismarckstraße 7\nGartenstraße 3' }, ['{Mustrestraße 12}', '{Bismarkstr. 7,} [45130 Essen]', 'Mustrestraße 14', 'Marienstraße 3', '45131 Essen', 'im Garten', 'Gartenstraße 5', 'Gartenstraße 99']],
  [{ namen: 'Thomas Bauer' }, ['Herr {Bauar}', '{Thomas Baver}', 'Herr {Baver}', 'Herr [Baur]', 'im Bau']],
  [{ namen: 'Max Mustermann' }, ['[Max Mustermann] Az 5', '[Mustermann] 12', 'Herr {Mistermann} Az']],
  [{ geburt: '03.11.2025' }, ['Datum 03.12.2025', 'geb. am {03.12.2025}']],
  [{ nummern: '12345678\n4711\n0201 4455667' }, ['Kundennummer {12345687}', 'Kd {1234567}', 'Nr. 12349978', 'Nr. 4712', 'Tel. {0201 4455668}', 'Tel. 0201 4455999', 'Betrag 1.234,56 EUR']],
  [{ sonstiges: 'max@beispiel.de\nFahrradclub Nord' }, ['Mail {max@beispeil.de}', 'Verein {Fahradclub Nord}', 'info@example.com']]
];
for (const [l, Z] of GELB) { R.setze(l); for (const z of Z) {
  zusatz++; R.vergiss(); const soll = (z.match(/\{[^}]*\}/g) || []).join(' ').replace(/[{}]/g, ''); const t = z.replace(/[{}]/g, '');
  const { s } = seite([t], 1), gelb = s.words.filter(w => R.offeneFragen(w).length).map(w => w.t).join(' '); pruefe('mit Gelb: ' + z, [t], 1);
  if (gelb !== soll) { falsch++; console.log('FEHLER gelb in: ' + z + '\n   gelb: ' + gelb + '\n   soll: ' + soll); }
  // „Schwärzen“ macht genau die gelben Wörter zusätzlich schwarz, „Nicht schwärzen“ lässt sie lesbar
  const vorher = s.words.filter(R.isOn).length, n = s.words.filter(w => R.offeneFragen(w).length).length; R.fragen([s]).forEach(f => R.antworte(f.key, true));
  if (s.words.filter(R.isOn).length !== vorher + n || R.fragen([s]).some(f => f.offen)) { falsch++; console.log('FEHLER Antwort Ja: ' + z); }
  R.fragen([s]).forEach(f => R.antworte(f.key, false)); if (s.words.filter(R.isOn).length !== vorher || R.gelbeOf(s).length) { falsch++; console.log('FEHLER Antwort Nein: ' + z); }
} }
R.vergiss(); R.setze({ namen: 'Max Mistermann\nAnna Mistermann' });
{ // ein Wort, viele Stellen, zwei Seiten, zwei passende Einträge = EINE Frage
  const a = seite(['Herrn Max Mustermann', 'Sehr geehrter Herr Mustermann,', 'MUSTERMANN']).s, b = seite(['Frau Anna Mustermann']).s, f = R.fragen([a, b]); zusatz++;
  if (f.length !== 1 || f[0].anzahl !== 4 || !f[0].offen || f[0].n.length !== 2) { falsch++; console.log('FEHLER eine Frage', f); }
  R.antworte(f[0].key, true); zusatz++; if (![a, b].every(s => s.words.filter(w => /muster|max|anna/i.test(w.t)).every(R.isOn)) || [a, b].some(s => s.words.filter(w => /herr|frau|sehr/i.test(w.t)).some(R.isOn))) { falsch++; console.log('FEHLER gilt für alle Stellen'); }
  R.vergiss(true); if (R.fragen([a, b])[0].antwort !== true) { falsch++; console.log('FEHLER Ja bleibt'); } R.vergiss(); if (!R.fragen([a, b])[0].offen) { falsch++; console.log('FEHLER vergessen'); }
}
{ // Funde der zweiten neutralen Prüfung
  const gelb = s => s.words.filter(w => R.offeneFragen(w).length).map(w => w.t).join(' '), schwarz = s => s.words.filter(R.isOn).map(w => w.t).join(' ');
  const soll = (name, ist, s) => { zusatz++; if (ist !== s) { falsch++; console.log('FEHLER ' + name + '\n   ist:  ' + ist + '\n   soll: ' + s); } };
  // kurzer Name gilt auch dort, wo kein Vorname daneben steht, auch auf anderen Seiten
  R.setze({ namen: 'Max Beck' }); R.vergiss(); const a = seite(['Herrn Max Beek', 'Sehr geehrter Herr Beek,']).s, b = seite(['Frau Beek wohnt dort', 'die beeker Straße']).s; let f = R.fragen([a, b]);
  soll('Beek ist eine Frage', f.length + ' ' + f[0].anzahl + ' ' + f[0].stellen.length, '1 3 3'); soll('Beek gelb', gelb(a) + '|' + gelb(b), 'Max Beek Beek,|Beek');
  R.antworte(f[0].key, true); soll('Beek überall schwarz', schwarz(a) + '|' + schwarz(b), 'Max Beek Beek,|Beek');
  // von Hand geschwärzt, danach Liste geändert: was gelb ist, ist auch eine offene Frage
  R.vergiss(); R.setze({}); const c = seite(['Herrn Max Mustermann']).s; R.umschalten(c.words[2]); R.setze({ namen: 'Max Mistermann' }); R.detect(c); f = R.fragen([c]); soll('Gelb = offen', gelb(c) + ' ' + f.length + ' ' + f[0].offen, 'Max 1 true');
  // verschiedene Wörter sind verschiedene Fragen
  R.setze({ namen: 'Carsten Meier' }); soll('Karstens und Karsten getrennt', R.fragen([seite(['Frau Karstens', 'Herrn Karsten Meier']).s]).map(x => x.text).sort().join(' '), 'Karsten Karstens');
  R.setze({ nummern: '12345678' }); soll('Nummern getrennt', String(R.fragen([seite(['Nr. 1234567', 'Nr. 12345675']).s]).length), '2');
  R.setze({ geburt: '11.12.1968' }); soll('Daten getrennt', String(R.fragen([seite(['geb. 1.12.1968', 'geb. 11.2.1968']).s]).length), '2');
  // zweimal von Hand umgeschaltet: späterer Eintrag wirkt trotzdem
  R.setze({}); const d = seite(['Herrn Murat Yilmaz']).s; R.umschalten(d.words[2]); R.umschalten(d.words[2]); R.setze({ namen: 'Murat Yilmaz' }); R.detect(d); soll('Umschalten hält nichts fest', schwarz(d), 'Murat Yilmaz');
  R.umschalten(d.words[2]); soll('Von Hand freigeben geht', schwarz(d), 'Murat');
}
{ const V2 = V; R.setze({ namen: 'Max Mistermann' }); const { s } = seite([V2 + 'Herr Muster-', 'mann, wir schreiben']), f = R.fragen([s]); zusatz++; if (f.length !== 1 || f[0].text !== 'Mustermann') { falsch++; console.log('FEHLER getrenntes Wort', f); }
  const g = R.fragen([seite([V2 + 'Herr Max', 'Mustermann wohnt dort']).s]); zusatz++; if (g.length !== 1) { falsch++; console.log('FEHLER Name über zwei Zeilen', g); } }
// Leere Liste schwärzt nichts
R.setze({}); pruefe('leere Liste', ['Herrn Max Mustermann 45130 Essen 99887766']);
// Einträge ohne Nummer werden gemeldet
const pr = R.uebersetzen({ nummern: 'Aktenzeichen', geburt: 'morgen' }); if (!pr.every(e => e.problem)) { falsch++; console.log('FEHLER Hinweise'); }
// Lücken aus der Prüfung vom 21.12.2026: [schwarz], {gelb}
{
  const fall = (liste, text) => {
    R.vergiss(); R.setze(liste); let an = '', S = [], Y = []; const klar = text.split(' ').map(w => { if (/^[\[{]/.test(w)) an = w[0]; const r = w.replace(/[\[\]{}]/g, ''); (an === '[' ? S : an === '{' ? Y : []).push(r); if (/[\]}]/.test(w)) an = ''; return r; }).join(' ');
    const { s } = seite([klar], 1), schwarz = s.words.filter(R.isOn).map(w => w.t).join(' '), gelb = s.words.filter(w => R.offeneFragen(w).length).map(w => w.t).join(' '); zusatz++;
    if (schwarz !== S.join(' ') || gelb !== Y.join(' ')) { falsch++; console.log('FEHLER Lücke: ' + text + '\n   schwarz: ' + schwarz + '\n   gelb:    ' + gelb); }
  };
  const M = { namen: 'Max Meyer-Althaus\nEva Müller-Hering' }, K = { namen: 'Max Mustermann' }, B = { sonstiges: 'Kita Sonnenblume 123\nAlbert-Schweitzer-Schule\nDiabetes\nBG 12345' };
  fall(M, 'Sehr geehrter Herr [Meyer-Althaus,] guten Tag'); fall(M, 'Frau [Eva Müller-Hering]'); fall(M, 'Max-Planck-Weg 3'); fall(M, 'Eva-Müller-Haus');
  fall(B, 'in der [Kita Sonnenblume 123] seit'); fall(B, 'Zimmer {123} oben'); fall({ sonstiges: 'Passwort 1234' }, 'Ihr Passwort lautet {1234} neu'); fall({ sonstiges: 'Auto E-AB 1234' }, 'Fahrzeug E-AB {1234} blau'); fall({ sonstiges: 'Mitglied 4711' }, 'Mitglied Nr. {4711} dabei');
  fall({ adressen: 'Musterstraße 12' }, '[Musterstraße,] Nr. 4711 vom'); fall({ adressen: 'Musterstraße 12' }, '[Musterstraße] Nr. 2024/118'); fall({ namen: 'Peter Schnell' }, 'zahlen Sie schnell'); fall({ namen: 'Peter Grosse' }, 'eine große Freude'); fall({ namen: 'Tim Ehrlich' }, 'von {tim ehrlich} sein'); fall(B, 'an der [Albert-Schweitzer-Schule] in Essen'); fall(B, 'Geschwister-Scholl-Schule'); fall(B, 'wegen {diabetes} behandelt'); fall(B, 'Nummer [BG 12345]');
  fall(K, 'name {max mustermann} hier'); fall(K, 'siehe {www.mustermann-bau.de}'); fall(K, 'das gilt max 3 Tage'); fall({ namen: 'Eva Klein' }, 'eine klein geschriebene Zeile'); fall({ namen: 'Eva Klein' }, 'von {eva klein} geschrieben');
  fall({ nummern: '4711234' }, 'Nummer {4711235} dazu'); fall({ nummern: '4711234' }, 'Nummer 4719935 dazu'); fall({ nummern: '47112' }, 'Betrag 47113 EUR'); fall({ nummern: '45130' }, 'in 45131 Essen');
  const A = { adressen: 'Musterstraße 12' }; fall(A, 'in der [Musterstraße Nr. 12] wohnt'); fall(A, 'in der [Musterstraße Nr.12] wohnt'); fall(A, 'in der {Musterstraße 13} wohnt'); fall(A, 'in der Musterstraße 99 wohnt'); fall({ adressen: 'Gartenstraße 3' }, 'in der Gartenstraße 5 wohnt');
  R.vergiss();
}
console.log(falsch ? falsch + ' FEHLER' : 'ALLE ' + (F.length + 19 + zusatz) + ' REGEL-TESTS BESTANDEN'); process.exit(falsch ? 1 : 0);
