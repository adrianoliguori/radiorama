// Leitura de DICOM e preparo da imagem. Tudo roda no navegador: nenhum pixel sai daqui.
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Não foi possível carregar um componente da página.'));document.head.append(s)});
const V='/torax-ia/vendor/';

function rle(frag,n,bytes){ // DICOM RLE: cada segmento é um plano de bytes, do mais ao menos significativo
  const dv=new DataView(frag.buffer,frag.byteOffset,frag.byteLength),ns=dv.getUint32(0,true),out=new Uint8Array(n*bytes);
  for(let s=0;s<ns&&s<bytes;s++){
    let p=dv.getUint32(4+4*s,true),o=0;const end=s+1<ns?dv.getUint32(8+4*s,true):frag.length;
    while(p<end&&o<n){const c=dv.getInt8(p++);
      if(c>=0)for(let i=0;i<=c&&o<n;i++)out[(o++)*bytes+(bytes-1-s)]=frag[p++];
      else if(c!==-128){const v=frag[p++];for(let i=0;i<1-c&&o<n;i++)out[(o++)*bytes+(bytes-1-s)]=v}}
  }
  return out;
}
async function codec(url,glob,cls,frag){
  if(!window[glob])await script(V+url);
  const m=await window[glob](),d=new m[cls]();
  d.getEncodedBuffer(frag.length).set(frag);d.decode();
  const info=d.getFrameInfo(),b=d.getDecodedBuffer().slice();d.delete&&d.delete();
  return {b,info};
}

export async function lerDicom(buf){
  if(!window.dicomParser)await script(V+'dicomParser.min.js');
  const by=new Uint8Array(buf);let ds;
  try{ds=dicomParser.parseDicom(by)}catch(e){throw new Error('Este arquivo não parece ser um DICOM válido.')}
  const st=t=>(ds.string(t)||'').trim(),ts=st('x00020010')||'1.2.840.10008.1.2';
  const rows=ds.uint16('x00280010'),cols=ds.uint16('x00280011'),alloc=ds.uint16('x00280100'),stored=ds.uint16('x00280101')||alloc,sinal=ds.uint16('x00280103')===1;
  const pi=st('x00280004'),el=ds.elements.x7fe00010,mod=st('x00080060');
  if(!el||!rows||!cols)throw new Error('O arquivo não contém imagem.');
  if(!['CR','DX','DR','RG','PX','XR'].includes(mod))throw new Error(`Este DICOM é de outra modalidade (${mod||'não informada'}). A ferramenta só aceita radiografia (CR ou DX).`);
  if((ds.uint16('x00280002')||1)!==1||!/^MONOCHROME[12]$/.test(pi))throw new Error('Só são aceitas radiografias em tons de cinza.');
  if((ds.intString('x00280008')||1)>1)throw new Error('O arquivo tem várias imagens. Envie uma radiografia por vez.');
  const n=rows*cols,bytes=alloc>8?2:1;let raw,big=false,bits=alloc;
  const frag=()=>{const f=el.fragments;if(!f||!f.length)throw new Error('Imagem comprimida ilegível.');return dicomParser.readEncapsulatedPixelDataFromFragments(ds,el,0,f.length)};
  if(['1.2.840.10008.1.2','1.2.840.10008.1.2.1','1.2.840.10008.1.2.2'].includes(ts)){raw=by.slice(el.dataOffset,el.dataOffset+n*bytes);big=ts.endsWith('.2.2')}
  else if(ts==='1.2.840.10008.1.2.5')raw=rle(frag(),n,bytes);
  else if(/\.4\.(57|70)$/.test(ts)){const {Decoder}=await import(V+'lossless.mjs');const f=frag(),r=new Decoder().decode(f.buffer,f.byteOffset,f.byteLength,bytes);raw=new Uint8Array(r.buffer.slice(r.byteOffset,r.byteOffset+r.byteLength))}
  else if(/\.4\.(90|91)$/.test(ts))raw=(await codec('openjpegjs_decode.js','OpenJPEGJS','J2KDecoder',frag())).b;
  else if(/\.4\.(80|81)$/.test(ts))raw=(await codec('charlsjs_decode.js','CharLS','JpegLSDecoder',frag())).b;
  else if(ts.endsWith('.4.50')){const bmp=await createImageBitmap(new Blob([frag()],{type:'image/jpeg'}));const c=new OffscreenCanvas(cols,rows),x=c.getContext('2d');x.drawImage(bmp,0,0);const d=x.getImageData(0,0,cols,rows).data;raw=new Uint8Array(n);for(let i=0;i<n;i++)raw[i]=d[4*i];bits=8}
  else throw new Error('Tipo de compressão não aceito ('+ts+'). Exporte o exame sem compressão e tente de novo.');
  if(raw.length<n*(bits>8?2:1))throw new Error('A imagem do arquivo está incompleta.');
  const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),px=new Float32Array(n),sh=32-stored;
  for(let i=0;i<n;i++){let v=bits>8?dv.getUint16(i*2,!big):raw[i];v=sinal?(v<<sh)>>sh:(v<<sh)>>>sh;px[i]=v}
  const f=t=>{const v=ds.string(t);const x=v===undefined?NaN:parseFloat(v.split('\\')[0]);return x};
  const sl=f('x00281053'),ic=f('x00281052');if(!isNaN(sl)&&(sl!==1||ic))for(let i=0;i<n;i++)px[i]=px[i]*sl+(ic||0);
  // janelamento do próprio exame; sem ele, usa a escala inteira do arquivo
  const seq=ds.elements.x00283010;let lutOk=false;
  if(seq&&seq.items&&seq.items.length){const L=seq.items[0].dataSet,e=L.elements.x00283006,dd=[0,1,2].map(i=>L.uint16('x00283002',i));
    if(e&&dd[2]){const c=dd[0]||65536,ini=sinal?(dd[1]<<16)>>16:dd[1],w=dd[2]>8||e.length>=c*2,mx=2**dd[2]-1,q=new DataView(by.buffer,by.byteOffset+e.dataOffset,e.length);
      if(e.length>=c*(w?2:1)){for(let i=0;i<n;i++){const k=Math.max(0,Math.min(c-1,Math.round(px[i])-ini));px[i]=Math.min(1,(w?q.getUint16(k*2,true):q.getUint8(k))/mx)}lutOk=true}}}
  if(!lutOk){
    const c=f('x00281050'),w=f('x00281051'),fn=st('x00281056');let lo,hi;
    if(w>0&&!isNaN(c)&&fn==='SIGMOID')for(let i=0;i<n;i++)px[i]=1/(1+Math.exp(-4*(px[i]-c)/w));
    else{
      if(w>1&&!isNaN(c)&&fn!=='LINEAR_EXACT'){lo=c-.5-(w-1)/2;hi=c-.5+(w-1)/2}
      else if(w>0&&!isNaN(c)){lo=c-w/2;hi=c+w/2}
      else{const a=[],p=Math.max(1,Math.floor(n/50000));for(let i=0;i<n;i+=p)a.push(px[i]);a.sort((x,y)=>x-y);lo=0;hi=2**stored-1;
        // só estica o contraste quando a imagem usa menos da metade da escala: mudar o contraste muda a resposta do modelo
        const p1=a[Math.floor(a.length*.005)],p2=a[Math.floor(a.length*.995)];if(sinal||sl&&sl!==1||p2-p1<hi/2||p2>hi){lo=p1;hi=p2}}
      const d=(hi-lo)||1;for(let i=0;i<n;i++)px[i]=Math.max(0,Math.min(1,(px[i]-lo)/d));
    }
  }
  if(pi==='MONOCHROME1')for(let i=0;i<n;i++)px[i]=1-px[i];
  if(Math.min(rows,cols)<224)throw new Error('A imagem é pequena demais para a análise.');
  return {px,rows,cols,parte:st('x00180015'),inc:st('x00185101')};
}

