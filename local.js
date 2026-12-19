/* HOPE365 — couche locale : remplace les capacités claude.use() de la page web
   par des données stockées sur le téléphone (IndexedDB), le profil de démo choisi,
   la dictée et la lecture audio natives (Capacitor), sinon celles du navigateur. */
(function(){
'use strict';
const PROFILES={
  'demo-voyageur':{name:'Camille · voyageuse PMR',label:'Voyageur PMR',canEdit:false,role:null,view:'app'},
  'demo-commercant':{name:'Commerçant (Maker)',label:'Commerçant',canEdit:false,role:'maker',view:'maker'},
  'demo-ot':{name:'Office de Tourisme (Full Maker)',label:'Office de Tourisme',canEdit:false,role:'fullmaker',view:'maker'},
  'demo-hope':{name:'HOPE365 Courchevel',label:'HOPE365 Courchevel',canEdit:true,role:null,view:'gestion'}
};
const NAMES={'demo-u1':'Lucie M.','demo-u2':'Marc D.','demo-hr1':'Hugo · Helping Runner','demo-hr2':'Léa · Helping Runner','demo-hr3':'Paolo · Helping Runner'};
for(const[k,p] of Object.entries(PROFILES))NAMES[k]=p.name;
const PKEY='hope365-demo-profile';
let me=localStorage.getItem(PKEY);if(!PROFILES[me]){me='demo-voyageur';localStorage.setItem(PKEY,me)}
window.HOPE_DEMO={PROFILES,me};
const Cap=window.Capacitor;const isNative=!!(Cap&&Cap.isNativePlatform&&Cap.isNativePlatform());
const plug=n=>{try{const R=(window.capacitorExports&&window.capacitorExports.registerPlugin)||(Cap&&Cap.registerPlugin);return R?R(n):null}catch(e){return null}};

// ---------- IndexedDB ----------
const IDB='hope365-local';let idbP=null;
function idb(){if(idbP)return idbP;idbP=new Promise((res,rej)=>{const r=indexedDB.open(IDB,1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');if(!d.objectStoreNames.contains('assets'))d.createObjectStore('assets')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return idbP}
async function idbGet(store,key){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction(store).objectStore(store).get(key);t.onsuccess=()=>res(t.result);t.onerror=()=>rej(t.error)})}
async function idbPut(store,key,val){const d=await idb();return new Promise((res,rej)=>{const tx=d.transaction(store,'readwrite');tx.objectStore(store).put(val,key);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
async function idbAll(store){const d=await idb();return new Promise((res,rej)=>{const out={};const c=d.transaction(store).objectStore(store).openCursor();c.onsuccess=()=>{const cur=c.result;if(cur){out[cur.key]=cur.value;cur.continue()}else res(out)};c.onerror=()=>rej(c.error)})}
async function idbClear(){const d=await idb();await new Promise((res,rej)=>{const tx=d.transaction(['kv','assets'],'readwrite');tx.objectStore('kv').clear();tx.objectStore('assets').clear();tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}

// ---------- base de données locale (API proche de celle de la page web) ----------
let store=null;const subs=new Set();let saveT=null;
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
async function seedData(){const r=await fetch('seed.json');const s=await r.json();
  s['roles/demo-commercant']={role:'maker',at:'2026-12-01T00:00:00Z',by:'demo-hope'};
  s['roles/demo-ot']={role:'fullmaker',at:'2026-12-01T00:00:00Z',by:'demo-hope'};
  s['data/users/demo-voyageur/profile']={fam:{moteur:1},size:1};return s}
async function loadStore(){
  let s=null;try{s=await idbGet('kv','db')}catch(e){}
  if(!s){s=await seedData();try{await idbPut('kv','db',s)}catch(e){}}
  store=s}
const SY=window.HopeSync||null;const push=k=>{if(SY)try{SY.changed(k)}catch(e){}};
function persist(){clearTimeout(saveT);saveT=setTimeout(()=>{idbPut('kv','db',store).catch(()=>{})},250)}
function notify(){for(const f of [...subs]){try{f()}catch(e){}}}
function changed(){persist();setTimeout(notify,0)}
const depth=p=>p.split('/').length;
function docSnap(path){const v=store[path];return {id:path.split('/').pop(),exists:v!==undefined,data:()=>clone(v)}}
const leases={};
function mkDoc(path){return {id:path.split('/').pop(),path,
  get:async()=>docSnap(path),
  set:async d=>{store[path]=clone(d);changed();push(path)},
  update:async d=>{if(store[path]===undefined)throw {code:'not_found'};store[path]={...store[path],...clone(d)};changed();push(path)},
  delete:async()=>{delete store[path];changed();push(path)},
  acquire:async o=>{const l=leases[path];const t=Date.now();if(l&&l.until>t&&l.holder!==o.holder)return {acquired:false};leases[path]={holder:o.holder,until:t+(o.ttlMs||8000)};return {acquired:true}},
  onSnapshot:(n,err)=>{let last='\u0000';const f=()=>{const j=String(JSON.stringify(store[path]));if(j===last)return;last=j;n(docSnap(path))};subs.add(f);setTimeout(f,0);return()=>subs.delete(f)},
  collection:p=>mkColl(path+'/'+p)}}
function mkColl(path){return {path,doc:id=>mkDoc(path+'/'+id),
  onSnapshot:(n,err)=>{let last;const d=depth(path)+1;const f=()=>{const ks=Object.keys(store).filter(k=>k.startsWith(path+'/')&&depth(k)===d);const j=JSON.stringify(ks.map(k=>[k,store[k]]));if(j===last)return;last=j;n({docs:ks.map(k=>({id:k.split('/').pop(),data:()=>clone(store[k])})),metadata:{fromCache:false}})};subs.add(f);setTimeout(f,0);return()=>subs.delete(f)}}}
const db={doc:mkDoc,collection:mkColl};

// ---------- photos et fichiers ----------
const urls={'courchevel-logo':'courchevel-logo.png'};
window.__blobUrl=id=>urls[id]||'';
async function loadAssets(){try{const all=await idbAll('assets');for(const[k,b] of Object.entries(all))urls[k]=URL.createObjectURL(b)}catch(e){}}
async function shrink(file){if(!/^image\/(jpeg|png|webp|heic|heif)/.test(file.type||'')&&!/\.(jpe?g|png|webp)$/i.test(file.name||''))return file;
  try{const bmp=await createImageBitmap(file);const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));if(k===1&&file.size<1.5e6)return file;
    const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',0.82))}catch(e){return file}}
const b64of=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
async function small(b,max,q){try{const bmp=await createImageBitmap(b);const k=Math.min(1,max/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(x=>r(x||b),'image/jpeg',q))}catch(e){return b}}
async function shareAsset(id,b){if(!SY||!/^image\//.test(b.type||''))return;let x=await small(b,1280,0.72);if(x.size>650000)x=await small(b,960,0.6);if(x.size>700000)return;try{SY.asset(id,await b64of(x),x.type)}catch(e){}}
let rT=null;function rerender(){clearTimeout(rT);rT=setTimeout(()=>{try{render(true)}catch(e){}},400)}
const assets={upload:async f=>{const b=await shrink(f);const id='a'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);await idbPut('assets',id,b);urls[id]=URL.createObjectURL(b);shareAsset(id,b);return {id,url:urls[id],sizeBytes:b.size,contentType:b.type}},
  list:async()=>({assets:Object.keys(urls).map(id=>({id})),usage:{}}),delete:async id=>{delete urls[id]}};

// ---------- utilisateur et profils de démo ----------
const user={id:async()=>me,canEdit:async()=>!!PROFILES[me].canEdit,can:async()=>true,
  profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:NAMES[i]||'Utilisateur'}])),
  search:async q=>Object.entries(NAMES).filter(([i,n])=>!q||n.toLowerCase().includes(String(q).toLowerCase())).map(([id,name])=>({id,name}))};

// ---------- lecture audio ----------
const TTSN=isNative?plug('TextToSpeech'):null;
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function nativeSpeak(text){let last=null;
  for(const lang of ['fr-FR','fr_FR','fr']){for(let k=0;k<3;k++){try{await TTSN.speak({text,lang,rate:1.0,pitch:1.0,volume:1.0});return}catch(e){last=e;const m=String(e&&e.message||e);if(/not yet initialized|not available/i.test(m)){await sleepMs(700);continue}break}}}
  try{const v=await TTSN.getSupportedLanguages();const fr=(v.languages||[]).find(l=>/^fr/i.test(l));if(fr){await TTSN.speak({text,lang:fr,rate:1.0});return}}catch(e){last=e}
  throw {code:'native_error',message:String(last&&last.message||last||'')}}
const tts={speak:async text=>{if(TTSN){await TTSN.stop().catch(()=>{});try{return await nativeSpeak(text)}catch(e){if(window.toast)try{toast('Lecture audio : '+(e.message||'indisponible')+'. Vérifiez la synthèse vocale du téléphone (Paramètres › Synthèse vocale, voix française).')}catch(x){}throw {code:'viewer_stopped'}}}
  if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(text);u.lang='fr-FR';speechSynthesis.cancel();speechSynthesis.speak(u);return}throw {code:'not_granted'}}};

// ---------- dictée ----------
function makeDictation(){const SR=isNative?plug('SpeechRecognition'):null;const W=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR&&!W)return null;let cbP=()=>{},cbF=()=>{},cbS=()=>{};let last='';let rec=null;let on=false;
  const st=(state,reason)=>{cbS({state,reason})};
  const api={onPartial:f=>{cbP=f},onFinal:f=>{cbF=f},onState:f=>{cbS=f},
    start:async()=>{last='';
      if(SR){const p=await SR.checkPermissions().catch(()=>({speechRecognition:'prompt'}));if(p.speechRecognition!=='granted'){const r=await SR.requestPermissions();if(r.speechRecognition!=='granted')throw {code:'not_granted',message:'not_granted'}}
        await SR.removeAllListeners().catch(()=>{});
        await SR.addListener('partialResults',d=>{const t=(d.matches&&d.matches[0])||'';if(t){last=t;cbP({text:t})}});
        await SR.addListener('listeningState',d=>{if(d.status==='started'){on=true;st('listening')}if(d.status==='stopped'){if(on&&last){cbF({text:last});last=''}on=false;st('idle','stopped')}});
        on=true;st('listening');SR.start({language:'fr-FR',maxResults:1,partialResults:true,popup:false}).then(r=>{const t=r&&r.matches&&r.matches[0];if(t){cbF({text:t});last=''}}).catch(e=>{on=false;st('idle','error')});return}
      rec=new W();rec.lang='fr-FR';rec.interimResults=true;rec.continuous=true;
      rec.onresult=ev=>{let interim='';for(let i=ev.resultIndex;i<ev.results.length;i++){const r=ev.results[i];if(r.isFinal)cbF({text:r[0].transcript.trim()});else interim+=r[0].transcript}if(interim)cbP({text:interim})};
      rec.onend=()=>{on=false;st('idle','stopped')};rec.onerror=()=>{};rec.start();on=true;st('listening')},
    stop:async()=>{if(SR){try{await SR.stop()}catch(e){}if(on&&last){cbF({text:last});last=''}on=false;st('idle','stopped');return}if(rec)try{rec.stop()}catch(e){}}};
  return api}
const dictation=makeDictation();

// ---------- téléchargements (partage du fichier) ----------
const downloads={save:async({filename,data})=>{const blob=data instanceof Blob?data:new Blob([data]);const f=new File([blob],filename,{type:blob.type||'application/octet-stream'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:filename});return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();a.remove()}};

// ---------- point d'entrée claude.use ----------
function b64blob(b64,type){const s=atob(b64);const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Blob([a],{type:type||'image/jpeg'})}
const SYLAB={local:'',seeding:'☁ Envoi du jeu d’essai…',sync:'☁ Données partagées',offline:'☁ Hors ligne : synchronisation au retour du réseau',error:'⚠ Base partagée indisponible'};
function syncBadge(st){const el=document.getElementById('syncbadge');if(el){el.textContent=SYLAB[st]||'';el.dataset.st=st}}
const ready=(async()=>{await loadStore();await loadAssets();
  if(SY)SY.start({get:k=>store[k],keys:()=>Object.keys(store),me:()=>me,
    apply:(k,v)=>{if(v===undefined)delete store[k];else store[k]=v},flush:()=>changed(),
    assets:async list=>{let n=0;for(const[id,b64,type] of list){if(urls[id])continue;try{const b=b64blob(b64,type);await idbPut('assets',id,b);urls[id]=URL.createObjectURL(b);n++}catch(e){}}if(n)rerender()},
    onStatus:syncBadge})})();
window.claude={use:async name=>{await ready;return ({db,user,tts,assets,dictation,downloads}[name])||null}};

// ---------- sélecteur de profil et remise à zéro ----------
window.HOPE_resetDemo=async()=>{
  if(SY&&me==='demo-hope'){if(SY.status()!=='sync'){alert('Pas de connexion à la base partagée : réessayez avec du réseau.');return}
    try{await SY.reset(await seedData());alert('Jeu d’essai remis à zéro pour toute l’équipe.')}catch(e){alert('Remise à zéro impossible : '+(e.message||e));return}}
  await idbClear();localStorage.removeItem('hope365-releve');location.reload()};
function mountSwitcher(){const h=document.querySelector('header');if(!h||document.getElementById('demoProfile'))return;
  const s=document.createElement('select');s.id='demoProfile';s.className='demosel';s.setAttribute('aria-label','Profil de démonstration');
  s.innerHTML=Object.entries(PROFILES).map(([k,p])=>`<option value="${k}" ${k===me?'selected':''}>👤 ${p.label}</option>`).join('')+(isNative?'<option value="__edgar">🆘 Choisir l’app Edgar du bouton SOS</option>':'')+(!SY||me==='demo-hope'?'<option value="__reset">↺ Remettre le jeu d’essai à zéro'+(SY?' (pour toute l’équipe)':'')+'</option>':'<option value="__reload">↻ Recharger les données partagées</option>')+'<option value="__avis">💬 Donner mon avis</option>';
  s.addEventListener('change',async()=>{const v=s.value;if(v==='__edgar'){s.value=me;window.HOPE_chooseEdgar&&window.HOPE_chooseEdgar();return}if(v==='__reset'){if(confirm(SY?'Effacer toutes les modifications de TOUTE l’équipe et recharger le jeu d’essai ?':'Effacer toutes les modifications et recharger le jeu d’essai ?'))await window.HOPE_resetDemo();else s.value=me;return}
    if(v==='__reload'){await idbClear();location.reload();return}
    if(v==='__avis'){s.value=me;try{go('avis')}catch(e){}return}
    localStorage.setItem(PKEY,v);localStorage.setItem('hope365-demo-goto',PROFILES[v].view);location.hash='';location.reload()});
  h.appendChild(s);if(SY&&!document.getElementById('syncbadge')){const b=document.createElement('span');b.id='syncbadge';b.className='syncb';b.setAttribute('role','status');h.appendChild(b);syncBadge(SY.status())}}
document.addEventListener('DOMContentLoaded',()=>{mountSwitcher();const dm=document.querySelector('header .demo');if(dm&&window.HOPE_VERSION)dm.textContent='Démo Courchevel · v'+String(window.HOPE_VERSION).split(' ')[0];
  const go=localStorage.getItem('hope365-demo-goto');if(go){localStorage.removeItem('hope365-demo-goto');
    let n=0;const iv=setInterval(()=>{const b=document.querySelector(`#seg [data-act=view][data-id=${go}]`);if(b){b.click();clearInterval(iv)}else if(++n>40)clearInterval(iv)},150)}});
// bouton retour Android : revenir en arrière dans l'app plutôt que de la fermer
// Retour Android : géré par l'historique de la page (WebView canGoBack), voir v9n.js
})();
/* Choix de l'app Edgar quand plusieurs sont installées (mémorisé ; « Changer d'app Edgar » dans le menu profil) */
function chooseEdgar(apps){return new Promise(res=>{const d=document.createElement('div');d.className='sharebox';d.setAttribute('role','dialog');
  d.innerHTML='<div class="stack" style="gap:10px"><b>Plusieurs applications Edgar sont installées. Laquelle ouvrir avec le bouton SOS ?</b>'+apps.map((a,i)=>'<button class="btn" data-i="'+i+'" style="justify-content:flex-start;text-align:left">'+String(a.label).replace(/[<>&]/g,'')+' · v'+String(a.version||'?').replace(/[<>&]/g,'')+' · mise à jour le '+new Date(a.updated).toLocaleDateString('fr-FR')+'</button>').join('')+'<button class="btn" data-i="-1">Annuler</button></div>';
  d.addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(!b)return;const i=+b.dataset.i;d.remove();res(i>=0?apps[i].package:null)});document.body.appendChild(d)})}
