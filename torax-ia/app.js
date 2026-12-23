import {lerDicom,entrada} from '/torax-ia/dicom.js';
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/',HASH='a8582fcf814140abbf98881ca48e5a81a548a1d87e56b47ddee12119a975f188';
const OPC=[['nao','Ausente'],['sim','Presente'],['duv','Dúvida']],NOME={nao:'ausente',sim:'presente',duv:'dúvida'},IA={sim:'sinalizou',nao:'não sinalizou',duv:'ficou no limite'};
let A=[],img=null,exemplo=false,sess=null,res=null,mapa=null,geracao=0;

const passo=n=>{['p1','p2','p3','p4'].forEach((p,i)=>$(p).hidden=i>=n)};
const erro=m=>{$('erro').textContent=m||'';$('erro').hidden=!m};
const seg=(nome,i,v)=>`<div class="seg" role="radiogroup" aria-label="${esc(i.nome)}">${OPC.map(([k,t])=>`<label><input type="radio" name="${nome}-${i.id}" value="${k}"${v===k?' checked':''}><span>${t}</span></label>`).join('')}</div>`;
const lido=nome=>Object.fromEntries(A.map(a=>[a.id,document.querySelector(`input[name="${nome}-${a.id}"]:checked`)?.value]));

function desenha(id){
  const c=$(id),{px,rows,cols}=img,e=Math.min(1,1100/Math.max(rows,cols)),w=Math.round(cols*e),h=Math.round(rows*e);
  c.width=w;c.height=h;const x=c.getContext('2d'),d=x.createImageData(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=px[Math.min(rows-1,Math.floor((j+.5)/e))*cols+Math.min(cols-1,Math.floor((i+.5)/e))]*255,o=4*(j*w+i);d.data[o]=d.data[o+1]=d.data[o+2]=v;d.data[o+3]=255}
  x.putImageData(d,0,0);
  if(id==='tela2'&&mapa){const a=A.find(a=>a.id===mapa),k=res.corte,m=document.createElement('canvas');m.width=m.height=7;const mx=m.getContext('2d'),md=mx.createImageData(7,7),q=new Float32Array(49);
    for(let c2=0;c2<1024;c2++)for(let p=0;p<49;p++)q[p]+=a.w[c2]*res.f[c2*49+p];
    const hi=Math.max(...q,1e-6);for(let p=0;p<49;p++){md.data[4*p]=255;md.data[4*p+1]=120;md.data[4*p+3]=Math.max(0,q[p]/hi)*150}
    mx.putImageData(md,0,0);x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(m,k.x0*e,k.y0*e,k.k*e,k.k*e)}
}
function limpa(){geracao++;img=res=mapa=null;$('arq').value='';['tela','tela2'].forEach(i=>{$(i).width=$(i).height=1});$('conf').checked=$('anon').checked=$('final').checked=false;$('reg').hidden=true;$('txt').value='';$('ia').innerHTML='';$('brilho').value=100;$('contr').value=100;filtro();erro();passo(1)}
const filtro=()=>{$('tela').style.filter=`brightness(${$('brilho').value}%) contrast(${$('contr').value}%)`};

async function abre(buf,ex){
  limpa();const g=geracao;exemplo=ex;$('estado').textContent='Abrindo a radiografia…';
  try{const r=await lerDicom(buf);if(g!==geracao)return;img=r}catch(e){if(g===geracao){erro(e.message||'Não foi possível abrir o arquivo.');$('estado').textContent=''}return}
  $('estado').textContent='';
  const av=[];
  if(img.parte&&!/CHEST|TORAX|THORAX|T[ÓO]RAX|PULM|LUNG/i.test(img.parte))av.push(`O arquivo informa outra região do corpo (${img.parte}).`);
  if(!img.parte)av.push('O arquivo não informa a região do corpo.');
  if(/^(LL|RL|LAT)/i.test(img.inc))av.push('O arquivo informa incidência em perfil; o modelo só serve para a frontal.');
  $('aviso').textContent=av.join(' ');$('aviso').hidden=!av.length;
  $('ler').innerHTML=A.map(a=>`<li><span>${esc(a.nome)}</span>${seg('h',a)}</li>`).join('');
  passo(2);desenha('tela');pronto();$('p2').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
}
const pronto=()=>{const f=A.filter(a=>!lido('h')[a.id]).length,ok=!f&&$('conf').checked&&$('anon').checked;$('ver').disabled=!ok;$('falta').textContent=ok?'':f?`Faltam ${f} de ${A.length} achados na sua leitura.`:'Confirme os dois itens acima.'};

async function baixa(url,passoCb){const r=await fetch(url);if(!r.ok)throw 0;const tot=14478128,rd=r.body.getReader(),b=[];let n=0;for(;;){const {done,value}=await rd.read();if(done)break;b.push(value);n+=value.length;passoCb(Math.min(99,Math.round(n/tot*100)))}const u=new Uint8Array(n);let o=0;for(const x of b){u.set(x,o);o+=x.length}
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',u))].map(x=>x.toString(16).padStart(2,'0')).join('');if(h!==HASH)throw new Error('modelo alterado');return u}
async function modelo(){
  if(sess)return sess;
  if(!window.ort)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=ORT+'ort.wasm.min.js';s.onload=ok;s.onerror=no;document.head.append(s)});
  ort.env.wasm.wasmPaths=ORT;ort.env.wasm.numThreads=1;
  const u=await baixa('/torax-ia/modelo/torax.onnx',p=>$('falta').textContent=`Baixando o modelo (só na primeira vez): ${p}%`);
  return sess=await ort.InferenceSession.create(u,{executionProviders:['wasm']});
}
// Índice do modelo: 0,5 é o ponto de corte definido pelos autores. Não é probabilidade de doença.
const indice=(p,t)=>p<t?p/(2*t):1-(1-p)/(2*(1-t));

