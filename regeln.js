/* DatenSchutzSchild – Schwärz-Regeln. Läuft nur auf dem Gerät, sendet nichts.
   Findet private Angaben in den erkannten Wörtern einer Seite (Name, Adresse, IBAN, Nummern …). */
(function (G) {
let S = {}, ME = null, LIST = [];
const CAT_SW = { lang: 'kennz' };                       // lange Zahlen folgen dem Schalter „Kunden- und Aktenzeichen“
const catOn = c => !!S[CAT_SW[c] || c];
const weakOf = (w, c) => !S.streng && !!(w.wk && w.wk.has(c));   // unsicherer Fund = nur Vorschlag (orange)
const isOn = w => w.user !== undefined ? w.user : w.cats.some(c => catOn(c) && !weakOf(w, c));
const isVor = w => w.user === undefined && !w.keep && !isOn(w) && w.cats.some(c => catOn(c) && weakOf(w, c));
const sure = (w, c) => { if (!w.cats.includes(c)) w.cats.push(c); if (w.wk) w.wk.delete(c); };
const inBox = (m, x, y) => x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1;
const SEP_RE={test:t=>/·|\||•/.test(t)||((String(t).match(/(^|\s)[-–.](\s|$)/g)||[]).length>=2)};
const L='A-Za-zÄÖÜäöüß';
const NB='(?<![A-Za-zÄÖÜäöüß])', NA='(?![A-Za-zÄÖÜäöüß])';
const mk=(arr)=>new RegExp(NB+'(?:'+arr.join('|')+')'+NA,'gi');
const GENNUM_RE=new RegExp(NB+'(?!(?:Telefon|Telefax|Fax|Handy|Mobil|Tel|Haus|Zimmer|Seite|Raum|Durchwahl|Steuerklasse)[\\p{L}-]*)\\p{L}[\\p{L}\\-]*(?:nummer|-?[Nn]r\\.?|kennung|-?ID)(?=\\s*:)','gu');
const NUM_ALL=(['Fahrzeug-?\\s?Identifi[kz]ierungs-?\\s?(?:nummer|Nr\\.?)','Fahrzeugidentifi[kz]ierungsnummer','Fahrgestell-?(?:nummer|Nr\\.?)','Fzg\\.?-?Ident\\.?-?Nr\\.?','FIN','VIN','Vertragsgegenstand','Zulassungsbescheinigung(?:\\s+Teil\\s+I{1,2})?(?:-?Nr\\.?)?','ZB\\s?I{1,2}(?:-?Nr\\.?)?','HSN','TSN','Kundennummer','Kunden-?Nr\\.?','Kundennr\\.?','Kd\\.?-?Nr\\.?','Kunden-?ID','Kundenkonto','Aktenzeichen','Az\\.?','Gesch(?:äfts|\\.)?-?(?:zeichen|Z\\.?)','Unser(?:e)?\\s+Zeichen','Ihr(?:e)?\\s+Zeichen','Mein(?:e)?\\s+Zeichen','Forderungs-?Nr\\.?','Forderungsnummer','Mandanten-?Nr\\.?','Mandantennummer','Bearbeitungs-?Nr\\.?','Bescheid-?Nr\\.?','Bescheidnummer','Verwarnungs-?Nr\\.?','Zugangscode','Zugangsnummer','Passwort','PIN','Zählpunkt(?:nummer|bezeichnung)?','Marktlokations?-?ID','Amtliches\\s+Kennzeichen','Kfz-?Kennzeichen','Vertragsnummer','Vertrags-?Nr\\.?','Vertragskonto(?:nummer)?','Versicherungsnummer','Versicherungs-?Nr\\.?','Versicherungsschein(?:nummer|-?Nr\\.?)?','Policen?(?:nummer|-?Nr\\.?)','Rechnungsnummer','Rechnungs-?Nr\\.?','Re\\.?-?Nr\\.?','Mitgliedsnummer','Mitglieds-?Nr\\.?','Personalnummer','Personal-?Nr\\.?','Steuer-?ID','Steuer-?Identifikationsnummer','Steueridentifikationsnummer','Identifikationsnummer','Steuernummer','St\\.?-?Nr\\.?','Sozialversicherungsnummer','Rentenversicherungsnummer','SV-?Nummer','SV-?Nr\\.?','RV-?Nummer','Versichertennummer','Krankenversichertennummer','Versicherten-?Nr\\.?','KV-?Nummer','BG-?Nummer','BG-?Nr\\.?','Bedarfsgemeinschaft(?:snummer)?','Kassenzeichen','Buchungszeichen','Referenz(?:nummer)?','Ref\\.?-?Nr\\.?','Auftragsnummer','Auftrags-?Nr\\.?','Bestellnummer','Bestell-?Nr\\.?','Zählernummer','Zähler-?Nr\\.?','Vorgangsnummer','Vorgangs-?Nr\\.?','Fallnummer','Ausweisnummer','Ausweis-?Nr\\.?','Passnummer','Pass-?Nr\\.?','Dokumentennummer','Mandatsreferenz','Gläubiger-?ID','Kartennummer','Karten-?Nr\\.?','Benutzername','Benutzer-?ID','Kennung','Objektnummer','Wohnungsnummer','Miet(?:vertrags)?nummer','Schadennummer','Schaden-?Nr\\.?','Antragsnummer','Lieferantennummer','Patientennummer','Fahrgestellnummer','Kennzeichen','Ticketnummer','Sendungsnummer','Kontrollnummer','Betriebsnummer','Arbeitgebernummer','Matrikelnummer','Teilnehmernummer','Abo-?Nr\\.?','Kundenkarte']);
const NUMP_TEST=/^(Fahrzeug|Fahrgestell|Fzg|FIN|VIN|Zulassung|ZB|Zugang|Passwort|PIN|Amtliches|Kfz|Kennzeichen|Versicherungsnummer|Versicherungs-|Steuer|St\\|Sozial|Renten|SV|RV|Versicherte|Krankenvers|KV|Personal|Ausweis|Pass|Dokument|Karten|Benutzer|Kennung|Patient|Matrikel|Identifikation)/;
const NUMP_RE=mk(NUM_ALL.filter(x=>NUMP_TEST.test(x))), NUMK_RE=mk(NUM_ALL.filter(x=>!NUMP_TEST.test(x)));
const IBANL_RE=mk(['IBAN','Kontonummer','Konto-?Nr\\.?','Kto\\.?-?Nr\\.?','BLZ','Bankleitzahl','Konto(?=\\s*:)']);
const ADRL_RE=new RegExp(NB+'(?:Anschrift|Adresse|Wohnanschrift|Wohnadresse|Meldeadresse|Postanschrift|Lieferadresse|Lieferanschrift|Rechnungsadresse|Rechnungsanschrift|Objektanschrift|Mietobjekt|Objekt|Wohnort|Wohnsitz|Straße|Str\\.|Hausnummer|PLZ|Postleitzahl|Ort|Wohnung)\\s*:','gi');
const BIC_RE=mk(['BIC','SWIFT(?:-?Code)?']);
const TEL_RE=mk(['Tel\\.?','Telefon','Telefonnummer','Tel\\.?-?Nr\\.?','Mobil','Mobilnummer','Handy','Fax','Telefax','Rufnummer','Durchwahl','Mobile','Phone']);
const GEB_RE=mk(['geb\\.','geboren(?:\\s+am)?','Geburtsdatum','Geb\\.?-?Datum','Geburtstag','Geburtsort','Geburtsname','Date\\s+of\\s+birth','Place\\s+of\\s+birth']);
const ANREDE_RE=mk(['Herrn?','Frau','Hr\\.','Fr\\.','Eheleute','Familie','Fam\\.','Hallo','Guten\\s+Tag','i\\.\\s?A\\.','i\\.\\s?V\\.','gez\\.']);
const NAMEL_RE=new RegExp(NB+'(?:Schuldner(?:in)?|Fahrzeughalter(?:in)?|Halter(?:in)?|Betroffene[rn]?|Beschuldigte[rn]?|Name|Vornamen?|Nachname|Familienname|Zuname|Inhaber(?:in)?|Kontoinhaber(?:in)?|Karteninhaber(?:in)?|Versicherungsnehmer(?:in)?|Versicherte[rn]?|Antragsteller(?:in)?|Mieter(?:in)?|Patient(?:in)?|Empfänger(?:in)?|Ansprechpartner(?:in)?|Sachbearbeiter(?:in)?|Arbeitnehmer(?:in)?|Kunde|Kundin|Unterschrift)\\s*:','gi');
const POSTFACH_RE=mk(['Postfach']);
const IBAN_RE=/(?<![A-Za-z0-9])[A-Z]{2}\s?\d{2}(?:\s?[A-Z0-9]{2,4}){3,8}(?![A-Za-z0-9])/g;
const MAIL_RE=/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
const PHONE_RE=/(?:(?:\+|00)\d{2}[\s\d\/\-()]{6,}\d|(?<![\d.,])\(?0\d{2,5}\)?\s?[\/\-]?\s?\d[\d\s\-]{3,}\d(?![\d.,]))/g;
const GROUPS_RE=/(?<![\d,.])\d{2,6}(?:[ \/\-]\d{2,6}){2,}(?![\d,])/g;
const DATE_RE=/(?<!\d)(?:\d{1,2}\.\s?\d{1,2}\.\s?(?:\d{4}|\d{2})|\d{1,2}\.\s?(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s\d{4})(?!\d)/g;
const PLZ_RE=/(?<![\d.,])(?:D-\s?)?(\d{5})\s+((?:Bad |Sankt |St\. )?[A-ZÄÖÜ][A-Za-zÄÖÜäöüß\-]+(?:\s(?:an der|am|im|in der|ob der|a\.\s?d\.)\s[A-ZÄÖÜ][A-Za-zÄÖÜäöüß\-]+|\s\([A-Za-zÄÖÜäöüß.\s]+\))?)/g;
const NOT_CITY=/^(Euro|EUR|Stück|Mal|Tage|Monate|Jahre|Kilometer|Km|Punkte|Personen|Seiten|Exemplare|Einheiten)$/i;
const STREET=/(stra(?:ß|ss|s|8|f|b)e|str\.?|weg|allee|platz|gasse|ring|damm|ufer|chaussee|steig|pfad|markt|hof|berg|feld|garten|kamp|graben|wall|stieg|winkel|zeile|promenade|park|bogen|höhe|tor|brücke|aue|wiese|grund|tal|siedlung)$/i;
const HNR=/^\d{1,4}[a-zA-Z]?(?:[-–\/]\d{1,4}[a-zA-Z]?)?[,.]?$/;
const PREP=/^(Am|An|Auf|Im|In|Zum|Zur|Hinter|Unter|Vor|Bei|Alte|Alter|Altes|Neue|Neuer|Große|Großer|Kleine|der|dem|den|Sankt|St\.)$/;
const INST=/GmbH|mbH|(?<![A-Za-z])(?:AG|KG|OHG|UG|SE)(?![A-Za-z])|e\.\s?V\.|(?<![\p{L}])(?:Stadt(?!garten|wald|park|teil|mitte|hafen)|Amt(?:s|\b)|Jobcenter|Agentur|Bank(?!straße|str)|Sparkasse|Versicherung|Behörde|Postfach|Gericht|Amtsgericht|Landgericht|Finanzamt|Krankenkasse|Kasse(?![n])|Verwaltung|Ministerium|Polizei|Universität|Krankenhaus|Klinik|Praxis|Inkasso|Rentenversicherung|Bundes|Landes|Kreis(?:verwaltung)?|Gemeinde|Hausverwaltung|Stadtwerke|Rechtsanw|Kanzlei|Notar)/iu;
const ID_STOP=new Set(['BUNDESREPUBLIK','DEUTSCHLAND','FEDERAL','REPUBLIC','OF','GERMANY','REPUBLIQUE','FEDERALE','D\'ALLEMAGNE','ALLEMAGNE','PERSONALAUSWEIS','IDENTITY','CARD','CARTE','D\'IDENTITE','REISEPASS','PASSPORT','PASSEPORT','EUROPÄISCHE','UNION','EUROPEAN','EUROPEENNE','AUFENTHALTSTITEL','FÜHRERSCHEIN','DRIVING','LICENCE','LICENSE','PERMIS','DE','CONDUIRE','DEU','ID','P','EU']);
const ISID_RE=/PERSONALAUSWEIS|IDENTITY\s*CARD|REISEPASS|PASSPORT|AUFENTHALTSTITEL|F[ÜU]HRERSCHEIN|DRIVING\s*LICEN|CARTE\s*D.IDENTIT/i;

const ND=t=>{const d=(t.match(/\d/g)||[]).length;if(d<3||t.length-d>3)return t;return t.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').replace(/S/g,'5').replace(/B/g,'8')};
function rowText(row){let s='';const pos=[];row.forEach((w,i)=>{if(i)s+=' ';const t=ND(w.t);pos.push([s.length,s.length+t.length]);s+=t});return{s,pos}}
const FX=t=>t.replace(/^[$§]/,'S').replace(/^[|]/,'I');
const fold=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i').replace(/[łŁ]/g,'l').replace(/ß/g,'ss').replace(/[øØ]/g,'o').toLowerCase().replace(/[^a-z]/g,'');
const NOTNAME=new Set(['seite','anlage','betreff','datum','herr','herrn','frau','familie','fam','eheleute','firma','sehr','geehrte','geehrter','liebe','lieber','hallo','guten','tag','und','dr','prof','sie','ihr','ihre','ihnen','von','van','der','die','das','den','dem','des','mit','fur','bei','am','im','an','in','zu','co']);
const normW=t=>t.toLowerCase().replace(/[^\p{L}]/gu,'');
function lev(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const cur=[i];let mn=i;for(let j=1;j<=b.length;j++){cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));if(cur[j]<mn)mn=cur[j]}if(mn>max)return max+1;prev=cur}return prev[b.length]}
const FIRST=new Set(('max moritz paul paula leon lukas lucas luca luka finn felix jonas elias noah ben tim tom jan jannik niklas nico nicolas julian julius jakob jacob david daniel michael thomas andreas stefan stephan markus marcus christian martin peter klaus claus jürgen uwe dieter wolfgang manfred werner helmut gerhard horst günter günther heinz karl carl walter rainer bernd frank torsten thorsten jörg dirk sven jens ralf ralph olaf holger kevin dennis marcel patrick sebastian tobias florian philipp benjamin oliver matthias mathias alexander maximilian fabian dominik robert richard hermann otto fritz kurt rolf volker detlef detlev norbert reinhard joachim hans heinrich wilhelm friedrich georg josef joseph johann johannes ludwig erich bruno alfred ulrich rüdiger hubert gregor lars nils timo rené rene pascal steffen mirko björn carsten karsten marc mark andré andre ingo henning malte hendrik luis louis henry theo emil oskar oscar mats ole samuel aaron adam vincent valentin konstantin leonard leonhard mika milan liam matteo simon anton jonathan joel lennard lennart till jannis yannick marvin justin mike chris christopher kristian erik eric enrico ricardo roberto sergio carlos jose josé juan pedro pablo mario marco sascha gerd gerald harald herbert siegfried egon edgar arno armin axel bernhard dietmar eckhard elmar erwin ewald gunnar hartmut helge jochen konrad lothar lutz manuel mathis nikolai nikolaus oswald reiner roland rudolf sigmund udo waldemar wilfried willi willy winfried '+
'maria marie anna ursula monika petra elisabeth sabine renate helga karin brigitte ingrid erika andrea gisela claudia susanne gabriele christa christine birgit barbara martina stefanie stephanie nicole sandra anja katrin kathrin catrin julia daniela tanja melanie silke heike jutta doris ilse gertrud hildegard margarete margret ruth edith elke angelika marion kerstin manuela simone bettina cornelia anke antje sonja carmen jessica jennifer sarah sara laura lisa lena lea leonie hannah hanna emma mia sophia sofia sophie emilia lina johanna clara klara charlotte ella luisa louisa amelie nele greta frieda ida mila elena alina vanessa jana janina christina kristina katharina franziska theresa teresa melissa michelle nadine natalie nathalie svenja carina karina corinna verena miriam ramona yvonne diana bianca denise jasmin yasmin selina celina larissa annika merle wiebke inga regina rita irene waltraud hannelore lieselotte elfriede dagmar gudrun heidi uta ute beate britta gabi conny steffi nina eva vera marina olga natalia natascha tatjana svetlana swetlana irina galina ludmila agnieszka katarzyna malgorzata małgorzata joanna magdalena ewa aleksandra alexandra viktoria victoria valentina angela anita astrid bärbel carola christiane dorothea dorothee elisa elsa emily emilie erna esther gerda gertrude hedwig helene henriette inge isabel isabell isabella jacqueline jenny josephine judith karla katja kim lara lilly lilli luise lydia madeleine mareike marlene martha mathilda maya melina nadja nora olivia pia rebecca rebekka romy ronja rosa sabrina sandy saskia silvia sylvia stella susan tamara tina ulrike ulla valerie veronika vivien wilma zoe '+
'mehmet mustafa ahmet ahmed ali hasan hassan hüseyin hussein ibrahim ismail murat mohammed mohamed muhammad mohammad mahmoud mahmut omar ömer osman yusuf youssef yousef emre burak kemal cem can deniz serkan fatih tarik tarek karim khaled khalid hamza bilal abdullah abdul samir sami nabil rami ayse ayşe fatma emine hatice zeynep elif merve esra büşra busra aylin leyla leila fatima aisha aysel yasemin sevgi melek derya hülya özlem sibel amira mariam maryam noor nour rania dilara ebru seda tülay songül gülsen gülay serpil yildiz yıldız sultan hakan erkan volkan orhan ercan engin tolga onur oguz oğuz baris barış ugur uğur yasin yavuz selim recep cihan sinan halil ilker '+
'piotr krzysztof tomasz pawel paweł marcin michal michał grzegorz jakub wojciech sergej sergei sergey dmitri dmitrij andrej andrei alexej alexei wladimir vladimir igor oleg viktor ivan iwan jurij juri pavel pawel artur artem maxim maksim denis roman ruslan giuseppe giovanni antonio francesco salvatore alessandro stefano dimitrios georgios nikolaos konstantinos ioannis ivana ana milica dragan zoran goran nenad jovana marko stefan dejan').split(' '));
const LONE_NO=new Set(['jan','max','mark','roman','august','ernst','sultan','frank','can','will','engel','nur','kurt','hans','karl','carl','horst','wolf','rosa','vera','ina','alma','eva','deniz','yildiz','yıldız','melek','sevgi','derya','ana','ivan','cem','emre','sami','rami','ali','ben','tim','tom','marc','olaf','ralf']);
const NAME_STOP=new Set(['herr','herrn','frau','dr','prof','familie','fam','eheleute','sehr','geehrte','geehrter','hallo','liebe','lieber','guten','tag','gmbh','am','an','auf','im','in','zum','zur','der','die','das','und','von','mit','ihre','ihr','team','abteilung','kundenservice','service','deutschland','postfach','telefon','datum','seite','betreff','rechnung','mahnung','bescheid','vertrag','konto','iban','bic']);
const GRUSS_RE=/(mit\s+freundlichen|freundliche|viele|beste|herzliche|liebe|schöne)\s+grü(ß|ss)e?n?|hochachtungsvoll|mfg|^\s*lg\s*$/i;
function collect(row,pos,start,mode){
  const out=[];let rest=false,n=0;let i=pos.findIndex(q=>q[1]>start);
  if(i<0)return{w:out,rest};
  const max=mode==='name'?3:mode==='geb'?4:mode==='code'?1:mode==='addr'?7:8;
  for(;i<row.length&&n<max;i++){
    const t=mode==='name'?FX(row[i].t):row[i].t;
    if(pos[i][0]<start){const tail=t.slice(start-pos[i][0]);if(/[A-Za-z0-9]/.test(tail)){rest=true;if((mode==='num'&&/\d/.test(tail))||(mode==='code'&&/^[:.]?[A-Z0-9]{6,11}$/.test(tail))){out.push(row[i]);n++}}continue}
    if(/^[:.#\-–\/]+$/.test(t)||/^(nr\.?|nummer|no\.?|lautet|ist)$/i.test(t)){if(out.length&&!(mode==='num'&&/^[\-–\/]$/.test(t)))break;continue}
    rest=true;
    let ok=false;
    if(mode==='num'){if(/^\d{1,3}(\.\d{3})*,\d{2}$/.test(t)||/^(€|EUR)$/.test(t))break;ok=/^[A-Za-z0-9ÄÖÜäöü\-\/.,:_()+]+$/.test(t)&&(/\d/.test(t)||/^[A-ZÄÖÜ]{1,3}[.\-\/]?$/.test(t)||(/^[A-Z][a-z]{1,2}$/.test(t)&&row[i+1]&&/\d/.test(row[i+1].t)))}
    else if(mode==='code')ok=/^[A-Z0-9]{6,11}[.,]?$/.test(t);
    else if(mode==='addr'){if(/:$/.test(t)&&out.length)break;ok=/^[\p{Lu}\d]/u.test(t)||PREP.test(t)||/^[a-e][.,]?$/.test(t)||/^(an|am|im|in|der|dem|den|bei)$/.test(t)}
    else if(mode==='name'){if(!out.length&&/^(Herrn?|Frau|Hr\.|Fr\.)[,]?$/.test(t))continue;ok=!/(nummer|nr\.?|ung|keit|heit|schaft|datum|zeichen|vertrag|konto|adresse|anschrift|betrag|straße)[.,:]?$/i.test(t)&&(/^(Dr\.?|Prof\.?|Dipl\.-?\S*|von|van|de|der|zu)$/.test(t)||(t.length>1&&/^\p{Lu}[\p{L}'\-]*[.,]?$/u.test(t)))}
    else if(mode==='geb'){const pv=out[out.length-1];if(pv&&/\d/.test(pv.t)&&!/^(in|am)$/.test(t)&&!/\d/.test(t))break;if(pv&&/^[A-ZÄÖÜ]/.test(pv.t)&&out.some(o=>/\d/.test(o.t)))break;ok=/\d/.test(t)||/^[A-ZÄÖÜ][a-zäöüß'\-]+[,.]?$/.test(t)||/^[A-ZÄÖÜ]{2,}[,.]?$/.test(t)||/^(in|am|im|an|der|bei)$/.test(t)}
    if(!ok)break;out.push(row[i]);n++;if(mode==='name'&&/,$/.test(t))break;
  }
  if(mode==='num'){while(out.length&&!/\d/.test(out[out.length-1].t))out.pop()}
  if(mode==='name'||mode==='geb'){while(out.length&&/^(und|von|van|de|der|zu|in|am|im|an|bei)$/.test(out[out.length-1].t))out.pop()}
  return{w:out,rest};
}
function detect(p){
  const rows=p.rowsW;for(const w of p.words){w.cats=[];w.wk=new Set()}
  const texts=rows.map(rowText);
  const full=texts.map(t=>t.s).join('\n');
  p.isID=(ISID_RE.test(full)&&p.words.length<160&&!/sehr\s+geehrte|liebe[rs]?\s|hallo|guten\s+tag|mit\s+freundlichen/i.test(full))||texts.some(t=>/<{2,}/.test(t.s)&&t.s.replace(/\s/g,'').length>20);
  const add=(w,c,weak)=>{if(!w.cats.includes(c)){w.cats.push(c);if(weak)w.wk.add(c)}else if(!weak)w.wk.delete(c)};
  const plzRows=[];
  const MEO=(typeof ME!=='undefined'&&ME)||{};const MEN=[];const MEW=[];
  [MEO.plz,...String(MEO.nummern||'').split(/[\n,;]+/)].forEach(x=>{const n=String(x||'').toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g,'');if(n.length>=4&&/\d/.test(n))MEN.push(n)});
  if(MEO.geb){const g=String(MEO.geb).trim();let d=g.match(/(\d{1,2})\D+(\d{1,2})\D+(\d{2,4})/);const dg=g.replace(/\D/g,'');
    if(!d&&dg.length===8)d=[0,dg.slice(0,2),dg.slice(2,4),dg.slice(4)];else if(!d&&dg.length===6)d=[0,dg.slice(0,2),dg.slice(2,4),(+dg.slice(4)>30?'19':'20')+dg.slice(4)];
    if(d){const dd=d[1].padStart(2,'0'),mm=d[2].padStart(2,'0'),yy=d[3].length===2?((+d[3]>30?'19':'20')+d[3]):d[3],D=String(+d[1]),M=String(+d[2]);
      const MON=['JANUAR','FEBRUAR','MÄRZ','APRIL','MAI','JUNI','JULI','AUGUST','SEPTEMBER','OKTOBER','NOVEMBER','DEZEMBER'][+mm-1]||'';
      [dd+mm+yy,dd+mm+yy.slice(-2),D+M+yy,D+M+yy.slice(-2),dd+M+yy,D+mm+yy,D+MON+yy,dd+MON+yy].forEach(x=>MEN.push(x))}}
  const STW=new Set(String(MEO.strasse||'').split(/[\s\-]+/).map(fold).filter(f=>f.length>=3&&!/^(str|strasse|weg|platz)$/.test(f)));
  [MEO.vorname,MEO.nachname,MEO.strasse,MEO.gebort].forEach(x=>String(x||'').split(/[\s\-]+/).forEach(y=>{const f=fold(y);if(f.length>=3&&!/^(str|strasse|weg|platz)$/.test(f))MEW.push(f)}));
  const fuzzy=LIST.map(x=>x.trim()).filter(x=>!/[*\s]/.test(x)&&normW(x).length>=5).map(normW);
  const custom=LIST.map(x=>x.trim()).filter(x=>x.length>1).map(x=>{try{return new RegExp(NB+x.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'[A-Za-zÄÖÜäöüß0-9\\-\\/.]*').replace(/\s+/g,'\\s+')+'(?![A-Za-zÄÖÜäöüß0-9])','gi')}catch(e){return null}}).filter(Boolean);
  rows.forEach((row,ri)=>{
    const {s,pos}=texts[ri];
    const markR=(a,b,c)=>pos.forEach((q,i)=>{if(q[0]<b&&q[1]>a)add(row[i],c)});
    const each=(re,fn)=>{re.lastIndex=0;let m;while((m=re.exec(s))){fn(m);if(m[0].length===0)re.lastIndex++}};
    const label=(re,cat,mode,weak)=>each(re,m=>{const end=m.index+m[0].length;const r=collect(row,pos,end,mode);if(r.w.length)r.w.forEach(w=>add(w,cat,weak));else if(!r.rest&&ri+1<rows.length&&(/^\s*:/.test(s.slice(end))||/:\s*$/.test(m[0])||s.slice(0,m.index).replace(/[^\p{L}\d]/gu,'').length<=3)){const nt=texts[ri+1];const r2=collect(rows[ri+1],nt.pos,0,mode);r2.w.forEach(w=>add(w,cat,weak))}});
    // Bank
    each(IBAN_RE,m=>{if(m[0].replace(/\s/g,'').length>=15)markR(m.index,m.index+m[0].length,'iban')});
    each(IBANL_RE,m=>{const end=m.index+m[0].length;let r=collect(row,pos,end,'num'),tgt=row;if(!r.w.length&&!r.rest&&ri+1<rows.length)r=collect(rows[ri+1],texts[ri+1].pos,0,'num');const dg=r.w.map(w=>w.t).join('').replace(/\D/g,'').length;if(dg>=6||r.w.some(w=>/[A-Z]{2}\d{2}/.test(w.t)))r.w.forEach(w=>add(w,'iban'))});label(BIC_RE,'iban','code');
    // Nummern
    label(NUMK_RE,'kennz','num');label(GENNUM_RE,'kennz','num');label(NUMP_RE,'nummern','num');
    // Kontakt
    each(MAIL_RE,m=>pos.forEach((q,i)=>{if(q[0]<m.index+m[0].length&&q[1]>m.index)add(row[i],'kontakt',true)}));
    each(PHONE_RE,m=>{if(m[0].replace(/\D/g,'').length>=7)pos.forEach((q,i)=>{if(q[0]<m.index+m[0].length&&q[1]>m.index)add(row[i],'kontakt',true)})});
    label(TEL_RE,'kontakt','num',true);
    // Geburt
    label(GEB_RE,'geburt','geb');
    each(GEB_RE,m=>{const end=m.index+m[0].length;const re=new RegExp(DATE_RE.source,'g');re.lastIndex=end;const d=re.exec(s);if(d&&d.index-end<40){markR(d.index,d.index+d[0].length,'geburt');return}const rest=s.length-end;if(rest<40&&ri+1<rows.length){const nt=texts[ri+1];const d2=new RegExp(DATE_RE.source,'g').exec(nt.s);if(d2&&rest+d2.index<40)nt.pos.forEach((q,i)=>{if(q[0]<d2.index+d2[0].length&&q[1]>d2.index)add(rows[ri+1][i],'geburt')})}});
    // Namen
    label(ANREDE_RE,'namen','name',true);{const before=new Set(row.filter(w=>w.cats.includes('namen')&&!w.wk.has('namen')));label(NAMEL_RE,'namen','name');const sendLab=/(ansprechpartner|sachbearbeiter|bearbeiter|empfänger|berater|betreuer)(in)?\s*:/i.test(s);row.forEach(w=>{if(w.cats.includes('namen')&&!w.wk.has('namen')&&!before.has(w)){if(sendLab)w.wk.add('namen');else w.pn=1}})}
    each(/(?<![A-Z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/g,m=>{const t=m[0];if((t.match(/\d/g)||[]).length>=3&&(t.match(/[A-Z]/g)||[]).length>=3)markR(m.index,m.index+t.length,'nummern')});
    // Kfz-Kennzeichen (z. B. E-AB 1234)
    each(/(?<![A-Za-zÄÖÜ0-9])[A-ZÄÖÜ]{1,3}[-\s][A-Z]{1,2}\s?\d{1,4}[EH]?(?![A-Za-z0-9])/g,m=>markR(m.index,m.index+m[0].length,'nummern'));
    // Lange Zahlen
    row.forEach(w=>{const d=(w.t.match(/\d/g)||[]).length;if(d>=6&&!/,\d{2}(?!\d)/.test(w.t)&&!/^\d{1,2}\.\d{1,2}\.\d{2,4}[.,]?$/.test(w.t))add(w,'lang')});
    each(GROUPS_RE,m=>{if(m[0].replace(/\D/g,'').length>=8)markR(m.index,m.index+m[0].length,'lang')});
    row.forEach((w,i)=>{if(w.cats.includes('lang')&&/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(w.t)){const nx=row[i+1];if(nx&&/^(kWh|km|kg|m³|m3|m²|m2|qm|Euro|EUR|€|Liter|l|%|Stück|Std\.?|Minuten|Punkte)[.,:]?$/i.test(nx.t))w.cats=w.cats.filter(c=>c!=='lang')}});
    // Datum
    each(DATE_RE,m=>markR(m.index,m.index+m[0].length,'datum'));
    // Adresse
    label(POSTFACH_RE,'adresse','num',true);label(ADRL_RE,'adresse','addr');
    each(PLZ_RE,m=>{const city=m[2].split(/\s/)[0];if(NOT_CITY.test(city))return;const a=m.index,pe=a+m[0].indexOf(m[1])+5;
      {const b2=S.ortZeigen?pe:a+m[0].length;pos.forEach((q,i)=>{if(q[0]<b2&&q[1]>a)add(row[i],'adresse',true)})}
      const ws=row.filter((w,i)=>pos[i][0]<a+m[0].length&&pos[i][1]>a);const near=row.filter(w=>w.x1>Math.min(...ws.map(v=>v.x0))-(w.y1-w.y0)*8&&w.x0<Math.max(...ws.map(v=>v.x1))+(w.y1-w.y0)*3);if(near.length>6)return;plzRows.push({ri,x0:Math.min(...ws.map(w=>w.x0)),x1:Math.max(...ws.map(w=>w.x1)),inst:INST.test(near.map(w=>w.t).join(' '))})});
    row.forEach((w,i)=>{if(i>0&&HNR.test(w.t)&&(STREET.test(row[i-1].t.replace(/[,]$/,''))||(i>1&&PREP.test(row[i-2].t)&&/^[A-ZÄÖÜ]/.test(row[i-1].t)))){add(w,'adresse',true);let k=i-1;let c=0;const st=STREET.test(row[i-1].t.replace(/[,]$/,''));while(k>=0&&c<4&&(c===0||!st?(/^[A-ZÄÖÜ]/.test(row[k].t)||PREP.test(row[k].t)):PREP.test(row[k].t))&&!/:$/.test(row[k].t)){add(row[k],'adresse',true);k--;c++}}});
    // Ausweis
    if(p.isID){
      if(/<{2,}/.test(s))row.forEach(w=>add(w,'ausweis'));
      row.forEach(w=>{const t=w.t.replace(/[.,;:]+$/,'');if(/\d/.test(t)||(t.length>=2&&/^[A-ZÄÖÜ0-9][A-ZÄÖÜ0-9.\-\/<']*$/.test(t)&&!ID_STOP.has(t)))add(w,'ausweis')});
    }
    // Meine Daten: Nummern, PLZ, Geburtsdatum auch über mehrere Wörter verteilt
    if(MEN.length){const al=row.map(w=>w.t.toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g,''));
      for(let i=0;i<row.length;i++){let acc='';for(let j=i;j<row.length&&j<i+8;j++){acc+=al[j];if(!acc)break;if(MEN.some(n=>acc===n||(acc.length>=n.length&&acc.startsWith(n)&&j===i))){for(let k=i;k<=j;k++)add(row[k],'eigen');break}if(!MEN.some(n=>n.startsWith(acc)))break}}}
    if(MEW.length){const MS=new Set(MEW);row.forEach((w,i)=>{if(nameHitRaw(w.t,MS)){add(w,'eigen');if(STW.size&&nameHitRaw(w.t,STW)){const nx=row[i+1],pv=row[i-1];if(nx&&/^\d{1,4}\s?[a-zA-Z]?[,.]?$/.test(nx.t))add(nx,'eigen');if(pv&&/^(am|an|im|in|auf|zum|zur|an der|unter|hinter|alte[rn]?)$/i.test(pv.t))add(pv,'eigen')}}const o=row[i+1];if(o&&o.x0-w.x1<(w.y1-w.y0)*0.9&&/^\p{L}{1,8}$/u.test(w.t)&&nameHitRaw(w.t+o.t,MS)){add(w,'eigen');add(o,'eigen')}})}
    // Eigene Liste
    custom.forEach(re=>each(re,m=>markR(m.index,m.index+m[0].length,'eigen')));
    fuzzy.forEach(f=>row.forEach(w=>{const n=normW(w.t);if(n.length>=f.length-2&&lev(n,f,f.length>=9?2:1)<=(f.length>=9?2:1))add(w,'eigen')}));
    // Vornamen-Liste: Vorname + Nachname, Nachname, Vorname
    const isSur=t0=>{const t=t0&&FX(t0);return !!t&&/^\p{Lu}[\p{L}'\-]+[,.]?$/u.test(t)&&!NAME_STOP.has(normW(t))&&!/(stra(ß|ss)e|weg|allee|platz|gmbh|nummer|datum|zeichen|ung|keit|heit|schaft|konto|rechnung)$/.test(normW(t))};
    row.forEach((w,i)=>{const n=normW(w.t);if(!FIRST.has(n)||!/^\p{Lu}/u.test(w.t))return;const nx=row[i+1],pr=row[i-1];let hit=false;
      if(nx&&isSur(nx.t)){add(w,'namen',true);add(nx,'namen',true);hit=true;const n2=row[i+2];if(n2&&isSur(n2.t)&&FIRST.has(normW(nx.t)))add(n2,'namen',true)}
      if(pr&&/,$/.test(pr.t)&&isSur(pr.t)){add(w,'namen',true);add(pr,'namen',true);hit=true}
      if(!hit&&pr&&/^(hallo|hi|moin|servus|dear|liebe|lieber|tag)[,]?$/i.test(pr.t)){add(w,'namen',true);hit=true}
      // einzelner Vorname im Text ("Bring Maria mit", "Ihre Ehefrau Anna")
      if(!hit&&!LONE_NO.has(n)&&!(pr&&/^(st\.?|sankt|hl\.?|herrn?|frau|dr\.?|prof\.?)$/i.test(pr.t))&&!(nx&&/^(-|stra(ß|ss)e|str\.?|weg|platz|allee|ring|gasse|haus|hospital|klinik|krankenhaus|stift|schule|kirche|apotheke|gmbh)$/i.test(nx.t)))add(w,'namen',true)});
    // Unterschrift nach Grußformel
    if(GRUSS_RE.test(s)){for(let k=ri+1;k<=Math.min(rows.length-1,ri+3);k++){const r=rows[k];const txt=r.map(w=>w.t).join(' ');if(r.length>5||/\d/.test(txt)||INST.test(txt))break;const caps=r.filter(w=>isSur(w.t)||/^(Dr\.?|Prof\.?|von|van|de)$/.test(w.t));if(!caps.length||/^(ihre?|das|der|die|team)$/i.test(r[0].t))continue;caps.forEach(w=>add(w,'namen',true));break}}
  });
  const blk=addrBlock(p);p.blk=blk?{score:blk.score,lines:blk.lines.length}:null;
  if(blk){blk.lines.forEach(l=>l.forEach(w=>add(w,'adresse')));blk.names.forEach(w=>add(w,'namen'))}
  p.streets=blk?blk.streets:[];p.plzE=blk?blk.lines.flat().map(w=>w.t.replace(/[^\d]/g,'')).filter(x=>x.length===5):[];p.recip=blk?blk.names.map(w=>normW(w.t)).filter(n=>n.length>=3):[];p.blk=blk?{score:blk.score,lines:blk.lines.length,y0:Math.min(...blk.lines.flat().map(w=>w.y0)),y1:Math.max(...blk.lines.flat().map(w=>w.y1))}:null;
  p.auto=S.adressfeld&&blk&&!p.noAuto?blk.box:null;
  if(S.streng&&p.ramp&&!S.einfach)p.ramp.forEach((i,k)=>{const w=p.words[i];if(!w)return;const l=(p.rampL||[])[k]||'';add(w,/NAME/.test(l)&&!/STREET/.test(l)?'namen':/STREET|BUILDING|SECONDARY/.test(l)?'adresse':'nummern')});
  if(p.ner&&S.detektiv!==false&&!S.einfach){const ret=new Set();(p.rowsW||[]).forEach(r=>{const t=r.map(w=>w.t).join(' ');if(/[·|•]/.test(t)&&/\b\d{5}\b/.test(t)&&!r.some(w=>w.cats.includes('adresse')&&w.cats.includes('namen')))r.forEach(w=>ret.add(w))});
    p.ner.forEach(i=>{const w=p.words[i];if(w&&!ret.has(w)&&!/\d/.test(w.t)&&!NOTNAME.has(fold(w.t))&&!/^(platz|stra(ß|ss)e|str\.?|weg|allee|gasse|ring|damm|ufer)[,.]?$/i.test(w.t))add(w,'namen',true)})}
  wholeGroups(p);freeDates(p);
  // Lage in der Wohnung: "2. OG links"
  rows.forEach(r=>r.forEach((w,i)=>{const pr=r[i-1];if(pr&&pr.cats.length&&/^(links|rechts|mitte|li\.?|re\.?|vorne?|hinten)[,.]?$/i.test(w.t)&&/^(OG|EG|DG|UG|KG|HP|Etage|Stock|Geschoss|Obergeschoss|Erdgeschoss|Dachgeschoss)[,.]?$/i.test(pr.t))pr.cats.forEach(c=>add(w,c))}));
  // Reserve: Zeilen direkt über PLZ und Ort (Name, Straße), nur wenn kein Block erkannt
  const H=p.h||1;
  if(!blk)plzRows.forEach(pr=>{
    if(pr.inst)return;const row=rows[pr.ri];const y=row[0].y0;if(y>H*0.6)return;
    const width=Math.max(pr.x1-pr.x0,1);let prevY=y;
    for(let k=pr.ri-1,c=0;k>=0&&c<3;k--,c++){
      const r=rows[k];const ws=r.filter(w=>w.x1>pr.x0-width*0.15&&w.x0<pr.x0+Math.max(width*1.6,(p.w||1)*0.3));
      if(!ws.length)break;
      const h=Math.max(...ws.map(w=>w.y1-w.y0));const bottom=Math.max(...ws.map(w=>w.y1));
      if(prevY-bottom>h*1.6)break;
      const txt=ws.map(w=>w.t).join(' ');
      if(ws.length>7||INST.test(txt)||/:/.test(txt))break;
      ws.forEach(w=>{add(w,'adresse');const n=normW(w.t);if(!/\d/.test(w.t)&&!STREET.test(w.t.replace(/[,.]$/,''))&&/^[A-ZÄÖÜ]/.test(w.t)&&n.length>=2&&!NAME_STOP.has(n))add(w,'namen')});prevY=Math.min(...ws.map(w=>w.y0));
    }
  });
  bezugZeile(p);
  for(const row of p.rowsW)row.forEach((w,i)=>{if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(w.t)){const nx=row[i+1];if(nx&&/^(kWh|km|kg|m³|m3|m²|m2|qm|Euro|EUR|€|Liter|l|%|Stück|Std\.?|Minuten|Punkte)[.,:]?$/i.test(nx.t))w.cats=w.cats.filter(c=>c!=='lang'&&c!=='nummern'&&c!=='kennz')}});
  // Ausweisnummer im Text
  for(const row of p.rowsW){const t=row.map(w=>w.t).join(' ');if(/ausweis|reisepass|\bpass\b|aufenthaltstitel|führerschein|dokumentennummer/i.test(t))row.forEach(w=>{const x=w.t.replace(/[.,;:]+$/,'');if(/^[A-Z0-9]{8,12}$/.test(x)&&/\d/.test(x)&&/[A-Z]/.test(x))w.cats.includes('ausweis')||w.cats.push('ausweis')})}
  if(S.einfach){for(const w of p.words)w.cats=w.cats.filter(c=>c==='eigen'||c==='iban');p.auto=null}
}
// DIN-5008-Bezugszeichenzeile: kleine Überschriften (Ihr Zeichen, Unser Zeichen, Datum …), Werte darunter
const BZ_RE=/^(ihr(e)?\s+zeichen|ihre?\s+nachricht(\s+vom)?|unser\s+zeichen|mein\s+zeichen|aktenzeichen|gesch[äa]ftszeichen|kundennummer|kunden-?nr\.?|vorgang|datum|auskunft(\s+erteilt)?|telefon|durchwahl|name|bearbeiter(in)?|sachbearbeiter(in)?|zimmer|e-?mail)$/i;
function bezugZeile(p){const rows=p.rowsW;
  for(let ri=0;ri+1<rows.length;ri++){const r=rows[ri];const hs=r.map(w=>w.y1-w.y0).sort((a,b)=>a-b);const h=hs[hs.length>>1]||10;
    // Überschriften in Gruppen teilen
    const gs=[];let cur=[r[0]];for(let i=1;i<=r.length;i++){if(i===r.length||r[i].x0-r[i-1].x1>h*1.6){gs.push(cur);if(i<r.length)cur=[r[i]]}else cur.push(r[i])}
    const heads=gs.map(g=>({t:g.map(w=>w.t).join(' ').replace(/[:]$/,''),x0:g[0].x0,x1:g[g.length-1].x1})).filter(g=>BZ_RE.test(g.t));
    if(heads.length<2||heads.length<gs.length*0.6)continue;
    const nx=rows[ri+1];if(!nx||Math.min(...nx.map(w=>w.y0))-Math.max(...r.map(w=>w.y1))>h*2.5)continue;
    heads.sort((a,b)=>a.x0-b.x0);
    const allG=gs.map(g=>({t:g.map(w=>w.t).join(' ').replace(/[:]$/,''),x0:g[0].x0,x1:g[g.length-1].x1}));
    for(const w of nx){let hd=null,bo=0;for(const g of allG){const o=Math.min(w.x1,Math.max(g.x1,g.x0+h*8))-Math.max(w.x0,g.x0-h*0.5);if(o>bo){bo=o;hd=g}}if(!hd||!BZ_RE.test(hd.t))continue;
      if(/zeichen|aktenzeichen|kunden|vorgang/i.test(hd.t)){if(/\d|^[A-Z]{2,}/.test(w.t))w.cats.includes('kennz')||w.cats.push('kennz')}
      else if(S.absender&&!S.streng&&/auskunft|telefon|durchwahl|^name$|bearbeiter|zimmer|mail/i.test(hd.t))w.cats=w.cats.filter(c=>!['namen','kontakt','lang','nummern','kennz','adresse'].includes(c))}
    ri++}}
// Ganze Nummer schwärzen: Teile direkt daneben (Ziffern, einzelne Großbuchstaben, / -) gehören dazu
function wholeGroups(p){const NUMC=['nummern','kennz','iban','lang','eigen','ausweis'];
  for(const row of p.rowsW){let changed=true,guard=0;while(changed&&guard++<6){changed=false;
    row.forEach((w,i)=>{const c=w.cats.find(x=>NUMC.includes(x));if(!c||!/\d/.test(w.t))return;const h=w.y1-w.y0;
      for(const j of [i-1,i+1]){const o=row[j];if(!o||o.cats.includes(c))continue;const gap=j<i?w.x0-o.x1:o.x0-w.x1;if(gap>h*1.1)continue;const t=o.t.replace(/[.,;:)]$/,'');
        if(/:$/.test(o.t)||/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(t))continue;
        if(/^[A-Z0-9][A-Z0-9\-\/.]*$/.test(t)&&(/\d/.test(t)||t.length<=3)){o.cats.push(c);changed=true}}})}}}
// Datum nie schwärzen – außer Geburtsdatum, Ausweis oder „Meine Daten“
function freeDates(p){for(const row of p.rowsW){const {s,pos}=rowText(row);DATE_RE.lastIndex=0;let m;while((m=DATE_RE.exec(s))){const a=m.index,b=a+m[0].length;
  row.forEach((w,i)=>{if(pos[i][0]<b&&pos[i][1]>a&&!w.cats.some(c=>c==='geburt'||c==='ausweis'||c==='eigen'))w.cats=w.cats.filter(c=>c==='datum')})}}}
const ANR_RE=/^(herrn?|frau|familie|fam\.|eheleute|firma|herrn und frau|an\s|an$|z\.\s?hd|c\/o)(?![\p{L}])/iu;
const SALUT_RE=/^(sehr|liebe[rs]?|hallo|guten|betreff|betr\.|ihr\s+zeichen|unser\s+zeichen|datum|seite)/i;
const PLZL_RE=/(?<![\d])(?:D[-\s]?)?\d{5}\s*\p{Lu}[\p{L}\-]+/u;
const LOWOK=/^(und|u\.|c\/o|von|van|de|der|den|dem|zu|zur|zum|bei|im|am|an|auf|in|a|b|c|d|e|z\.|hd\.|z\.hd\.)$/i;
function isStreetLine(ws){for(let i=0;i<ws.length;i++){const t=ws[i].t.replace(/[,]$/,'');if(/^Postfach$/i.test(t)&&ws[i+1]&&/\d/.test(ws[i+1].t))return true;
  if(i>0&&HNR.test(ws[i].t)){const pv=ws[i-1].t.replace(/[,]$/,'');if(STREET.test(pv)||/(str\.|straße|strasse|weg|platz|allee|ring)$/i.test(pv))return true;if(i>1&&PREP.test(ws[i-2].t)&&/^\p{Lu}/u.test(pv))return true}
  if(/^\p{Lu}[\p{L}\-]*(stra(ß|ss)e|str\.)\d{1,4}[a-z]?$/iu.test(t))return true}return false}
function addrBlock(p){
  const H=p.h||1,Wd=p.w||1;
  const all=p.words.filter(w=>/[\p{L}\d]{2,}/u.test(w.t));if(all.length<3)return null;
  const hs=all.map(w=>w.y1-w.y0).sort((a,b)=>a-b),mh=hs[hs.length>>1]||10;
  const minY=Math.min(...all.map(w=>w.y0)),maxY=Math.max(...all.map(w=>w.y1));
  // Zeilen in Abschnitte teilen (großer Abstand = andere Spalte)
  const segs=[];
  for(const row of p.rowsW){row.forEach((w,i)=>{w.sepA='';if(i>0&&/^[·|•\-–.]$/.test(w.t))row[i-1].sepA=w.t});const ws=row.filter(w=>/[\p{L}\d]/u.test(w.t));if(!ws.length)continue;
    const rh=ws.map(w=>w.y1-w.y0).sort((a,b)=>a-b)[ws.length>>1];let cur=[ws[0]];
    for(let i=1;i<=ws.length;i++){if(i===ws.length||ws[i].x0-ws[i-1].x1>Math.max(rh,mh)*2.6){segs.push(cur);if(i<ws.length)cur=[ws[i]]}else cur.push(ws[i])}}
  const L=segs.map(ws=>{const h=ws.map(w=>w.y1-w.y0).sort((a,b)=>a-b)[ws.length>>1];const txt=ws.map(w=>ND(w.t)+(w.sepA?' '+w.sepA:'')).join(' ');
    const al=ws.filter(w=>/^[\p{L}]/u.test(w.t)&&w.t.replace(/[^\p{L}]/gu,'').length>1);const low=al.filter(w=>/^\p{Ll}/u.test(w.t)&&!LOWOK.test(w.t)).length;
    const like=ws.length<=7&&low<=Math.max(al.length<=4?1:0,Math.floor(al.length*0.34))&&!/:\s*\S|:$/.test(txt)&&!SALUT_RE.test(txt)&&!DATE_RE.test(txt)&&(DATE_RE.lastIndex=0,true)&&!GRUSS_RE.test(txt);
    return{ws,txt,h,x0:Math.min(...ws.map(w=>w.x0)),x1:Math.max(...ws.map(w=>w.x1)),y0:Math.min(...ws.map(w=>w.y0)),y1:Math.max(...ws.map(w=>w.y1)),like}}).filter(l=>l.y0<minY+(maxY-minY)*0.62).sort((a,b)=>a.y0-b.y0);
  // Läufe: untereinander, linksbündig, kleiner Zeilenabstand
  const runs=[];
  for(const l of L){let best=null,bg=1e9;
    for(const r of runs){if(r.closed)continue;const last=r.ls[r.ls.length-1];const hh=Math.max(last.h,l.h,mh*0.8);const gap=l.y0-last.y1;
      if(Math.abs(l.x0-r.x0)<hh*2.5&&gap>-hh*0.5&&gap<hh*1.9&&gap<bg){best=r;bg=gap}}
    if(best){if(l.like)best.ls.push(l);else best.closed=true}else if(l.like)runs.push({x0:l.x0,ls:[l]})}
  let top=null;
  for(const r of runs){const ls=r.ls;if(ls.length<2&&!PLZL_RE.test(ls[0].txt))continue;
    let sc=0;const n=ls.length;
    let pi=-1;ls.forEach((l,i)=>{if(PLZL_RE.test(l.txt)&&!SEP_RE.test(l.txt))pi=i});
    if(pi>=0){sc+=4;if(pi>=n-2)sc+=1}
    if(ls.slice(0,2).some(l=>ANR_RE.test(l.txt)))sc+=2;
    const si=ls.findIndex(l=>isStreetLine(l.ws));if(si>=0)sc+=2;
    if(n>=2&&n<=7)sc+=1;if(n>8)sc-=3;
    const rh=ls.map(l=>l.h).sort((a,b)=>a-b)[n>>1];if(rh>mh*1.45)sc-=3;
    if(ls.filter(l=>SEP_RE.test(l.txt)).length*2>n)sc-=2;
    if(ls.every(l=>INST.test(l.txt)))sc-=2;
    if(ls[0].y0<minY+(maxY-minY)*0.04&&rh>mh*1.2)sc-=1;
    const need=(si>=0&&n>=3&&pi<0)?3:4;
    if(sc>=need&&(!top||sc>top.sc||(sc===top.sc&&ls[0].y0>top.ls[0].y0)))top={sc,ls,pi,si}}
  if(!top)return null;
  // Nachbar-Läufe dazunehmen, wenn eine Leerzeile die Anschrift teilt (z. B. Straße / Leerzeile / PLZ Ort)
  const near=(a,b)=>{const hh=Math.max(a.h,b.h,mh*0.8);return Math.abs(a.x0-b.x0)<hh*2.5&&b.y0-a.y1>-hh*0.5&&b.y0-a.y1<hh*3.6};
  for(const r of runs){if(r.ls===top.ls)continue;const ls=r.ls;
    const strong=ls.some(l=>ANR_RE.test(l.txt))||ls.some(l=>isStreetLine(l.ws))||ls.some(l=>PLZL_RE.test(l.txt)&&!SEP_RE.test(l.txt));
    if(!strong||ls.some(l=>SEP_RE.test(l.txt)))continue;
    if(near(ls[ls.length-1],top.ls[0])&&ls.length+top.ls.length<=8){top.ls=ls.concat(top.ls);top.pi+=top.pi>=0?ls.length:0;top.si=top.si>=0?top.si+ls.length:-1}
    else if(near(top.ls[top.ls.length-1],ls[0])&&ls.length+top.ls.length<=8)top.ls=top.ls.concat(ls)}
  top.pi=-1;top.si=-1;top.ls.forEach((l,i)=>{if(PLZL_RE.test(l.txt)&&!SEP_RE.test(l.txt))top.pi=i;if(top.si<0&&isStreetLine(l.ws))top.si=i});
  // Absenderzeile (klein, mit · oder Firma) oben im Lauf: gehört zum Absender
  {let k=0;const rh0=top.ls.map(l=>l.h).sort((a,b)=>a-b)[top.ls.length>>1];while(k<top.ls.length-2&&!ANR_RE.test(top.ls[k].txt)&&(SEP_RE.test(top.ls[k].txt)||top.ls[k].h<rh0*0.8||(INST.test(top.ls[k].txt)&&/\d{5}/.test(top.ls[k].txt))||(/\d{5}/.test(top.ls[k].txt)&&top.ls.slice(k+1).some(l=>PLZL_RE.test(l.txt)))))k++;
   if(k&&S.absender){top.ls=top.ls.slice(k);top.pi=-1;top.si=-1;top.ls.forEach((l,i)=>{if(PLZL_RE.test(l.txt)&&!SEP_RE.test(l.txt))top.pi=i;if(top.si<0&&isStreetLine(l.ws))top.si=i})}}
  const ls=top.ls,rh=ls.map(l=>l.h).sort((a,b)=>a-b)[ls.length>>1];
  const stop=Math.min(top.si>=0?top.si:99,top.pi>=0?top.pi:99,ls.length);
  const city=top.pi>=0?normW((ls[top.pi].txt.match(/\d{5}\s*(\p{Lu}[\p{L}\-]+)/u)||[])[1]||''):'';
  const names=[];
  for(let i=0;i<stop;i++){const l=ls[i];if(l.h<rh*0.8||SEP_RE.test(l.txt)||INST.test(l.txt))continue;
    for(const w of l.ws){const t=w.t.replace(/[,.]$/,'');const n=normW(t);
      if(!n||n.length<2||/\d/.test(t)||/^(herrn?|frau|familie|fam|eheleute|firma|und|an|c\/o|co|z|hd|dr|prof|von|van|de|der|zu)$/i.test(n)||NAME_STOP.has(n)||n===city)continue;
      if(/^\p{Lu}/u.test(FX(t)))names.push(w)}}
  const sel=ls.flatMap(l=>l.ws);const hh=Math.max(rh,mh),pad=hh*0.55,px=hh*1.2;
  const streets=[];if(top.si>=0)for(const w of ls[top.si].ws){const n=normW(w.t);if(n.length>=5&&!/^(strasse|straße|str)$/.test(n))streets.push(n)}
  return{score:top.sc,lines:ls.map(l=>l.ws),names,streets,box:{x0:Math.max(0,Math.min(...sel.map(w=>w.x0))-px),y0:Math.max(0,Math.min(...sel.map(w=>w.y0))-pad),x1:Math.min(Wd,Math.max(...sel.map(w=>w.x1))+px),y1:Math.min(H,Math.max(...sel.map(w=>w.y1))+pad)}};
}
function nameTokens(p){const s=new Set();for(const w of p.words){if(!w.cats.includes('namen')||(w.wk&&w.wk.has('namen')))continue;const n=normW(w.t);if(n.length>=3&&/^\p{Lu}/u.test(FX(w.t))&&!/\d/.test(w.t)&&!NAME_STOP.has(n)&&!FIRST.has(n))s.add(n)}return s}
const SENDL_RE=/^(tel(efon|\.)?|fon|fax|telefax|e-?mail|mail|internet|web|www|homepage|ansprechpartner(in)?|ihr(e)?\s+(ansprechpartner(in)?|berater(in)?|betreuer(in)?|sachbearbeiter(in)?|kundenbetreuer(in)?)|sachbearbeiter(in)?|bearbeiter(in)?|bearbeitet\s+von|auskunf?t?(\s+erteilt)?|zimmer|raum|durchwahl|sprechzeiten|öffnungszeiten|servicezeiten|kontakt|kundenservice|kundenbetreuung|service|hotline|zentrale|vermittlung|besucheranschrift|hausanschrift|dienstgebäude|abteilung|dienststelle|sachgebiet|team|berater(in)?)\b/i;
const FOOT_RE=/(bankverbindung|iban|bic|sitz\b|sitz:|geschäftsführ|vorstand|registergericht|amtsgericht|hrb|hra|\bust\b|ust-?id|steuer-?nr|aufsichtsrat|vorsitz|www\.|\.de\b|telefon|telefax|e-?mail|gläubiger-?id|handelsregister)/i;
const PAY_RE=/(überweis|einzahl|zahlen\s+sie|zahlung|auf\s+(das|unser)(e)?\s+(unten\s+genannte\s+)?konto|zahlungsempfänger|empfänger|bankverbindung|unser(e)?\s+(konto|bank))/i;
const MYPAY_RE=/(ihr(e|em|er)?\s+(konto|iban|bank)|abbuch|lastschrift|mandat|erstatt|gutschr|von\s+ihrem|auszahl|überwiesen\s+auf|zahlen\s+wir)/i;
function keepSender(list,recIn){
  for(const p of list)for(const w of p.words)w.keep=false;
  if(!S.absender)return;
  const rec=recIn||recTokens(list);
  const isRec=w=>nameHitRaw(w.t,rec)||w.t.split('-').some(x=>nameHitRaw(x,rec));
  const letterDocs=new Set(list.filter(p=>p.blk).map(p=>(p.doc?p.doc.id:0)));
  const drop=(w,cs)=>{if(w.cats.includes('eigen')||isRec(w))return;if(w.cats.includes('kontakt')||w.cats.includes('adresse'))cs=cs.concat(['lang']);const before=w.cats.length;w.cats=w.cats.filter(c=>!cs.includes(c));if(w.cats.length!==before||!w.cats.length)w.keep=true};
  for(const p of list){
    const H=p.h||1,rows=p.rowsW;const all=p.words;if(!all.length)continue;
    const hs=all.map(w=>w.y1-w.y0).sort((a,b)=>a-b),mh=hs[hs.length>>1]||10;
    const letter=!!p.blk||letterDocs.has((p.doc?p.doc.id:0));
    if(letter){
    let bodyY=H*0.5;for(const r of rows){const t=r.map(w=>w.t).join(' ');if(/^\s*(sehr\s+geehrte|liebe[rs]?\s|hallo|guten\s+tag)/i.test(t)){bodyY=Math.min(bodyY,Math.min(...r.map(w=>w.y0)));break}}
    // 1) Briefkopf: alles über dem Adressfeld
    if(p.blk&&p.blk.score>=5){const top=p.blk.y0;let prot=-1;rows.forEach((r,ri)=>{if(Math.max(...r.map(w=>w.y1))>=top)return;const rt=r.map(w=>w.t).join(' ');if(ANR_RE.test(rt))prot=ri+4;if(ri<=prot)return;let sg=[r[0]];const flush=()=>{const st=sg.map(w=>w.t).join(' ');const sl=SEP_RE.test(st)||INST.test(st);sg.forEach(w=>drop(w,sl&&!w.cats.includes('nummern')?['adresse','kontakt','namen','lang','kennz']:['adresse','kontakt','namen','kennz']))};for(let i=1;i<=r.length;i++){if(i===r.length||r[i].x0-r[i-1].x1>Math.max(r[i-1].y1-r[i-1].y0,mh)*2.6){flush();if(i<r.length)sg=[r[i]]}else sg.push(r[i])}})}
    // 2) Infoblock: Ansprechpartner, Telefon, E-Mail … (bis zur Anrede)
    for(const r of rows){if(Math.min(...r.map(w=>w.y0))>bodyY)break;
      const segs=[];let cur=[r[0]];for(let i=1;i<=r.length;i++){if(i===r.length||r[i].x0-r[i-1].x1>Math.max(r[i-1].y1-r[i-1].y0,mh)*2.6){segs.push(cur);if(i<r.length)cur=[r[i]]}else cur.push(r[i])}
      for(const sg of segs){const t=sg.map(w=>w.t).join(' ');if(SENDL_RE.test(t))sg.forEach(w=>drop(w,['kontakt','namen','adresse']))}}
    // 3) Fußzeile: unten, klein oder mit Bank/Sitz/Register
    let footY=H*0.86;{const ys=rows.map(r=>[Math.min(...r.map(w=>w.y0)),Math.max(...r.map(w=>w.y1))]);for(let k=ys.length-1;k>0&&k>=ys.length-4;k--){if(ys[k][0]>H*0.6&&ys[k][0]-ys[k-1][1]>mh*5){footY=Math.min(footY,ys[k][0]);break}}}
    for(const r of rows){const y0=Math.min(...r.map(w=>w.y0));if(y0<Math.min(H*0.78,footY))continue;const t=r.map(w=>w.t).join(' ');const rh=r.map(w=>w.y1-w.y0).sort((a,b)=>a-b)[r.length>>1];
      if(rh<mh*0.85||(FOOT_RE.test(t)&&y0>=footY))r.forEach(w=>drop(w,['adresse','kontakt','namen','iban','lang','nummern','kennz']));
      else if(y0>=footY&&(SEP_RE.test(t)||INST.test(t)||rows.some(q=>q!==r&&Math.abs(Math.min(...q.map(w=>w.y0))-y0)<mh*3.5&&FOOT_RE.test(q.map(w=>w.t).join(' ')))))r.forEach(w=>drop(w,['adresse','kontakt','namen','lang']))}
    // 4) Unterschrift nach „Mit freundlichen Grüßen“
    rows.forEach((r,ri)=>{if(GRUSS_RE.test(r.map(w=>w.t).join(' ')))for(let k=ri+1;k<=Math.min(rows.length-1,ri+4);k++)rows[k].forEach(w=>drop(w,['namen']))});
    }
    // 5) Zahlungsziel im Text: „überweisen Sie auf … IBAN …“ = Konto vom Absender
    rows.forEach((r,ri)=>{if(!r.some(w=>w.cats.includes('iban')))return;const ctx=rows.slice(Math.max(0,ri-2),ri+2).map(q=>q.map(w=>w.t).join(' ')).join(' ');if(PAY_RE.test(ctx)&&!MYPAY_RE.test(ctx))r.forEach(w=>{if(w.cats.includes('iban'))drop(w,['iban','lang','kontakt'])})});
  }
  // 6) Was oben im Briefkopf, in der Fußzeile oder beim Ansprechpartner steht, gehört zum Absender – auch unten im Text
  const kt=new Set();for(const p of list)for(const w of p.words)if(w.keep){const f=fold(w.t);if(f.length>=4&&!isRec(w))kt.add(f)}
  if(kt.size)for(const p of list)for(const row of p.rowsW)row.forEach((w,i)=>{if(!w.wk||!w.wk.size||w.cats.includes('eigen')||isRec(w)||!kt.has(fold(w.t)))return;drop(w,[...w.wk]);
    for(const j of [i-2,i-1,i+1,i+2]){const o=row[j];if(o&&o.wk&&o.wk.has('adresse')&&(PREP.test(o.t)||HNR.test(o.t)||/^(der|die|dem|den)$/i.test(o.t)))drop(o,['adresse'])}});
}
// Prüfer: liest die geschwärzte Seite neu (rw) und sucht Reste
function checkLeaks(p,rw,R){
  const rec=new Set(p.rec||[]);const hits=[];if(!rw.length)return hits;
  const ov=(a,b)=>{const ix=Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)),iy=Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0));return ix*iy/Math.max(1,(a.x1-a.x0)*(a.y1-a.y0))};
  const on=w=>typeof isOn==='function'?isOn(w):w.cats.some(c=>S[c]);
  const boxes=(R||[]).map(r=>({x0:r[0],y0:r[1],x1:r[2],y1:r[3]}));
  const pp={w:p.w,h:p.h,words:[],rowsW:toRows(rw.map(w=>({t:w.t,x0:w.x0,y0:w.y0,x1:w.x1,y1:w.y1}))),manual:[]};pp.words=pp.rowsW.flat();
  const keepS=S.adressfeld;S.adressfeld=false;try{detect(pp)}finally{S.adressfeld=keepS}
  for(const r of pp.words){const al=r.t.replace(/[^\p{L}\d]/gu,'');if(al.length<2)continue;
    if(boxes.some(b=>ov(r,b)>0.5))continue;                       // Rest vom schwarzen Kasten
    const orig=p.words.filter(w=>ov(r,w)>0.3);
    if(orig.some(w=>w.keep))continue;                              // Absender, bleibt sichtbar
    const n=fold(r.t);const isRecN=nameHitRaw(r.t,rec);
    let bad=isRecN;
    const dateBit=/^\d{1,2}[.,]\d{1,4}([.,]\d{2,4})?[.,]?$/.test(r.t)&&r.cats.every(c=>c==='lang'||c==='datum');
    if(!bad&&!dateBit&&al.length>=3&&r.cats.some(c=>c!=='datum'&&catOn(c)&&!weakOf(r,c))){
      if(r.cats.every(c=>c==='namen')&&(/^(herrn?|frau|herrin|her)$/i.test(n)||NAME_STOP.has(n)))bad=false;
      else{const k=x=>x.replace(/[^\p{L}\d]/gu,'').toLowerCase(),kr=k(r.t);const frag=orig.some(w=>{const kw=k(w.t);return kw!==kr&&kr.length>=2&&kw.includes(kr)&&!on(w)});
        bad=!frag}                                                   // nur ein Stück von einem freien Wort (z. B. halbes Datum) zählt nicht
    }
    if(bad){r.hit=1;const h=r.y1-r.y0;hits.push({x0:r.x0-h*0.35,y0:r.y0-h*0.2,x1:r.x1+h*0.35,y1:r.y1+h*0.2,t:r.t})}}
  // kurze Zahlenreste direkt neben einem Treffer (z. B. „22“ am Ende einer Kontonummer)
  for(const row of pp.rowsW)row.forEach((r,i)=>{if(r.hit||!/^\d{1,2}[.,]?$/.test(r.t))return;const h=r.y1-r.y0,nb=[row[i-1],row[i+1]].filter(Boolean);
    if(nb.some(o=>o.hit&&Math.min(Math.abs(r.x0-o.x1),Math.abs(o.x0-r.x1))<h*1.3)){r.hit=1;hits.push({x0:r.x0-h*0.35,y0:r.y0-h*0.2,x1:r.x1+h*0.35,y1:r.y1+h*0.2,t:r.t})}});
  return hits}
// Empfänger-Namen sammeln: Adressfeld, Anrede, „Name:“-Felder, Meine Daten, eigene Liste
function recTokens(list){const rec=new Set();const put=t=>{String(t||'').split(/[\s\-]+/).forEach(y=>{const f=fold(y);if(f.length>=3&&!NOTNAME.has(f)&&!NAME_STOP.has(normW(y)))rec.add(f)})};
  for(const p of list){(p.recip||[]).forEach(put);
    for(const r of p.rowsW){const t=r.map(w=>w.t).join(' ');const sal=/^\s*(sehr\s+geehrte|liebe[rs]?|hallo|guten\s+(tag|morgen|abend))/i.test(t);
      r.forEach(w=>{if(w.cats.includes('namen')&&(sal||(w.pn&&!(w.wk&&w.wk.has('namen'))))&&/^\p{Lu}/u.test(FX(w.t))&&!/\d/.test(w.t))put(w.t.replace(/[,.]$/,''))})}}
  const MEO=(typeof ME!=='undefined'&&ME)||{};put(MEO.vorname);put(MEO.nachname);
  (LIST||[]).forEach(x=>{if(!/[*\d]/.test(x))put(x)});return rec}
// Schlüssel, der typische Lesefehler gleich macht: 1/i/l/|, 0/o, 5/s, 8/b, rn/m, vv/w, cl/d
const okey=t=>{let x=String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i').replace(/[łŁ]/g,'l').replace(/ß/g,'ss');
  x=x.replace(/rn/g,'m').replace(/vv/g,'w').replace(/cl/g,'d').replace(/[1il|!]/g,'l').replace(/0/g,'o').replace(/5/g,'s').replace(/8/g,'b').replace(/\$/g,'s');return x.replace(/[^a-z]/g,'')};
const OKC=new WeakMap();const okSet=set=>{let o=OKC.get(set);if(!o){o=new Set([...set].map(okey));OKC.set(set,o)}return o};
function nameHitRaw(raw,set){const t=String(raw||'').replace(/[,.;:]+$/,'');if(!set.size)return false;const f=fold(t);if(NOTNAME.has(f)||NOTNAME.has(okey(t)))return false;if(nameHit(f,set))return true;
  if(/^\d+$/.test(t))return false;const k=okey(t);if(k.length<3)return false;const os=okSet(set);if(os.has(k))return true;if(k.length>=5&&k.endsWith('s')&&os.has(k.slice(0,-1)))return true;
  if(k.length>=5&&/^[\p{Lu}$§|\d]/u.test(t))for(const a of os)if(a.length>=5&&Math.abs(a.length-k.length)<=1&&lev(k,a,1)<=1)return true;return false}
function nameHit(f,set){if(f.length<3)return false;if(set.has(f))return true;if(f.length>=5&&f.endsWith('s')&&set.has(f.slice(0,-1)))return true;
  if(f.length>=6)for(const a of set)if(a.length>=6&&lev(f,a,1)<=1)return true;return false}
function propagateNames(list){if(S.einfach)return;const st=new Set();list.forEach(p=>(p.streets||[]).forEach(n=>st.add(n)));if(st.size)list.forEach(p=>p.rowsW.forEach(row=>row.forEach((w,i)=>{const n=normW(w.t);if(n.length>=5&&(st.has(n)||(n.length>=8&&[...st].some(a=>a.length>=8&&lev(n,a,1)<=1)))){sure(w,'adresse');const nx=row[i+1];if(nx&&HNR.test(nx.t))sure(nx,'adresse')}})));
  const pz=new Set();list.forEach(p=>(p.plzE||[]).forEach(x=>pz.add(x)));if(pz.size)list.forEach(p=>p.rowsW.forEach(row=>row.forEach((w,i)=>{if(pz.has(w.t.replace(/[^\d]/g,''))&&/^\D{0,3}\d{5}[,.]?$/.test(w.t)){sure(w,'adresse');const nx=row[i+1];if(nx&&!S.ortZeigen&&nx.wk&&nx.wk.has('adresse'))sure(nx,'adresse')}})));
  const rec=recTokens(list);const base=new Set(rec);if(!S.absender||!rec.size)list.forEach(p=>nameTokens(p).forEach(n=>base.add(fold(n))));
  list.forEach(p=>p.rec=[...base]);
  if(base.size)list.forEach(p=>{for(const row of p.rowsW){const hit=new Set();
    row.forEach(w=>{const parts=w.t.split('-');if(nameHitRaw(w.t,base)||(parts.length>1&&parts.some(x=>nameHitRaw(x,base)))){sure(w,'namen');hit.add(w)}});
    // auseinandergerissene Namen („Ay din“): zwei Stücke zusammen ergeben einen Namen
    row.forEach((w,i)=>{const o=row[i+1];if(!o||hit.has(w)&&hit.has(o))return;const h=w.y1-w.y0;if(o.x0-w.x1>h*0.9)return;
      if(/^\p{L}{1,8}$/u.test(w.t)&&/^\p{L}{1,10}[,.]?$/u.test(o.t)&&nameHitRaw(w.t+o.t,base)){[w,o].forEach(x=>{sure(x,'namen');hit.add(x)})}});
    // Vorname + Nachname immer zusammen: Nachbarwort mit Großbuchstaben gehört dazu
    row.forEach((w,i)=>{if(!hit.has(w))return;const h=w.y1-w.y0;
      for(const j of [i-1,i+1]){const o=row[j];if(!o||(o.cats.includes('namen')&&!(o.wk&&o.wk.has('namen'))))continue;const gap=j<i?w.x0-o.x1:o.x0-w.x1;if(gap>h*1.2)continue;
        if(j>i&&/[,.;:]$/.test(w.t))continue;if(j<i&&/[,.;:]$/.test(o.t))continue;const f=fold(o.t);
        const caps=t=>/^[\p{Lu}'\-]{2,}[,.]?$/u.test(FX(t));
        const like=FIRST.has(normW(o.t))||(caps(w.t)&&caps(o.t))||(j>i&&i>0&&/^(herrn?|frau)$/i.test(row[i-1].t)&&FIRST.has(normW(w.t)));
        if(like&&/^\p{Lu}/u.test(FX(o.t))&&f.length>=2&&!NOTNAME.has(f)&&!NAME_STOP.has(normW(o.t))&&!/(nummer|datum|zeichen|ung|keit|heit|schaft|konto|rechnung|vertrag|straße|strasse|gmbh)$/.test(f))sure(o,'namen')}})}});
  // E-Mail mit dem Namen des Empfängers: sicher schwärzen
  if(base.size){const bt=[...base].filter(x=>x.length>=4);list.forEach(p=>p.words.forEach(w=>{if(w.cats.includes('kontakt')&&/@/.test(w.t)&&bt.some(x=>fold(w.t).includes(x)))sure(w,'kontakt')}))}
  for(const p of list)for(const row of p.rowsW)row.forEach((w,k)=>{const nx=row[k+1],n2=row[k+2];if(nx&&n2&&(!nx.cats.length||(nx.wk&&nx.wk.has('adresse')))&&((w.cats.includes('namen')&&!w.wk.has('namen'))||(w.cats.includes('adresse')&&!w.wk.has('adresse')))&&/^\d{1,4}\s?[a-zA-Z]?[,.]?$/.test(nx.t)&&n2.cats.includes('adresse')&&!n2.wk.has('adresse')&&/^\d{5}[,.]?$/.test(n2.t))sure(nx,'adresse')});
  keepSender(list,base)}
function toRows(words){
  const ws=words.slice().sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1));const rows=[];
  for(const w of ws){const yc=(w.y0+w.y1)/2,h=w.y1-w.y0;const r=rows[rows.length-1];
    if(r&&Math.abs(yc-r.yc)<Math.max(h,r.h)*0.5){r.w.push(w);r.yc=(r.yc*(r.w.length-1)+yc)/r.w.length;r.h=Math.max(r.h,h)}else rows.push({w:[w],yc,h})}
  rows.forEach(r=>r.w.sort((a,b)=>a.x0-b.x0));return rows.map(r=>r.w);
}
// Rechtecke, die geschwärzt werden (Wörter einer Zeile werden zu einem Balken verbunden)
function rectsOf(p) {
  const R = [];
  for (const row of p.rowsW) {
    let cur = null;
    for (const w of row) {
      if (isOn(w)) {
        const h = w.y1 - w.y0, pad = Math.max(2, h * 0.15), px = Math.max(3, h * 0.35);
        const r = [w.x0 - px, w.y0 - pad, w.x1 + px, w.y1 + pad];
        if (cur && r[0] - cur[2] < h * 1.2) { cur[0] = Math.min(cur[0], r[0]); cur[1] = Math.min(cur[1], r[1]); cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.max(cur[3], r[3]); }
        else { cur = r; R.push(cur); }
      } else cur = null;
    }
  }
  if (p.auto) R.push([p.auto.x0, p.auto.y0, p.auto.x1, p.auto.y1]);
  for (const m of p.manual) R.push([m.x0, m.y0, m.x1, m.y1]);
  return R;
}
G.Regeln = {
  setze(s, me, list) { S = s || {}; ME = me || null; LIST = list || []; },
  detect, propagateNames, toRows, rectsOf, isOn, isVor, inBox, fold, nameHitRaw
};
})(self);
