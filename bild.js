/* DatenSchutzSchild – Bild vorbereiten: Blatt finden, gerade ziehen, Schräglage ausgleichen, Licht ausgleichen.
   Alles rechnet nur auf dem Gerät. */
(function (G) {
// Foto vorbereiten: Seite finden, gerade ziehen, Licht ausgleichen (alles nur auf dem Gerät)
function toGray(d,n){const g=new Uint8Array(n);for(let i=0,j=0;i<n;i++,j+=4)g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;return g}
function boxBlur(a,w,h,r){const t=new Float32Array(w*h),o=new Float32Array(w*h),d=2*r+1;
  for(let y=0;y<h;y++){const R=y*w;let s=0;for(let x=-r;x<=r;x++)s+=a[R+(x<0?0:x>=w?w-1:x)];for(let x=0;x<w;x++){t[R+x]=s/d;const xa=x+r+1,xr=x-r;s+=a[R+(xa>=w?w-1:xa)]-a[R+(xr<0?0:xr)]}}
  for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[(y<0?0:y>=h?h-1:y)*w+x];for(let y=0;y<h;y++){o[y*w+x]=s/d;const ya=y+r+1,yr=y-r;s+=t[(ya>=h?h-1:ya)*w+x]-t[(yr<0?0:yr)*w+x]}}
  return o}
function mmFilt(a,w,h,r,isMax){const t=new Float32Array(w*h),o=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=isMax?-1e9:1e9;const e=Math.min(w-1,x+r);for(let k=Math.max(0,x-r);k<=e;k++){const v=a[y*w+k];if(isMax?v>m:v<m)m=v}t[y*w+x]=m}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=isMax?-1e9:1e9;const e=Math.min(h-1,y+r);for(let k=Math.max(0,y-r);k<=e;k++){const v=t[k*w+x];if(isMax?v>m:v<m)m=v}o[y*w+x]=m}
  return o}
function shrink(g,w,h,k,useMax){const sw=Math.ceil(w/k),sh=Math.ceil(h/k),o=new Float32Array(sw*sh);
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){let m=0,s=0,c=0;const ye=Math.min(h,y*k+k),xe=Math.min(w,x*k+k);for(let yy=y*k;yy<ye;yy++)for(let xx=x*k;xx<xe;xx++){const v=g[yy*w+xx];s+=v;c++;if(v>m)m=v}o[y*sw+x]=useMax?m:s/c}
  return{a:o,w:sw,h:sh}}
// Licht ausgleichen: Papier wird weiß, Schrift dunkel – auch bei Schatten
function flatten(g,w,h){const k=Math.max(1,Math.round(Math.max(w,h)/400));const s=shrink(g,w,h,k,true);
  const bg=boxBlur(mmFilt(s.a,s.w,s.h,3,true),s.w,s.h,7);const o=new Uint8ClampedArray(w*h);
  for(let y=0;y<h;y++){let fy=(y+0.5)/k-0.5;fy=fy<0?0:fy>s.h-1?s.h-1:fy;const y0=fy|0,y1=Math.min(s.h-1,y0+1),ty=fy-y0;
    for(let x=0;x<w;x++){let fx=(x+0.5)/k-0.5;fx=fx<0?0:fx>s.w-1?s.w-1:fx;const x0=fx|0,x1=Math.min(s.w-1,x0+1),tx=fx-x0;
      const b=(bg[y0*s.w+x0]*(1-tx)+bg[y0*s.w+x1]*tx)*(1-ty)+(bg[y1*s.w+x0]*(1-tx)+bg[y1*s.w+x1]*tx)*ty;
      o[y*w+x]=(g[y*w+x]/(b>1?b:1)*255-60)*1.4571}}
  return o}
