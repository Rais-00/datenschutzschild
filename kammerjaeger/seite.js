/* Kellerlicht – Licht im Haus und Anfrage vorbereiten. Sendet nichts von selbst. Nummern stehen in kontakt.js */
{
  const { email: EMAIL, whatsapp: WHATSAPP } = window.KONTAKT;
  const $ = id => document.getElementById(id);
  const alle = auswahl => [...document.querySelectorAll(auswahl)];

  // Haus: Raum wählen, passendes Lichtbild einblenden, Tier einkreisen
  const TIER = { dach: [65.2, 27.4], schlaf: [56.8, 46.2], bad: [76.8, 45.2], kueche: [65.4, 65.6], keller: [62.7, 84.2], garten: [88.1, 65] };
  const szene = document.querySelector('.szene'), ring = document.querySelector('.fund');
  const bild = ort => {
    let b = szene.querySelector(`[data-licht=${ort}]`);
    if (!b) { b = new Image(1920, 1080); b.dataset.licht = ort; b.alt = ''; b.src = `bilder/haus-${ort}.webp`; szene.prepend(b); }
    return b;
  };
  let aktuell = 'kueche';
  const waehle = ort => {
    aktuell = ort;
    alle('.orte button').forEach(k => k.setAttribute('aria-pressed', k.dataset.raum === ort));
    alle('.befund').forEach(b => { b.hidden = b.id !== 'b-' + ort; });
    [ring.style.left, ring.style.top] = TIER[ort].map(z => z + '%');
    $('f-ort').value = ort;
    const neu = bild(ort);
    neu.decode().catch(() => {}).then(() => { if (aktuell === ort) alle('.szene img').forEach(b => b.classList.toggle('an', b === neu)); });
  };
  alle('[data-raum]').forEach(k => k.addEventListener('click', () => waehle(k.dataset.raum)));
  addEventListener('load', () => setTimeout(() => Object.keys(TIER).forEach(bild), 600));

  // Kopfzeile bekommt beim Scrollen einen festen Hintergrund
  const kopf = document.querySelector('.kopf');
  const beimScrollen = () => kopf.classList.toggle('fest', scrollY > 30);
  addEventListener('scroll', beimScrollen, { passive: true }); beimScrollen();

  // Menü schließt sich nach dem Antippen
  const menue = document.querySelector('.menue');
  document.addEventListener('click', e => { if (!menue.contains(e.target) || e.target.closest('.menue a')) menue.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menue.open) { menue.open = false; menue.querySelector('summary').focus(); } });
  menue.addEventListener('focusout', e => { if (e.relatedTarget && !menue.contains(e.relatedTarget)) menue.open = false; });
  matchMedia('(min-width:1181px)').addEventListener('change', () => { menue.open = false; });

  // Im Menü oben den Abschnitt markieren, der gerade zu sehen ist
  const punkte = alle('.kopf nav a'), blick = new IntersectionObserver(l => l.forEach(x => { const a = punkte.find(p => p.hash === '#' + x.target.id); if (x.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }), { rootMargin: '-45% 0px -50%' });
  punkte.forEach(a => blick.observe($(a.hash.slice(1))));

  // Impressum und Datenschutz aufklappen, wenn man sie anspringt
  const klappeAuf = () => { const d = location.hash.length > 1 && $(location.hash.slice(1)); if (d && d.tagName === 'DETAILS') { d.open = true; d.scrollIntoView(); } };
  addEventListener('hashchange', klappeAuf);
  alle('a[href="#impressum"],a[href="#datenschutz"]').forEach(a => a.addEventListener('click', () => { $(a.hash.slice(1)).open = true; }));
  klappeAuf();

  // Anfrage: Text bauen, der Besucher schickt ihn selbst ab
  const formular = $('formular'), fertig = $('fertig');
  formular.addEventListener('submit', e => {
    e.preventDefault();
    const tier = formular.querySelector('[name=tier]:checked').value;
    const ort = $('f-ort').selectedOptions[0].text;
    const notiz = $('f-text').value.trim();
    const text = [`Tier: ${tier}`, `Ort: ${ort}`, `Postleitzahl: ${$('f-plz').value}`, `Name: ${$('f-name').value.trim()}`, `Rückruf: ${$('f-tel').value.trim()}`, notiz && `\n${notiz}`].filter(Boolean).join('\n');
    $('f-aus').textContent = text;
    $('f-wa').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
    $('f-mail').href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Anfrage: ${tier}, ${ort}`)}&body=${encodeURIComponent(text)}`;
    $('f-kopie').textContent = 'Text kopieren';
    formular.hidden = true; fertig.hidden = false; fertig.focus();
  });
  $('f-zurueck').addEventListener('click', () => { fertig.hidden = true; formular.hidden = false; $('f-name').focus(); });
  $('f-kopie').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('f-aus').textContent); $('f-kopie').textContent = 'Kopiert'; }
    catch { getSelection().selectAllChildren($('f-aus')); $('f-kopie').textContent = 'Markiert, bitte kopieren'; }
  });
}