// Mesmo preparo do treino (skimage.resize com antialiasing), calculado só nas linhas e colunas usadas
export function entrada({px,rows,cols}){
  const S=224,k=Math.min(rows,cols),x0=(cols>>1)-(k>>1),y0=(rows>>1)-(k>>1),fz=k/S,sg=Math.max(0,(fz-1)/2),R=Math.floor(4*sg+.5);
  const g=[];let t=0;for(let i=-R;i<=R;i++){const v=sg?Math.exp(-.5*i*i/(sg*sg)):1;g.push(v);t+=v}for(let i=0;i<g.length;i++)g[i]/=t;
  const eixo=[];for(let i=0;i<S;i++){const c=(i+.5)*fz-.5,a=Math.floor(c),fr=c-a,w=new Float64Array(2*R+2);for(let j=0;j<=2*R;j++){w[j]+=g[j]*(1-fr);w[j+1]+=g[j]*fr}eixo.push([a-R,w])}
  const h=new Float32Array(k*S),out=new Float32Array(S*S);
  for(let y=0;y<k;y++){const b=(y+y0)*cols+x0;for(let i=0;i<S;i++){const [a,w]=eixo[i];let s=0;for(let j=0;j<w.length;j++){const q=a+j;if(q>=0&&q<k)s+=w[j]*(px[b+q]*2048-1024)}h[y*S+i]=s}}
  for(let i=0;i<S;i++){const [a,w]=eixo[i];for(let j=0;j<w.length;j++){const q=a+j;if(q<0||q>=k)continue;const v=w[j];for(let x=0;x<S;x++)out[i*S+x]+=v*h[q*S+x]}}
  return {dados:out,corte:{x0,y0,k}};
}