// Papier im Foto finden: hellste große Fläche, Ecken über x+y und x−y
function findQuad(g,w,h){const k=Math.max(1,Math.ceil(Math.max(w,h)/600));const s=shrink(g,w,h,k,false);const a=boxBlur(s.a,s.w,s.h,2),n=s.w*s.h;
  const H=new Float64Array(256);for(let i=0;i<n;i++)H[Math.min(255,Math.max(0,a[i]|0))]++;
  let sumT=0;for(let t=0;t<256;t++)sumT+=t*H[t];let wB=0,sB=0,best=-1,th=128;
  for(let t=0;t<256;t++){wB+=H[t];if(!wB||wB===n)continue;sB+=t*H[t];const mB=sB/wB,mF=(sumT-sB)/(n-wB),v=wB*(n-wB)*(mB-mF)*(mB-mF);if(v>best){best=v;th=t}}
  let m=new Float32Array(n);for(let i=0;i<n;i++)m[i]=a[i]>th?1:0;
  m=mmFilt(mmFilt(m,s.w,s.h,3,true),s.w,s.h,3,false);
  const lab=new Int32Array(n),q=new Int32Array(n);let bestL=0,bestN=0,L=0;
  for(let i=0;i<n;i++){if(!m[i]||lab[i])continue;L++;let hd=0,tl=0,c=0;q[tl++]=i;lab[i]=L;
    while(hd<tl){const p=q[hd++];c++;const x=p%s.w,y=(p/s.w)|0;
      if(x>0&&m[p-1]&&!lab[p-1]){lab[p-1]=L;q[tl++]=p-1}if(x<s.w-1&&m[p+1]&&!lab[p+1]){lab[p+1]=L;q[tl++]=p+1}
      if(y>0&&m[p-s.w]&&!lab[p-s.w]){lab[p-s.w]=L;q[tl++]=p-s.w}if(y<s.h-1&&m[p+s.w]&&!lab[p+s.w]){lab[p+s.w]=L;q[tl++]=p+s.w}}
    if(c>bestN){bestN=c;bestL=L}}
  if(bestN<0.2*n)return null;
  let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9,P=[[0,0],[0,0],[0,0],[0,0]];
  for(let i=0;i<n;i++){if(lab[i]!==bestL)continue;const x=i%s.w,y=(i/s.w)|0,sp=x+y,df=x-y;
    if(sp<a0){a0=sp;P[0]=[x,y]}if(df>b1){b1=df;P[1]=[x,y]}if(sp>a1){a1=sp;P[2]=[x,y]}if(df<b0){b0=df;P[3]=[x,y]}}
  const Q=P.map(([x,y])=>[(x+0.5)*k,(y+0.5)*k]);
  const area=Math.abs(Q.reduce((s,p,i)=>{const r=Q[(i+1)%4];return s+p[0]*r[1]-r[0]*p[1]},0))/2;
  if(area<0.2*w*h||area>0.985*w*h)return null;
  // nach außen schieben (lieber etwas Rand als abgeschnittene Schrift)
  const cx=Q.reduce((s,p)=>s+p[0],0)/4,cy=Q.reduce((s,p)=>s+p[1],0)/4;
  const R=Q.map(([x,y])=>[cx+(x-cx)*1.008,cy+(y-cy)*1.008]);
  // Form prüfen: konvex, Winkel 60–120°, Seitenverhältnis wie Papier/Karte
  const d=(p,r)=>Math.hypot(p[0]-r[0],p[1]-r[1]);
  for(let i=0;i<4;i++){const A=R[(i+3)%4],B=R[i],C=R[(i+1)%4];const v1=[A[0]-B[0],A[1]-B[1]],v2=[C[0]-B[0],C[1]-B[1]];
    const ang=Math.acos((v1[0]*v2[0]+v1[1]*v2[1])/(Math.hypot(...v1)*Math.hypot(...v2)+1e-9))*180/Math.PI;if(ang<60||ang>120)return null}
  const qw=(d(R[0],R[1])+d(R[3],R[2]))/2,qh=(d(R[0],R[3])+d(R[1],R[2]))/2,ar=Math.max(qw,qh)/Math.min(qw,qh);
  if(ar<1.1||ar>1.9)return null;
  // Rand prüfen: An allen vier Seiten muss das Papier sichtbar heller sein als der Tisch (sonst falscher Rand, z. B. heller Tisch)
  const hell=(x,y)=>{const X=Math.round(x/k-0.5),Y=Math.round(y/k-0.5);return X<0||Y<0||X>=s.w||Y>=s.h?null:a[Y*s.w+X]};
  for(let i=0;i<4;i++){const A=Q[i],B=Q[(i+1)%4],len=d(A,B)||1,nx=-(B[1]-A[1])/len*k*5,ny=(B[0]-A[0])/len*k*5;let ok=0,n2=0;
    for(let t=0.06;t<0.95;t+=0.04){const x=A[0]+(B[0]-A[0])*t,y=A[1]+(B[1]-A[1])*t,innen=hell(x+nx,y+ny),aussen=hell(x-nx,y-ny);n2++;if(innen!==null&&(aussen===null||innen-aussen>8))ok++}
    if(ok<n2*0.75)return null}
  return{pts:R,qw,qh}}
function homography(src,dst){const A=[],b=[];for(let i=0;i<4;i++){const[x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}
  for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];[b[c],b[p]]=[b[p],b[c]];
    for(let r=0;r<8;r++){if(r===c)continue;const f=A[r][c]/A[c][c];for(let k=c;k<8;k++)A[r][k]-=f*A[c][k];b[r]-=f*b[c]}}
  const h=b.map((v,i)=>v/A[i][i]);return[h[0],h[1],h[2],h[3],h[4],h[5],h[6],h[7],1]}
