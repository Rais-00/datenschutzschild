# Safari-Technik (WebKit) Test der App mit iPhone-Einstellungen. Alles erfundene Testbriefe.
import time, json, sys
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8080/'
res = []
def ok(n, c, x=''): res.append(('OK      ' if c else 'FEHLER  ') + n + (' – ' + str(x) if x != '' else ''))
def step(n, f):
    try: f()
    except Exception as e: res.append('FEHLER  ' + n + ' – ' + str(e).split('\n')[0][:220])
with sync_playwright() as pw:
    dev = pw.devices['iPhone 15']
    b = pw.webkit.launch()
    ctx = b.new_context(**dev, locale='de-DE', accept_downloads=True)
    pg = ctx.new_page(); errs = []
    pg.on('dialog', lambda d: d.accept())
    pg.on('pageerror', lambda e: errs.append('UNCAUGHT ' + str(e)[:200]))
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'cpuid' not in m.text and errs.append(m.text[:200]))
    t0 = time.time(); pg.goto(BASE + 'index.html'); pg.wait_for_timeout(1500)
    def start():
        if pg.locator('#meSheet').is_visible():
            pg.fill('#meV', 'Ahmad'); pg.fill('#meN', 'Al-Hassan'); pg.click('#meSave')
        pg.wait_for_function("()=>/Leser: bereit/.test(document.querySelector('#ver').textContent)", timeout=240000)
        pg.wait_for_function("()=>/KI: bereit/.test(document.querySelector('#ver').textContent)", timeout=240000)
        ok('Safari: Leser + KI bereit', True, f"{round(time.time()-t0,1)} s · {pg.text_content('#ver')} · Hintergrund-Thread: {pg.evaluate('()=>DSSPaddle.proxy?DSSPaddle.proxy():null')}")
    step('Start', start)
    def lesen():
        pg.set_input_files('#inGal', ['bilder/seite1.png', 'bilder/seite2.png', 'bilder/seite3.png'])
        t1 = time.time(); pg.wait_for_selector('#review:not([hidden])', timeout=300000)
        ok('Safari: Prüfen schon nach der 1. Seite', True, f'{round(time.time()-t1,1)} s')
        r = pg.evaluate("""()=>new Promise(res=>{let last=performance.now(),max=0,n=0;const f=()=>{const t=performance.now();max=Math.max(max,t-last);last=t;n++;if(!document.querySelector('#bgInfo').hidden)requestAnimationFrame(f);else res({max:Math.round(max),n})};requestAnimationFrame(f)})""")
        ok('Safari: Bildschirm bleibt flüssig während im Hintergrund gelesen wird', r['max'] < 1500, f"längste Pause {r['max']} ms, {r['n']} Bilder")
        ok('Safari: alle Seiten gelesen', True, f'{round(time.time()-t1,1)} s')
        counts = []
        for i in range(pg.locator('#strip button').count()):
            pg.locator('#strip button').nth(i).click(); pg.wait_for_timeout(300); counts.append(pg.text_content('#rCount'))
        ok('Safari: jede Seite hat Schwärzungen', all(not c.startswith('0 ') for c in counts), counts)
    step('Lesen', lesen)
    def bedienung():
        pg.click('#zIn'); pg.click('#zIn'); v = pg.evaluate('()=>__dbgView()'); ok('Safari: Plus zoomt', v['V']['s'] > v['fit'] * 1.5)
        pg.click('#zOut'); pg.click('#zOut'); pg.click('#zOut')
        pg.click('#fsGo'); pg.wait_for_timeout(400); bb = pg.locator('#cv').bounding_box()
        ok('Safari: Vollbild füllt Bildschirm', bb['width'] >= dev['viewport']['width'] - 1 and bb['height'] >= dev['viewport']['height'] - 1, bb)
        pg.click('#fsIn'); pg.click('#fsOut'); pg.click('#fsClose'); pg.wait_for_timeout(300)
        ok('Safari: Vollbild zu', not pg.evaluate('()=>__dbgView().fs'))
        pg.wait_for_timeout(1000); pg.locator('#stage').scroll_into_view_if_needed(); pg.wait_for_timeout(500)
        c0 = pg.text_content('#rCount'); w = pg.evaluate('()=>__dbgView().off'); V = pg.evaluate('()=>__dbgView()')['V']
        info = ''
        if w:
            bx = pg.locator('#cv').bounding_box(); x = bx['x'] + ((w[0][0] + w[0][2]) / 2 - V['ox']) * V['s']; y = bx['y'] + ((w[0][1] + w[0][3]) / 2 - V['oy']) * V['s']
            info = f'Ziel {round(x)},{round(y)} Box {bx}'
            pg.tap('#cv', position={'x': x - bx['x'], 'y': y - bx['y']}); pg.wait_for_timeout(500)
        ok('Safari: Wort antippen', pg.text_content('#rCount') != c0, f"{c0} -> {pg.text_content('#rCount')} {info}")
    step('Bedienung', bedienung)
    def pdf():
        n = pg.locator('#strip button').count(); pg.locator('#strip button').nth(0).click()
        for k in range(n + 2):
            if pg.text_content('#okInfo').startswith(f'{n} von {n}'): break
            pg.click('#okBtn'); pg.wait_for_timeout(300)
        ok('Safari: alle Seiten geprüft', pg.text_content('#okInfo').startswith(f'{n} von {n}'), pg.text_content('#okInfo'))
        pg.click('#ok'); pg.wait_for_selector('#result:not([hidden])', timeout=120000)
        ok('Safari: PDF erstellt', 'pdf' in pg.text_content('#files').lower(), pg.text_content('#files')[:80])
        pg.click('#resBack')
    step('PDF', pdf)
    def pdf_rein():
        pg.click('#more'); pg.set_input_files('#inPdf', ['bilder/brief.pdf', 'bilder/scan.pdf'])
        pg.wait_for_function("()=>document.querySelectorAll('#strip button').length>=7", timeout=240000)
        pg.wait_for_function("()=>document.querySelector('#bgInfo').hidden", timeout=240000)
        ok('Safari: PDF einlesen', True, pg.text_content('#rTitle'))
        cs = []
        for i in [5, 6]:
            pg.locator('#strip button').nth(i).click(); pg.wait_for_timeout(300); cs.append(pg.text_content('#rCount'))
        ok('Safari: Scan-PDF vom Kopierer (Bildformat JPEG2000) wird gelesen und geschwärzt', all(not c.startswith('0 ') for c in cs), cs)
    step('PDF einlesen', pdf_rein)
    def neu():
        n_db = pg.evaluate("()=>new Promise(r=>{const q=indexedDB.open('dss',1);q.onsuccess=()=>{const t=q.result.transaction('pages').objectStore('pages').count();t.onsuccess=()=>r(t.result);t.onerror=()=>r(-1)};q.onerror=()=>r(-2)})")
        ok('Safari: Seiten gespeichert', n_db >= 7, n_db)
        pg.reload(); pg.wait_for_selector('#review:not([hidden])', timeout=60000)
        ok('Safari: nach Neuladen sind die Seiten noch da', pg.locator('#strip button').count() >= 7, pg.text_content('#okInfo'))
    step('Neuladen', neu)
    def offline():
        sw = pg.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();return !!(r&&r.active)}")
        if not sw: ok('Safari: Offline-Speicher (Service Worker) – in diesem Testprogramm nicht verfügbar', True); return
        ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(3000)
        pg.wait_for_function("()=>/Leser: bereit/.test(document.querySelector('#ver').textContent)", timeout=120000)
        ok('Safari: startet ohne Internet', True, pg.text_content('#ver')); ctx.set_offline(False)
    step('Offline', offline)
    ok('Safari: keine Programmfehler', not errs, errs[:5])
    b.close()
print('\n'.join(res))
open('ergebnis.txt', 'w').write('\n'.join(res))
sys.exit(1 if any(r.startswith('FEHLER') for r in res) else 0)
