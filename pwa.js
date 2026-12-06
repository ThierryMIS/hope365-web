/* HOPE365 – version web : enregistrement hors connexion + aide à l'installation sur iPhone */
(function(){if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
if(!ios||standalone)return;try{if(localStorage.getItem('hope365-ios-hint'))return}catch(e){}
addEventListener('load',()=>setTimeout(()=>{const d=document.createElement('div');d.setAttribute('role','dialog');d.setAttribute('aria-label','Installer HOPE365');
d.style.cssText='position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:99999;background:#14418F;color:#fff;border-radius:14px;padding:14px 16px;font:16px/1.4 "Atkinson Hyperlegible",system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)';
d.innerHTML='<b>Installer HOPE365 sur l’iPhone</b><br>Touchez <b>Partager</b> <span aria-hidden="true">⬆︎</span> en bas de Safari, puis <b>« Sur l’écran d’accueil »</b>.<div style="text-align:right;margin-top:8px"><button style="background:#fff;color:#14418F;border:0;border-radius:10px;padding:8px 14px;font:inherit;font-weight:700">Compris</button></div>';
d.querySelector('button').onclick=()=>{try{localStorage.setItem('hope365-ios-hint','1')}catch(e){}d.remove()};document.body.appendChild(d)},1500));})();
