/* Kellerlicht – Licht im Haus an- und ausschalten, Anfrage vorbereiten. Sendet nichts von selbst. */
{
  const $ = id => document.getElementById(id);
  const alle = (auswahl, wurzel = document) => [...wurzel.querySelectorAll(auswahl)];

  // Haus: Raum wählen
  const knoepfe = alle('[data-wahl]');
  const zeige = ort => {
    knoepfe.forEach(k => k.setAttribute('aria-pressed', k.dataset.wahl === ort));
    alle('.haus [data-ort]').forEach(e => e.classList.toggle('an', e.dataset.ort === ort));
    alle('.befund').forEach(b => { b.hidden = b.id !== 'b-' + ort; });
  };
  const waehle = ort => { zeige(ort); $('f-ort').value = ort; };
  knoepfe.forEach(k => k.addEventListener('click', () => waehle(k.dataset.wahl)));
  alle('.haus [data-ort]').forEach(e => e.addEventListener('click', () => waehle(e.dataset.ort)));
  zeige('kueche');

  // Menü am Handy schließt sich nach dem Antippen
  const menue = document.querySelector('.menue');
  menue.addEventListener('click', e => { if (e.target.closest('a')) menue.open = false; });
  document.addEventListener('click', e => { if (!menue.contains(e.target)) menue.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menue.open = false; });

  // Impressum und Datenschutz aufklappen, wenn man sie anspringt
  const klappeAuf = () => { const d = location.hash.length > 1 && $(location.hash.slice(1)); if (d && d.tagName === 'DETAILS') { d.open = true; d.scrollIntoView(); } };
  addEventListener('hashchange', klappeAuf);
  alle('a[href="#impressum"],a[href="#datenschutz"]').forEach(a => a.addEventListener('click', () => { $(a.hash.slice(1)).open = true; }));
  klappeAuf();

  // Anfrage: Text bauen, der Besucher schickt ihn selbst ab
  const EMPFAENGER = 'kontakt@kellerlicht.example';
  const formular = $('formular'), fertig = $('fertig');
  formular.addEventListener('submit', e => {
    e.preventDefault();
    const tier = formular.querySelector('[name=tier]:checked').value;
    const ort = $('f-ort').selectedOptions[0].text;
    const notiz = $('f-text').value.trim();
    const text = [`Tier: ${tier}`, `Ort: ${ort}`, `Postleitzahl: ${$('f-plz').value}`, `Name: ${$('f-name').value.trim()}`, `Rückruf: ${$('f-tel').value.trim()}`, notiz && `\n${notiz}`].filter(Boolean).join('\n');
    $('f-aus').textContent = text;
    $('f-mail').href = `mailto:${EMPFAENGER}?subject=${encodeURIComponent(`Anfrage: ${tier}, ${ort}`)}&body=${encodeURIComponent(text)}`;
    $('f-kopie').textContent = 'Text kopieren';
    formular.hidden = true; fertig.hidden = false; fertig.focus();
  });
  $('f-zurueck').addEventListener('click', () => { fertig.hidden = true; formular.hidden = false; $('f-name').focus(); });
  $('f-kopie').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('f-aus').textContent); $('f-kopie').textContent = 'Kopiert'; }
    catch { getSelection().selectAllChildren($('f-aus')); $('f-kopie').textContent = 'Markiert, bitte kopieren'; }
  });
}
