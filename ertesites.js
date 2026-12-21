// Kalendárium – push-értesítések kliensoldala (az „Értesítések” kártya).
// A szerver: worker/ (Cloudflare Worker). Ha a Worker címe vagy kulcsa változik, csak ezt a két sort írd át.
(function(){
  "use strict";
  var WORKER_URL = 'https://nevnap-ertesito.nyugatioldalon.workers.dev';
  var VAPID_PUBLIC_KEY = 'BPqkW3VMyoCT3ObKPkN_i1bgqqPwm8YRSoTxTQKKUjUjIks1EQKPdRogQVLkPnG20qgTZUS6vWjoVzd-biWeD8g';

  var STORE = 'kalendarium-ertesites';
  var card = document.getElementById('push-card');
  if (!card) return;
  var form = document.getElementById('push-form');
  var statusEl = document.getElementById('push-status');
  var onBtn = document.getElementById('push-on');
  var testBtn = document.getElementById('push-test');
  var offBtn = document.getElementById('push-off');
  var reggelSel = document.getElementById('push-reggel');
  var esteSel = document.getElementById('push-este');
  var boxes = Array.prototype.slice.call(form.querySelectorAll('input[data-pref]'));

  function load(){
    try { var v = JSON.parse(localStorage.getItem(STORE) || 'null'); return v && typeof v === 'object' ? v : {}; }
    catch (e) { return {}; }
  }
  function save(){ try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
  var state = load();
  if (!state.id) { state.id = (crypto.randomUUID ? crypto.randomUUID() : fallbackUuid()).toLowerCase(); save(); }

  function fallbackUuid(){
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function(x){ return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function say(text){ statusEl.textContent = text || ''; }

  // a mentett beállítások visszaírása az űrlapba
  if (state.prefs) boxes.forEach(function(b){ b.checked = !!state.prefs[b.getAttribute('data-pref')]; });
  if (state.reggel) reggelSel.value = String(state.reggel);
  if (state.este) esteSel.value = String(state.este);

  function prefs(){
    var p = {};
    boxes.forEach(function(b){ p[b.getAttribute('data-pref')] = b.checked; });
    return p;
  }
  function anyPref(p){ return Object.keys(p).some(function(k){ return p[k]; }); }
  function followedNames(){
    var names = window.KalendariumFollowed ? window.KalendariumFollowed() : [];
    return names.slice(0, 50);
  }

  function render(){
    onBtn.hidden = !!state.on;
    testBtn.hidden = offBtn.hidden = !state.on;
  }

  var ua = navigator.userAgent;
  var isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

  function unsupportedText(){
    if (isIos && !standalone)
      return 'A Safariban a megosztás menüből add az oldalt a főképernyőhöz. Indítsd onnan a Kalendáriumot.';
    return 'Ez a böngésző nem támogatja a push-értesítéseket.';
  }

  function urlKey(base64){
    var pad = '='.repeat((4 - base64.length % 4) % 4);
    var raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function api(path, body){
    return fetch(WORKER_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function(res){
        return res.json().catch(function(){ return {}; }).then(function(data){
          if (!res.ok) { var err = new Error(data.error || ('HTTP ' + res.status)); err.status = res.status; throw err; }
          return data;
        });
      });
  }

  function getSubscription(){
    return navigator.serviceWorker.ready.then(function(reg){ return reg.pushManager.getSubscription(); });
  }

  function sendSettings(sub){
    var p = prefs();
    var body = { id: state.id, subscription: sub.toJSON(), prefs: p,
      reggel: Number(reggelSel.value), este: Number(esteSel.value), nevek: followedNames() };
    return api('/subscribe', body).then(function(){
      state.prefs = p; state.reggel = body.reggel; state.este = body.este; save();
    });
  }

  function turnOn(){
    if (!anyPref(prefs())) { say('Jelölj be legalább egy értesítéstípust.'); return; }
    if (Notification.permission === 'denied') { say(deniedText); return; }
    say('Bekapcsolás…');
    onBtn.disabled = true;
    // engedélykérés csak ebből a gombnyomásból
    Notification.requestPermission().then(function(perm){
      if (perm !== 'granted') throw Object.assign(new Error('denied'), { denied: true });
      return navigator.serviceWorker.ready;
    }).then(function(reg){
      return reg.pushManager.getSubscription().then(function(old){
        return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(VAPID_PUBLIC_KEY) });
      });
    }).then(function(sub){
      return sendSettings(sub);
    }).then(function(){
      state.on = true; save(); render();
      say(followedNames().length || !(prefs().kovetettAznap || prefs().kovetettElozo)
        ? 'Bekapcsolva.' : 'Bekapcsolva. A követéshez jelölj meg egy nevet a mellette lévő csillaggal.');
    }).catch(function(e){
      say(e.denied ? deniedText : e.status ? 'Nem sikerült bekapcsolni az értesítéseket. Próbáld újra később.' : 'Nem sikerült bekapcsolni. Próbáld újra később.');
    }).then(function(){ onBtn.disabled = false; });
  }
  var deniedText = 'Az értesítésekhez engedély kell. Ha korábban letiltottad őket, a böngésző beállításaiban engedélyezheted.';

  function turnOff(){
    offBtn.disabled = true;
    say('Kikapcsolás…');
    api('/unsubscribe', { id: state.id }).then(function(){
      return getSubscription().then(function(sub){ return sub && sub.unsubscribe(); }).catch(function(){});
    }).then(function(){
      state.on = false; save(); render();
      say('Kikapcsolva. A szerver törölte az értesítési feliratkozást.');
    }).catch(function(){
      say('Nem sikerült megerősíteni a kikapcsolást. Próbáld újra később.');
    }).then(function(){ offBtn.disabled = false; });
  }

  // bekapcsolt állapotban minden változás (jelölőnégyzet, időpont, követett nevek) mentődik
  var timer = null;
  function scheduleSync(){
    if (!state.on) return;
    clearTimeout(timer);
    timer = setTimeout(function(){
      if (!anyPref(prefs())) { say('Jelölj be legalább egy értesítéstípust, vagy kapcsold ki az értesítéseket.'); return; }
      getSubscription().then(function(sub){
        if (!sub) { state.on = false; save(); render(); say('Az értesítések kikapcsoltak. Kapcsold be őket újra.'); return; }
        return sendSettings(sub).then(function(){ say('Beállítások mentve.'); });
      }).catch(function(){ say('A mentés nem sikerült. Próbáld újra később.'); });
    }, 800);
  }

  function test(){
    testBtn.disabled = true;
    api('/test', { id: state.id }).then(function(){ say('Próbaértesítés elküldve.'); })
      .catch(function(e){
        say(e.status === 429 ? 'Próbaértesítést 10 percenként egyszer kérhetsz.'
          : e.status === 404 || e.status === 410 ? 'A szerveren nincs aktív feliratkozás. Kapcsold ki, majd újra be az értesítéseket.'
          : 'A próbaértesítés nem sikerült. Próbáld újra később.');
      }).then(function(){ testBtn.disabled = false; });
  }

  if (!supported) {
    form.hidden = true;
    document.getElementById('push-actions').hidden = true;
    say(unsupportedText());
    return;
  }

  render();
  if (Notification.permission === 'denied' && !state.on) say(deniedText);
  onBtn.addEventListener('click', turnOn);
  offBtn.addEventListener('click', turnOff);
  testBtn.addEventListener('click', test);
  form.addEventListener('change', scheduleSync);
  document.addEventListener('kalendarium-followed', scheduleSync);

  // ha a böngésző közben megszüntette a feliratkozást, a felület ne mutasson bekapcsolt állapotot
  if (state.on) {
    getSubscription().then(function(sub){
      if (!sub) { state.on = false; save(); render(); say('Az értesítések kikapcsoltak. Kapcsold be őket újra.'); return; }
      // csendes egyeztetés: új push-cím vagy a szerveren törölt feliratkozás így pótlódik
      // (változatlan adatnál a szerver nem ír)
      if (anyPref(prefs())) return sendSettings(sub);
    }).catch(function(){});
  }
})();
