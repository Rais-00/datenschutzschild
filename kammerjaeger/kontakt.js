/* Kontaktknöpfe für alle Seiten. So einbinden, auch auf SEO-Seiten:
     <link rel="stylesheet" href="kontakt.css">   im Kopf, nach stil.css
     <script src="kontakt.js"></script>           am Ende, vor allen anderen Skripten
   Die Seite wählt selbst: Handy und Tablet zeigen die Leiste unten, der Computer das Rad rechts. */
{
  // Echte Daten hier eintragen (die festen Telefonlinks stehen zusätzlich in der jeweiligen Seite)
  const K = window.KONTAKT = {
    telefon: '0231 000 000', telefonLink: '+49231000000', whatsapp: '49231000000', email: 'kontakt@kellerlicht.example',
    offen: { tage: [1, 2, 3, 4, 5, 6], von: 7, bis: 20 } // 1 = Montag, 0 = Sonntag
  };
  const seite = document.getElementById('kontakt') ? '#kontakt' : 'index.html#kontakt';
  const tel = `href="tel:${K.telefonLink}"`, wa = `href="https://wa.me/${K.whatsapp}?text=${encodeURIComponent('Hallo, ich brauche Hilfe wegen Mäusen oder Ratten.')}"`;
  const logo = '<svg class="siegel" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#102326"/><circle cx="32" cy="32" r="30.500" fill="none" stroke="#e2b272" stroke-width="1.500"/><path d="M19 47V31a13 13 0 0 1 26 0v16z" fill="#e2b272"/><path d="M32 18v29M19 34h26" stroke="#102326" stroke-width="3"/></svg>';
  const zeichen = pfad => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${pfad}"/></svg>`;
  const hoerer = zeichen('M6.600 10.800a15.200 15.200 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.25 11.400 11.400 0 0 0 3.600.58 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.250.2 2.450.58 3.570a1 1 0 0 1-.25 1z');
  const whatsapp = zeichen('M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z');
  const woelbung = 'M100 0C100 30 36 38 14 88C-4.700 130 -4.700 170 14 212C36 262 100 270 100 300';

  document.body.insertAdjacentHTML('beforeend', `
  <div class="k-leiste"><ul>
    <li><a href="${seite}"><span class="bild">${logo}<i></i></span>Kontakt</a></li>
    <li><a class="mitte" ${tel}><span>${hoerer}</span>Anrufen</a></li>
    <li><a class="wa" ${wa}>${whatsapp}WhatsApp</a></li>
  </ul></div>
  <div class="dock">
    <svg class="rad" viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="rund" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#081113"/><stop offset=".3" stop-color="#14292b"/><stop offset=".5" stop-color="#2a5050"/><stop offset=".7" stop-color="#14292b"/><stop offset="1" stop-color="#081113"/></linearGradient>
        <linearGradient id="kante" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2b272" stop-opacity="0"/><stop offset=".5" stop-color="#e2b272"/><stop offset="1" stop-color="#e2b272" stop-opacity="0"/></linearGradient>
      </defs>
      <path d="${woelbung}Z" fill="url(#rund)"/><path d="${woelbung}" fill="none" stroke="url(#kante)" stroke-width="1.500" vector-effect="non-scaling-stroke"/>
    </svg>
    <a class="d-logo" href="${seite}" aria-label="Kellerlicht, zum Kontakt" data-name="Kontakt">${logo}<i></i></a>
    <a class="anruf" ${tel} aria-label="Anrufen: ${K.telefon}" data-name="${K.telefon}">${hoerer}</a>
    <a class="wa" ${wa} aria-label="Per WhatsApp schreiben" data-name="WhatsApp">${whatsapp}</a>
  </div>`);

  // Erreichbarkeit nach Dortmunder Uhrzeit: grüner Punkt an den Knöpfen und Text in allen .status-Feldern
  const status = () => {
    const t = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' })), tag = t.getDay(), std = t.getHours(), { tage, von, bis } = K.offen;
    const offen = tage.includes(tag) && std >= von && std < bis;
    let n = 0; if (!offen && !(tage.includes(tag) && std < von)) do n++; while (!tage.includes((tag + n) % 7));
    const text = offen ? 'Jetzt erreichbar' : `${['Heute', 'Morgen'][n] || ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][(tag + n) % 7]} ab ${von} Uhr`;
    document.querySelectorAll('.dock,.k-leiste').forEach(e => e.classList.toggle('offen', offen));
    document.querySelectorAll('.status').forEach(e => { e.textContent = text; e.classList.toggle('offen', offen); });
  };
  status(); setInterval(status, 60000);
}
