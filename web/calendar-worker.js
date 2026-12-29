// Only the published calendar document is controlled. Never cache API requests.
const cacheName='gg-calendar-static-v4';
const assets=new Set(['academic_calendar.html','config.js','shell.js','session-sync.js','timetable.js',
  'styles.css','timetable.css','assets/brand/logo-mark-64.png','assets/brand/logo-dark.png'].map(path=>new URL(path,self.location.href).href));

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>Promise.all([...assets].map(async url=>{
    const response=await fetch(url,{credentials:'omit'});
    if (!response.ok || response.redirected || /no-store|private/i.test(response.headers.get('Cache-Control')||'')) return;
    await cache.put(url,response);
  }))));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('gg-calendar-static-') &&
    key!==cacheName).map(key=>caches.delete(key)))));
});

self.addEventListener('fetch',event=>{
  const req=event.request;
  if (req.method!=='GET' || !assets.has(req.url) || req.headers.has('Authorization')) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try {
      const response=await fetch(req);
      if (response.ok && !response.redirected && !/no-store|private/i.test(response.headers.get('Cache-Control')||'')) {
        await cache.put(req,response.clone()).catch(()=>{});
      }
      return response;
    } catch (error) {
      const saved=await cache.match(req);
      if (!saved) throw error;
      return saved;
    }
  })());
});