// Seite gerade ziehen (Pixel für Pixel, bilinear). src: RGBA, Ergebnis: RGBA
function warp(src,sw,sh,pts,W,H){const M=homography([[0,0],[W,0],[W,H],[0,H]],pts);const out=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++){for(let x=0;x<W;x++){const X=x+0.5,Y=y+0.5,z=M[6]*X+M[7]*Y+1;let u=(M[0]*X+M[1]*Y+M[2])/z-0.5,v=(M[3]*X+M[4]*Y+M[5])/z-0.5;
    u=u<0?0:u>sw-1.001?sw-1.001:u;v=v<0?0:v>sh-1.001?sh-1.001:v;const u0=u|0,v0=v|0,tu=u-u0,tv=v-v0,i00=(v0*sw+u0)*4,i10=i00+4,i01=i00+sw*4,i11=i01+4,o=(y*W+x)*4;
    for(let c=0;c<3;c++)out[o+c]=(src[i00+c]*(1-tu)+src[i10+c]*tu)*(1-tv)+(src[i01+c]*(1-tu)+src[i11+c]*tu)*tv;out[o+3]=255}}
  return out}

// Schräglage der Schrift schätzen (Grad). Dunkle Punkte werden für viele Winkel auf Zeilen projiziert;
// beim richtigen Winkel liegen sie in scharfen Streifen (große Quadratsumme).
function schraeglage(g, w, h) {
  const k = Math.max(1, Math.round(Math.max(w, h) / 900));
  const sw = Math.floor(w / k), sh = Math.floor(h / k);
  const xs = [], ys = [];
  for (let y = 1; y < sh - 1; y++) for (let x = 1; x < sw - 1; x++) {
    const v = g[(y * k) * w + x * k];
    if (v < 110) { xs.push(x - sw / 2); ys.push(y - sh / 2); }
  }
  const n = xs.length; if (n < 300) return 0;
  // höchstens 40 000 Punkte
  const step = Math.max(1, Math.floor(n / 40000));
  const bins = Math.ceil(Math.hypot(sw, sh)) + 4, off = bins / 2;
  const H = new Float64Array(bins);
  const score = deg => {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); H.fill(0);
    for (let i = 0; i < n; i += step) { const b = (ys[i] * c - xs[i] * s + off) | 0; if (b >= 0 && b < bins) H[b]++; }
    let q = 0; for (let i = 0; i < bins; i++) q += H[i] * H[i]; return q;
  };
  let best = 0, bs = -1;
  for (let d = -8; d <= 8.001; d += 0.5) { const q = score(d); if (q > bs) { bs = q; best = d; } }
  let b2 = best;
  for (let d = best - 0.5; d <= best + 0.501; d += 0.1) { const q = score(d); if (q > bs) { bs = q; b2 = d; } }
  // nur wenn deutlich besser als gerade
  if (score(0) > bs * 0.97) return 0;
  return Math.round(b2 * 100) / 100;
}
// Bild (RGBA) um -winkel Grad drehen, Ränder weiß
function drehen(src, w, h, winkel) {
  const a = winkel * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
  const W = Math.round(w * Math.abs(c) + h * Math.abs(s)), H = Math.round(w * Math.abs(s) + h * Math.abs(c));
  const o = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - W / 2, dy = y + 0.5 - H / 2;
    const u = dx * c - dy * s + w / 2 - 0.5, v = dx * s + dy * c + h / 2 - 0.5;
    if (u < 0 || v < 0 || u > w - 1.001 || v > h - 1.001) continue;
    const u0 = u | 0, v0 = v | 0, tu = u - u0, tv = v - v0, p = (v0 * w + u0) * 4, q = p + w * 4, k = (y * W + x) * 4;
    for (let n = 0; n < 3; n++) o[k + n] = (src[p + n] * (1 - tu) + src[p + 4 + n] * tu) * (1 - tv) + (src[q + n] * (1 - tu) + src[q + 4 + n] * tu) * tv;
  }
  return { d: o, w: W, h: H };
}
// Vierteldrehungen im Uhrzeigersinn (n = 1, 2, 3)
function viertel(src, w, h, n) {
  const a = new Uint32Array(src.buffer, src.byteOffset, w * h), W = n === 2 ? w : h, H = n === 2 ? h : w, o = new Uint32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = n === 1 ? h - 1 - y : n === 2 ? w - 1 - x : y, Y = n === 1 ? x : n === 2 ? h - 1 - y : w - 1 - x;
    o[Y * W + X] = a[y * w + x];
  }
  return { d: new Uint8ClampedArray(o.buffer), w: W, h: H };
}
// Bild (RGBA) verkleinern, mit Mittelwert über die Nachbarn
function kleiner(src, w, h, W, H) { return warp(src, w, h, [[0, 0], [w, 0], [w, h], [0, h]], W, H); }
G.Bild = { toGray, flatten, findQuad, warp, homography, shrink, boxBlur, mmFilt, schraeglage, drehen, viertel, kleiner };
})(self);
