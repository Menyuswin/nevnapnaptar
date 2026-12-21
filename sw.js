// Kalendárium service worker: a HTML és a JS hálózat-először (ne ragadjon be régi verzió),
// a többi saját fájl gyorsítótárból, háttérben frissítve. Verzióváltáskor a VERSION nő.
var VERSION = 'v21';
var CACHE = 'kalendarium-' + VERSION;
var CORE = ['./', 'index.html', 'kalendarium-core.js', 'nevtortenet.js', 'nevjegyek.js', 'sajat-datumok.js', 'talalkozok.js', 'uzenet.js', 'uzenetek.js', 'mentes.js', 'nevnem.js', 'nevek-bovitett.js', 'ertesites.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(CORE); }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf('kalendarium-') === 0 && k !== CACHE; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') !== -1;
  if (isHtml) {
    e.respondWith(fetch(req).then(function(res){
      if (res.ok) {
        var copy = res.clone();
        // csak a főoldal kerülhet az index.html helyére, a névoldalak a saját címükön maradnak
        var home = /\/(index\.html)?$/.test(url.pathname) && !/\/(nev|nap)\/[^\/]*$/.test(url.pathname);
        caches.open(CACHE).then(function(c){ c.put(home ? 'index.html' : req, copy); });
      }
      return res;
    }).catch(function(){
      return caches.match(req).then(function(r){ return r || caches.match('index.html'); }).then(function(r){ return r || caches.match('./'); });
    }));
    return;
  }
  var sameOrigin = url.origin === self.location.origin;
  // a dátumlogika a HTML-lel együtt frissüljön, különben új oldal futhat régi kóddal
  if (url.origin === self.location.origin && /\.js$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(function(res){
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(req, copy); });
      }
      return res;
    }).catch(function(){ return caches.match(req); }));
    return;
  }
  var isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;
  e.respondWith(caches.open(CACHE).then(function(c){
    return c.match(req).then(function(hit){
      var net = fetch(req).then(function(res){
        if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
        return res;
      }).catch(function(){ return hit; });
      return hit || net;
    });
  }));
});

// Push-értesítés a Workertől (worker/): { title, body, url, tag }.
self.addEventListener('push', function(e){
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(addNotes(data.body || '').then(function(body){
    return self.registration.showNotification(data.title || 'Kalendárium', {
      body: body,
      tag: data.tag || 'kalendarium',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      data: { url: data.url || './' }
    });
  }));
});

// A „kinek?” megjegyzés csak a készüléken van, ezért itt kerül a követett nevek mellé.
function addNotes(body){
  return caches.match('jegyzetek.json', { cacheName: 'nevnap-jegyzetek' })
    .then(function(res){ return res ? res.json() : {}; })
    .then(function(notes){
      return body.replace(/^(Ma van |Holnap lesz )(.+)( névnapja\.)$/gm, function(all, a, names, b){
        return a + names.split(', ').map(function(n){ return notes[n] ? n + ' (' + notes[n] + ')' : n; }).join(', ') + b;
      });
    })
    .catch(function(){ return body; });
}

// Koppintásra a már nyitott ablak kerül előre, különben új nyílik (a hatókörhöz viszonyított címmel).
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0 && 'focus' in list[i]) {
        list[i].postMessage({ type: 'kalendarium-open', url: target });
        return list[i].focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
