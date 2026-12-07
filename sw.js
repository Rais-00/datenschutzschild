const C='dss-gh-v23';
const CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-180.png','paddle.js','ki.js','vendor/lib/pdf-lib.min.js','vendor/lib/jszip.min.js','vendor/lib/pdf.min.mjs','vendor/lib/pdf.worker.min.mjs','vendor/ort/ort.min.js','vendor/ort/ort-wasm-simd-threaded.mjs','vendor/ort/ort-wasm-simd-threaded.wasm','vendor/lib/wasm/openjpeg.wasm','vendor/lib/wasm/jbig2.wasm','vendor/lib/wasm/qcms_bg.wasm','vendor/lib/wasm/openjpeg_nowasm_fallback.js','vendor/lib/wasm/jbig2_nowasm_fallback.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.indexOf('dss-gh-')===0).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){const app=/\/(index\.html)?$/.test(u.pathname);e.respondWith(fetch(r).then(res=>{if(app&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put('index.html',cp))}return res}).catch(()=>caches.match('index.html')));return}
  if(u.pathname.indexOf('/vendor/models/')>=0)return;
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})));
});
