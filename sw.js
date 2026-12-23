const CACHE='radar-ios-v2-4-webpush';
const FILES=['./','./index.html','./style.css','./app.js','./push.js','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))
])));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.hostname.includes('binance.com')||url.hostname==='top20coinpump1h.duckdns.org') return;
  if(event.request.method!=='GET') return;
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
self.addEventListener('push',event=>{
  let data={title:'TOP 20 COIN PUMP 1H',body:'Có tín hiệu PUMP mới.',url:'/'};
  try { if(event.data) data={...data,...event.data.json()}; } catch (_) {}
  event.waitUntil(self.registration.showNotification(data.title,{
    body:data.body,
    icon:'./icons/icon.svg',
    badge:'./icons/icon.svg',
    tag:data.tag||'radar-pump',
    renotify:true,
    data:{url:data.url||'/'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'/',self.location.origin).href;
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>{
    const existing=windows.find(client=>client.url.startsWith(self.location.origin));
    if(existing) return existing.focus();
    return clients.openWindow(target);
  }));
});