async function analisa(){
  const g=geracao;$('ver').disabled=true;document.querySelectorAll('#ler input,#conf,#anon').forEach(i=>i.disabled=true);
  try{
    $('falta').textContent='Preparando…';const s=await modelo();$('falta').textContent='Analisando…';await new Promise(r=>setTimeout(r,30));
    const e=entrada(img),o=await s.run({x:new ort.Tensor('float32',e.dados,[1,1,224,224])});if(g!==geracao)return;
    res={corte:e.corte,f:o.f.data,h:lido('h'),ix:{},ia:{}};
    for(const a of A){const v=indice(o.p.data[a.idx],a.th);res.ix[a.id]=v;res.ia[a.id]=v>=.55?'sim':v<=.45?'nao':'duv'}
  }catch(e){if(g===geracao){$('falta').textContent='Não foi possível rodar o modelo neste navegador. Confira a internet e tente de novo.';$('ver').disabled=false}return}
  finally{document.querySelectorAll('#ler input,#conf,#anon').forEach(i=>i.disabled=false)}
  $('falta').textContent='';document.querySelectorAll('#ler input').forEach(i=>i.disabled=true);
  $('ia').innerHTML=A.map(a=>{const h=res.h[a.id],i=res.ia[a.id],d=h!==i;return `<li class="${d?'dif':''}"><div class="cmp"><b>${esc(a.nome)}</b><span>Você: ${NOME[h]}</span><span>IA: ${IA[i]}</span>${d?'<em>Diferente: reveja a imagem</em>':''}${i!=='nao'?`<button type="button" class="lk" data-m="${a.id}" aria-pressed="false">Ver região</button>`:''}</div><div class="cf"><small>Sua conclusão final</small>${seg('f',a)}</div></li>`}).join('');
  $('gab').hidden=!exemplo;passo(3);desenha('tela2');fim();$('p3').scrollIntoView();
}
const fim=()=>{const n=A.filter(a=>!lido('f')[a.id]).length;$('validar').disabled=!!n||!$('final').checked;$('falta2').textContent=n?`Falta concluir ${n} de ${A.length} achados.`:$('final').checked?'':'Confirme que você reviu o exame.'};
function valida(){
  const f=lido('f'),l=A.map(a=>`- ${a.nome}: ${NOME[f[a.id]]}${f[a.id]!==res.h[a.id]?` (na primeira leitura: ${NOME[res.h[a.id]]})`:''}`);
  $('txt').value=`Exercício de leitura de radiografia de tórax\nConclusão de quem leu, após revisão da imagem:\n${l.join('\n')}\n\nRegistro de estudo. Não é laudo e não deve ser usado para conduta.`;
  const dif=A.filter(a=>res.ia[a.id]!==f[a.id]).length;$('placar').textContent=dif?`A IA divergiu da sua conclusão final em ${dif} de ${A.length} achados. Divergência não diz quem está certo.`:'A IA coincidiu com a sua conclusão final em todos os achados. Coincidir não prova que ambos estão certos.';
  passo(4);$('reg').hidden=false;$('p4').scrollIntoView();
}

$('arq').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>80e6)return erro('Arquivo grande demais para uma radiografia (limite de 80 MB).');abre(await f.arrayBuffer(),false)};
const z=$('zona');['dragover','dragleave','drop'].forEach(t=>z.addEventListener(t,async e=>{e.preventDefault();z.classList.toggle('on',t==='dragover');if(t==='drop'){const f=e.dataTransfer.files[0];if(f&&f.size<=80e6)abre(await f.arrayBuffer(),false)}}));
$('ex').onclick=async()=>{try{const r=await fetch('/torax-ia/exemplo.dcm');if(!r.ok)throw 0;abre(await r.arrayBuffer(),true)}catch{erro('Não foi possível abrir o caso de exemplo.')}};
$('p2').addEventListener('change',pronto);$('ver').onclick=analisa;$('brilho').oninput=$('contr').oninput=filtro;
$('p3').addEventListener('change',()=>{passo(3);fim()});$('validar').onclick=valida;
$('ia').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;mapa=mapa===b.dataset.m?null:b.dataset.m;document.querySelectorAll('[data-m]').forEach(x=>{const on=x.dataset.m===mapa;x.setAttribute('aria-pressed',on);x.textContent=on?'Ocultar região':'Ver região'});desenha('tela2');$('tela2').scrollIntoView({block:'nearest'})};
$('copiar').onclick=async()=>{try{await navigator.clipboard.writeText($('txt').value);$('copiar').textContent='Copiado'}catch{$('txt').select()}setTimeout(()=>$('copiar').textContent='Copiar registro',1500)};
document.querySelectorAll('.nova').forEach(b=>b.onclick=()=>{limpa();scrollTo(0,0)});
fetch('/torax-ia/modelo/achados.json').then(r=>r.json()).then(d=>{A=d;$('arq').disabled=$('ex').disabled=false}).catch(()=>erro('Não foi possível carregar a ferramenta. Atualize a página.'));
