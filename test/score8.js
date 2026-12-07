// Vergleich alter Leser (Tesseract) gegen neuen Leser (Paddle) mit derselben Schwärz-Logik
window.scoreAll=async function(res,metaFile,Sx){
  const meta=window.__META&&window.__METAF===metaFile?window.__META:await (await fetch('/datenschutzschild/test/'+(metaFile||'meta.json')+'?'+Date.now(),{cache:'no-store'})).json();window.__META=meta;window.__METAF=metaFile;
  const src=await (await fetch('/datenschutzschild/test/app15.html?'+Date.now(),{cache:'no-store'})).text();
  const det=src.slice(src.indexOf('/*DETECT-START*/'),src.indexOf('/*DETECT-END*/'));
  const S=Object.assign({detektiv:true,absender:true,adressfeld:true,namen:true,adresse:true,iban:true,nummern:true,lang:true,kontakt:true,geburt:true,ausweis:true,datum:false,eigen:true,ortZeigen:false},Sx||{});
  const mod=new Function('S','LIST','ME',det+'\nreturn {detect,toRows,propagateNames};')(S,[],window.__ME||{});
  const isOn=w=>w.cats.some(c=>S[c]);
  function rectsOf(p){const R=[];for(const row of p.rowsW){let cur=null;for(const w of row){if(isOn(w)){const h=w.y1-w.y0,pad=Math.max(2,h*0.15),px=Math.max(3,h*0.35);const r=[w.x0-px,w.y0-pad,w.x1+px,w.y1+pad];if(cur&&r[0]-cur[2]<h*1.2){cur[0]=Math.min(cur[0],r[0]);cur[1]=Math.min(cur[1],r[1]);cur[2]=Math.max(cur[2],r[2]);cur[3]=Math.max(cur[3],r[3])}else{cur=r;R.push(cur)}}else cur=null}}if(p.auto)R.push([p.auto.x0,p.auto.y0,p.auto.x1,p.auto.y1]);for(const m of p.manual)R.push([m.x0,m.y0,m.x1,m.y1]);return R}
  function homog(src,dst){const A=[],b=[];for(let i=0;i<4;i++){const[x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}
    for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];[b[c],b[p]]=[b[p],b[c]];for(let r=0;r<8;r++){if(r===c)continue;const f=A[r][c]/A[c][c];for(let k=c;k<8;k++)A[r][k]-=f*A[c][k];b[r]-=f*b[c]}}
    const h=b.map((v,i)=>v/A[i][i]);return [[h[0],h[1],h[2]],[h[3],h[4],h[5]],[h[6],h[7],1]]}
  const out={P:{s:0,leak:0,k:0,over:0,v:0,hid:0,bad:[]},T:{s:0,leak:0,k:0,over:0,v:0,hid:0,bad:[]}};
  for(const key of Object.keys(meta)){const m=meta[key];
    const M=m.quad?homog([[0,0],[m.jw,0],[m.jw,m.jh],[0,m.jh]],m.quad):null;
    const tr=(x,y)=>{if(!M)return[x,y];const X=M[0][0]*x+M[0][1]*y+M[0][2],Y=M[1][0]*x+M[1][1]*y+M[1][2],Z=M[2][0]*x+M[2][1]*y+M[2][2];return[X/Z,Y/Z]};
    if(!res[key])continue;const pw=(res[key]||[]).map(([t,x0,y0,x1,y1])=>{const P=[tr(x0,y0),tr(x1,y0),tr(x0,y1),tr(x1,y1)];const xs=P.map(p=>p[0]*m.fs*m.f),ys=P.map(p=>p[1]*m.fs*m.f);return{t,x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)}});
    const tw=m.tess.map(([t,x0,y0,x1,y1])=>({t,x0,y0,x1,y1}));
    for(const [lab,words] of [['P',pw]]){
      if(!res[key])continue;
      const p={w:m.W,h:m.H,manual:[]};p.rowsW=mod.toRows(words.map(w=>({...w})));p.words=p.rowsW.flat();mod.detect(p);mod.propagateNames([p]);
      const R=rectsOf(p);const f=2000/Math.max(m.gt.w,m.gt.h);const W=Math.floor(m.gt.w*f)+2,H=Math.floor(m.gt.h*f)+2;const mask=new Uint8Array(W*H);
      for(const [x0,y0,x1,y1] of R){for(let y=Math.max(0,y0|0);y<=Math.min(H-1,y1|0);y++)mask.fill(1,y*W+Math.max(0,x0|0),y*W+Math.min(W,(x1|0)+1))}
      const o=out[lab];const leaks=[],overs=[];
      for(const [t,l,b] of m.gt.toks){const [x0,y0,x1,y1]=b.map(v=>v*f);const dx=(x1-x0)*0.1,dy=(y1-y0)*0.15;let n=0,c=0;
        for(let y=Math.floor(y0+dy);y<=Math.floor(y1-dy);y++)for(let x=Math.floor(x0+dx);x<=Math.floor(x1-dx);x++){n++;if(y>=0&&y<H&&x>=0&&x<W&&mask[y*W+x])c++}
        const cov=n?c/n:0;
        if(l==='S'){o.s++;if(cov<0.97){o.leak++;leaks.push(t)}}else if(l==='V'){o.v++;if(cov>0.3){o.hid++;(o.hv=o.hv||[]).push(key.replace('.png','')+':'+t)}}else if(l==='K'){o.k++;if(cov>0.3){o.over++;overs.push(t)}}}
      if(leaks.length||overs.length)o.bad.push(key.replace('.png','')+' SICHTBAR:'+leaks.join(' ')+' ZUVIEL:'+overs.slice(0,8).join(' '));
    }}
  return out};
