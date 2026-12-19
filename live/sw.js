/* MADAH Live: simpan fail aplikasi supaya cepat dibuka.
   Siaran (fail .m3u8/.mp4 dari pelayan live) dan video MADAH TV tidak disimpan, sentiasa terus dari internet.
   Tukar VERSI setiap kali fail aplikasi diubah. */
const VERSI='madah-live-4';
const FAIL=['./','index.html','manifest.webmanifest','ikon-192.png','ikon-512.png','../logo.png','hls.light.min.js'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSI).then(c=>c.addAll(FAIL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==VERSI).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  // Halaman: cuba internet dulu (dapat versi terbaru), guna simpanan jika tiada talian
  if(e.request.mode==='navigate'){
    e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(VERSI).then(x=>x.put('index.html',c));return r}).catch(()=>caches.match('index.html')));
    return;
  }
  // Fail aplikasi: dari simpanan dulu
  if(u.origin===location.origin){
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
  }
  // Lain-lain (siaran live): biar terus ke internet
});
