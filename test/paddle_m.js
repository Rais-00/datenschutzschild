/* DatenSchutzSchild – Leser 2 (PaddleOCR PP-OCRv5 mobile, läuft komplett im Browser) */
(function(){
const ORT_VER='1.23.2';
const ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@'+ORT_VER+'/dist/';
const HF='https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main/';
const MODELS={
  v5:{det:HF+'detection/PP-OCRv5_mobile_det_infer.onnx',rec:HF+'recognition/multi/latin/v5/latin_PP-OCRv5_mobile_rec_infer.onnx',dict:HF+'recognition/multi/latin/v5/ppocrv5_latin_dict.txt'},
  v6tiny:{det:HF+'detection/PP-OCRv6_tiny_det.onnx',rec:HF+'recognition/PP-OCRv6_tiny_rec.onnx',dict:HF+'recognition/ppocrv6_tiny_dict.txt'},
  v6small:{det:HF+'detection/PP-OCRv6_small_det.onnx',rec:HF+'recognition/PP-OCRv6_small_rec.onnx',dict:HF+'recognition/ppocrv6_dict.txt'},
  v6tinydet:{det:HF+'detection/PP-OCRv6_tiny_det.onnx',rec:HF+'recognition/multi/latin/v5/latin_PP-OCRv5_mobile_rec_infer.onnx',dict:HF+'recognition/multi/latin/v5/ppocrv5_latin_dict.txt'}
};
let MODEL='v5';
let loading=null;let loadedFor=null;
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('Script '+src));document.head.appendChild(s)})}
async function cachedBuf(url){
  try{const c=await caches.open('dss-models');let r=await c.match(url);if(!r){const n=await fetch(url);if(!n.ok)throw new Error('HTTP '+n.status);await c.put(url,n.clone());r=n}return await r.arrayBuffer()}
  catch(e){const n=await fetch(url);if(!n.ok)throw new Error('HTTP '+n.status);return await n.arrayBuffer()}
}
async function init(){
  if(!window.ort)await loadScript(ORT+'ort.min.js');
  ort.env.wasm.wasmPaths=ORT;
  ort.env.wasm.numThreads=Math.min(4,navigator.hardwareConcurrency||2);
  if(!self.crossOriginIsolated)ort.env.wasm.numThreads=1;
  const m=MODELS[MODEL];const [d,r,t]=await Promise.all([cachedBuf(m.det),cachedBuf(m.rec),cachedBuf(m.dict)]);
  const opt={executionProviders:['wasm'],graphOptimizationLevel:'all'};
  const det=await ort.InferenceSession.create(new Uint8Array(d),opt);
  const rec=await ort.InferenceSession.create(new Uint8Array(r),opt);
  const chars=['']; new TextDecoder().decode(t).split(/\r?\n/).forEach(c=>{if(c!=='')chars.push(c)}); chars.push(' ');
  return {det,rec,chars};
}
function get(){if(loadedFor!==MODEL){loading=null;loadedFor=MODEL}return loading||(loading=init().catch(e=>{loading=null;throw e}))}

