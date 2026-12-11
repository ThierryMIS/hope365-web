/* HOPE365 – service worker : appli utilisable hors connexion, fonds de carte mis en cache au fil de l'eau */
const V='hope365-web-1.4.2';const SHELL=['./',"apple-touch-icon.png","capacitor.js","courchevel-logo.png","dem.json","favicon.png","fonts/ah-400.woff2","fonts/ah-400i.woff2","fonts/ah-700.woff2","icon-192.png","icon-512.png","icon-maskable.png","index.html","jsqr.js","leaflet.css","leaflet.js","local.js","logo.png","manifest.webmanifest","osm-carte.json","osm-lieux.json","pwa.js","sync.js","qrcode.js","seed.json","version.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!=='hope365-tiles').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const TILE=/tile|wmts|geopf\.fr\/wmts|opentopomap|arcgisonline/i;
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===location.origin){e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r).then(res=>{const c=res.clone();caches.open(V).then(x=>x.put(r,c));return res}).catch(()=>r.mode==='navigate'?caches.match('./'):Response.error())));return}
  if(TILE.test(r.url)){e.respondWith(caches.open('hope365-tiles').then(c=>c.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque')c.put(r,res.clone());return res}))));}
});