window.HOPE_chooseEdgar=async()=>{const Cap=window.Capacitor;try{const E=((window.capacitorExports&&capacitorExports.registerPlugin)||Cap.registerPlugin)('Edgar');const l=await E.list({query:'edgar'});const apps=(l&&l.apps)||[];
  if(!apps.length){alert('Aucune application Edgar trouvée sur ce téléphone.');return}const p=apps.length===1?apps[0].package:await chooseEdgar(apps);if(p){localStorage.setItem('hope365-edgar-pkg',p);try{toast('App Edgar enregistrée pour le bouton SOS.')}catch(x){}}}catch(e){}};
/* SOS : ouvre l'application Edgar si elle est installée, sinon l'écran d'alerte HOPE365 */
(function(){const Cap=window.Capacitor;if(!(Cap&&Cap.isNativePlatform&&Cap.isNativePlatform()))return;let E=null;try{E=((window.capacitorExports&&capacitorExports.registerPlugin)||Cap.registerPlugin)('Edgar')}catch(e){}if(!E)return;let pass=false;
  document.addEventListener('click',async ev=>{const el=ev.target.closest('[data-act=tab][data-id=sos]');if(!el||pass)return;ev.preventDefault();ev.stopImmediatePropagation();
    let saved=localStorage.getItem('hope365-edgar-pkg')||'';
    if(!saved){try{const l=await E.list({query:'edgar'});const apps=(l&&l.apps)||[];if(apps.length>1){const pick=await chooseEdgar(apps);if(!pick)return;saved=pick;localStorage.setItem('hope365-edgar-pkg',pick)}}catch(e){}}
    let r=null;try{r=await E.open({query:'edgar',package:saved})}catch(e){}
    if(r&&r.opened){try{toast('Ouverture de l’alerte SOS…')}catch(x){}return}
    pass=true;el.click();pass=false},true)})();
