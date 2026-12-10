// Kalendárium service worker: a HTML és a JS hálózat-először (ne ragadjon be régi verzió),
// a többi saját fájl gyorsítótárból, háttérben frissítve. Verzióváltáskor a VERSION nő.
var VERSION = 'v3';
var CACHE = 'kalendarium-' + VERSION;
var CORE = ['./', 'index.html', 'kalendarium-core.js', 'nevek-bovitett.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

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
        caches.open(CACHE).then(function(c){ c.put('index.html', copy); });
      }
      return res;
    }).catch(function(){
      return caches.match('index.html').then(function(r){ return r || caches.match('./'); });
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
