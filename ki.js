/* DatenSchutzSchild – KI für private Daten (Rampart, 15 MB), läuft komplett auf dem Handy.
   Eigener kleiner Wortzerleger (WordPiece), damit keine fremde Bibliothek nötig ist. */
(function(){
const BASE='vendor/models/rampart/';
let P=null;
function loadOrt(){if(window.ort)return Promise.resolve();return new Promise((res,rej)=>{const s=document.createElement('script');const I=window.DSS_SRI&&window.DSS_SRI['vendor/ort/ort.min.js'];if(I)s.integrity=I;s.src='vendor/ort/ort.min.js';s.onload=res;s.onerror=()=>rej(new Error('ort'));document.head.appendChild(s)})}
async function verify(url,ab){const H=window.DSS_HASH&&window.DSS_HASH[url];if(!H)return true;const d=await crypto.subtle.digest('SHA-256',ab);return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')===H}
async function buf(u){let c=null;try{c=await caches.open('dss-models')}catch(e){}
  if(c){try{const r=await c.match(u);if(r){const ab=await r.arrayBuffer();if(await verify(u,ab))return ab;await c.delete(u)}}catch(e){}}
  const n=await fetch(u,{cache:'no-cache'});if(!n.ok)throw new Error('HTTP '+n.status);const ab=await n.clone().arrayBuffer();
  if(!await verify(u,ab))throw new Error('Datei beschädigt oder verändert: '+u);
  if(c){try{await c.put(u,n)}catch(e){}}return ab}
function init(){return P||(P=(async()=>{
  await loadOrt();ort.env.wasm.wasmPaths=new URL('vendor/ort/',location.href).href;if(!self.crossOriginIsolated)ort.env.wasm.numThreads=1;
  const [mb,tb,cb]=await Promise.all([buf(BASE+'onnx/model_q4.onnx'),buf(BASE+'tokenizer.json'),buf(BASE+'config.json')]);
  const tj=JSON.parse(new TextDecoder().decode(tb)),cfg=JSON.parse(new TextDecoder().decode(cb));
  const vocab=new Map(Object.entries(tj.model.vocab));
  const sess=await ort.InferenceSession.create(new Uint8Array(mb),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  const labels=[];for(const [k,v] of Object.entries(cfg.id2label))labels[+k]=v;
  return {sess,vocab,labels}})().catch(e=>{P=null;throw e}))}
const norm=t=>String(t).toLowerCase().replace(/ı/g,'i').replace(/ł/g,'l').replace(/ß/g,'ss').replace(/ø/g,'o').replace(/æ/g,'ae').normalize('NFD').replace(/[̀-ͯ]/g,'');
const isP=c=>/[!-\/:-@\[-`{-~§°€£·–—„“”‚‘’«»…]/.test(c);
function pieces(word,vocab){const out=[];for(const part of norm(word).split(/\s+/)){let cur='';const toks=[];
    for(const ch of part){if(isP(ch)){if(cur)toks.push(cur);toks.push(ch);cur=''}else cur+=ch}if(cur)toks.push(cur);
    for(const t of toks){if(t.length>100){out.push(1);continue}let s=0;const ids=[];let bad=false;
      while(s<t.length){let e=t.length,id=null;while(e>s){const sub=(s>0?'##':'')+t.slice(s,e);if(vocab.has(sub)){id=vocab.get(sub);break}e--}
        if(id==null){bad=true;break}ids.push(id);s=e}
      if(bad)out.push(1);else out.push(...ids)}}
  return out}
/* words: Liste von Zeilen (jede Zeile = Liste von {t}) ; Ergebnis: Map(Wort -> {lab,p}) */
async function mark(rows){const M=await init();const res=new Map();
  const flat=[];for(const r of rows){for(const w of r)flat.push(w);flat.push(null)}
  const MAX=500;let i=0;
  while(i<flat.length){const ids=[2],own=[-1];let j=i;
    while(j<flat.length){const w=flat[j];const pc=w?pieces(w.t,M.vocab):[];if(ids.length+pc.length>MAX)break;for(const id of pc){ids.push(id);own.push(j)}j++}
    if(j===i)j=i+1;ids.push(3);own.push(-1);
    const n=ids.length;const big=a=>new ort.Tensor('int64',BigInt64Array.from(a.map(BigInt)),[1,n]);
    const feeds={};for(const nm of M.sess.inputNames){if(/input_ids/.test(nm))feeds[nm]=big(ids);else if(/attention/.test(nm))feeds[nm]=big(ids.map(()=>1));else feeds[nm]=big(ids.map(()=>0))}
    const out=await M.sess.run(feeds);const lo=out[M.sess.outputNames[0]];const C=lo.dims[2],d=lo.data;
    for(let k=1;k<n-1;k++){const w=flat[own[k]];if(!w)continue;let mx=-1e9,bi=0;for(let c=0;c<C;c++){const v=d[k*C+c];if(v>mx){mx=v;bi=c}}
      let se=0;for(let c=0;c<C;c++)se+=Math.exp(d[k*C+c]-mx);const p=1/se;
      if(bi===0)continue;const lab=M.labels[bi].replace(/^[BI]-/,'');const old=res.get(w);if(!old||p>old.p)res.set(w,{lab,p})}
    i=j}
  return res}
window.DSSKI={init,mark,ready:()=>!!P};
})();