/* gray: Uint8Array w*h ; liefert Wörter {t,x0,y0,x1,y1,c} in Bildkoordinaten */
async function recognize(gray,w,h,opts){
  opts=opts||{};const M=await get();
  const LIM=opts.limit||1920;
  const s=Math.min(1,LIM/Math.max(w,h));
  const dw=Math.max(32,Math.round(w*s/32)*32),dh=Math.max(32,Math.round(h*s/32)*32);
  const sx=w/dw,sy=h/dh;
  // Eingabe für Erkennung der Textzeilen
  const inp=new Float32Array(3*dw*dh);const mean=[0.485,0.456,0.406],std=[0.229,0.224,0.225];
  for(let y=0;y<dh;y++){const yy=Math.min(h-1,Math.floor((y+0.5)*sy));for(let x=0;x<dw;x++){const v=gray[yy*w+Math.min(w-1,Math.floor((x+0.5)*sx))]/255;const i=y*dw+x;
    inp[i]=(v-mean[0])/std[0];inp[dw*dh+i]=(v-mean[1])/std[1];inp[2*dw*dh+i]=(v-mean[2])/std[2]}}
  const dout=await M.det.run({[M.det.inputNames[0]]:new ort.Tensor('float32',inp,[1,3,dh,dw])});
  const prob=dout[M.det.outputNames[0]].data;
  // Bereiche über Schwelle sammeln
  const TH=0.3,BOX=0.5;const lab=new Int32Array(dw*dh);const boxes=[];const st=new Int32Array(dw*dh);
  for(let i=0;i<dw*dh;i++){if(prob[i]<=TH||lab[i])continue;let n=0,sp=0,top=0;st[top++]=i;lab[i]=boxes.length+1;
    let x0=dw,y0=dh,x1=0,y1=0;
    while(top){const j=st[--top];const x=j%dw,y=(j/dw)|0;n++;sp+=prob[j];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      if(x>0&&!lab[j-1]&&prob[j-1]>TH){lab[j-1]=lab[i];st[top++]=j-1}
      if(x<dw-1&&!lab[j+1]&&prob[j+1]>TH){lab[j+1]=lab[i];st[top++]=j+1}
      if(y>0&&!lab[j-dw]&&prob[j-dw]>TH){lab[j-dw]=lab[i];st[top++]=j-dw}
      if(y<dh-1&&!lab[j+dw]&&prob[j+dw]>TH){lab[j+dw]=lab[i];st[top++]=j+dw}}
    boxes.push({x0,y0,x1:x1+1,y1:y1+1,n,sc:sp/n})}
  const lines=[];
  for(const b of boxes){const bw=b.x1-b.x0,bh=b.y1-b.y0;if(bh<2||bw<2||b.sc<BOX)continue;
    const d=(bw*bh)*1.5/(2*(bw+bh));// wie PaddleOCR: Rand um 1,5 vergrößern
    const L={id:boxes.indexOf(b)+1,b,d,x0:Math.max(0,(b.x0-d)*sx),y0:Math.max(0,(b.y0-d)*sy),x1:Math.min(w,(b.x1+d)*sx),y1:Math.min(h,(b.y1+d)*sy)};
    // enge Höhe der Schrift: von der Mitte aus Zeilen mit Tinte suchen
    const xa=Math.floor(L.x0),xb=Math.ceil(L.x1),minc=Math.max(1,(xb-xa)*0.003);const ink=y=>{let c=0;const o=y*w;for(let x=xa;x<xb;x++)if(gray[o+x]<150)c++;return c};
    const cy=Math.round((b.y0+b.y1)/2*sy);let ta=cy,tb=cy;const lo=Math.floor(L.y0),hi=Math.min(h-1,Math.ceil(L.y1));
    while(ta>lo&&ink(ta-1)>minc)ta--;while(tb<hi&&ink(tb+1)>minc)tb++;
    if(tb-ta>=3){L.ty0=Math.max(L.y0,ta-2);L.ty1=Math.min(L.y1,tb+3)}
    lines.push(L)}
  lines.sort((a,b)=>a.y0-b.y0||a.x0-b.x0);
  // Text lesen: ähnlich breite Zeilen gemeinsam (schneller)
  const words=[];const RH=48;const items=[];
  for(const L of lines){const lw=L.x1-L.x0,lh=L.y1-L.y0;if(lw<4||lh<4)continue;items.push({L,lw,lh,W:Math.max(16,Math.min(3200,Math.round(RH*lw/lh)))})}
  items.sort((a,b)=>a.W-b.W);
  const BS=opts.batch||8;
  for(let i=0;i<items.length;){
    const grp=[items[i]];let j=i+1;while(j<items.length&&grp.length<BS&&items[j].W<=items[i].W*1.35+16){grp.push(items[j]);j++}i=j;
    const WB=grp[grp.length-1].W;const n=grp.length;const t=new Float32Array(n*3*RH*WB);
    grp.forEach((it,b)=>{const {L,lw,lh,W}=it;const kx=lw/W,ky=lh/RH;const off=b*3*RH*WB;
      for(let y=0;y<RH;y++){const yy=Math.min(h-1,Math.floor(L.y0+(y+0.5)*ky));for(let x=0;x<W;x++){
        const v=gray[yy*w+Math.min(w-1,Math.floor(L.x0+(x+0.5)*kx))]/255*2-1;const k=y*WB+x;t[off+k]=v;t[off+RH*WB+k]=v;t[off+2*RH*WB+k]=v}}});
    const ro=await M.rec.run({[M.rec.inputNames[0]]:new ort.Tensor('float32',t,[n,3,RH,WB])});
    const o=ro[M.rec.outputNames[0]];const T=o.dims[1],C=o.dims[2],a=o.data;
    grp.forEach((it,b)=>{const {L,lw,W}=it;const base=b*T*C;const Tu=Math.min(T,Math.ceil(T*W/WB));
      let prev=0;const seq=[];
      for(let k=0;k<Tu;k++){let bi=0,bv=-1;const o2=base+k*C;for(let c=0;c<C;c++){const v=a[o2+c];if(v>bv){bv=v;bi=c}}
        if(bi!==0&&bi!==prev)seq.push({ch:M.chars[bi]||'',k,p:bv});else if(bi!==0&&bi===prev&&seq.length)seq[seq.length-1].k2=k;
        prev=bi}
      const step=(WB/T)*(lw/W);let cur=null;
      const flush=()=>{if(cur&&cur.t.trim()){const wx0=Math.max(L.x0,L.x0+cur.k0*step-step*0.3),wx1=Math.min(L.x1,L.x0+(cur.k1+1)*step+step*0.3);
        // Höhe genau für dieses Wort aus der Textkarte (folgt schiefen Zeilen)
        let ya=1e9,yb=-1;const ca=Math.max(L.b.x0,Math.floor(wx0/sx)),cb=Math.min(L.b.x1-1,Math.ceil(wx1/sx));
        for(let yy=L.b.y0;yy<L.b.y1;yy++){const o=yy*dw;for(let xx=ca;xx<=cb;xx++)if(lab[o+xx]===L.id){if(yy<ya)ya=yy;if(yy>yb)yb=yy;break}}
        let y0=L.y0,y1=L.y1;if(yb>=ya){y0=Math.max(L.y0,(ya-L.d)*sy);y1=Math.min(L.y1,(yb+1+L.d)*sy)}
        words.push({t:cur.t,x0:wx0,x1:wx1,y0,y1,c:cur.ps/cur.t.length})}cur=null};
      for(const sq of seq){if(sq.ch===' '){flush();continue}
        if(!cur)cur={t:'',k0:sq.k,k1:sq.k,ps:0};cur.t+=sq.ch;cur.k1=sq.k2||sq.k;cur.ps+=sq.p}
      flush()});
  }
  words.sort((a,b)=>a.y0-b.y0||a.x0-b.x0);
  return words;
}
window.DSSPaddle={get,recognize,ready:()=>!!loading,setModel:n=>{MODEL=n},models:MODELS};
})();
