/*
 * Hub Browser — a TizenBrew module. TizenBrew runs this at the start of every page (and every frame).
 *
 *  1. Blocking, before the page's own scripts: pop-ups, ad and tracker scripts, frames, pixels and requests
 *     (a list of ad and tracking hosts), click-catching layers, and on "light mode" web fonts and animations.
 *  2. The remote: arrows jump between links and buttons (no cursor), OK opens, Back goes back,
 *     Channel +/- scroll a screen, media keys and OK steer the video, Green makes it full screen.
 *  3. A toolbar (Up at the top of a page, or Red) and a start page in Hub's look, with favourites.
 *
 * Plain ES5: the TV's engine is Chromium 76. MIT licence.
 */
(function () {
  'use strict';
  var W = window, D = document;
  if (!D.currentScript) W.__hubbInjected = true;   // put here by TizenBrew, not by a page's own <script>
  if (W.__hubb) return;
  W.__hubb = true;

  var TOP = W === W.top;
  var MODULE = 'gh/solyaspam-bookera/hub-browser@main';
  var START = 'http://127.0.0.1:8081/module/' + encodeURIComponent(MODULE) + '/start.html';
  var SEARCH = 'https://html.duckduckgo.com/html/?q=';
  function isStart() {
    return location.host === '127.0.0.1:8081' && /\/start\.html$/.test(location.pathname) ||
      location.hostname === 'html.duckduckgo.com' && /hubstart/.test(location.hash);   // the old address
  }
  var K = {left: 37, up: 38, right: 39, down: 40, ok: 13, back: 10009, esc: 27, bksp: 8,
    chUp: 427, chDown: 428, imeDone: 65376, imeCancel: 65385, pgUp: 33, pgDown: 34, play: 415, pause: 19, playPause: 10252, ff: 417, rw: 412,
    red: 403, green: 404, yellow: 405, blue: 406};
  function mix(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  var stats = W.__hubbStats = {blocked: 0, removed: 0};

  // ---------- preferences that travel from site to site (window.name survives navigation) ----------
  var prefs = {lite: true};
  function readPrefs() {
    try {
      var m = /hubb:(\{[^}]*\})/.exec(W.top.name || '');
      if (m) { var p = JSON.parse(m[1]); for (var k in p) prefs[k] = p[k]; }
    } catch (e) {}
  }
  function savePrefs() {
    try { W.name = (W.name || '').replace(/hubb:\{[^}]*\}/, '') + 'hubb:' + JSON.stringify(prefs); } catch (e) {}
  }
  readPrefs();

  // =====================================================================================================
  // 1. Blocking
  // =====================================================================================================
  var AD_HOSTS = ('doubleclick.net googlesyndication.com googleadservices.com google-analytics.com googletagmanager.com ' +
    'googletagservices.com adservice.google.com adnxs.com adsrvr.org criteo.com criteo.net taboola.com outbrain.com ' +
    'amazon-adsystem.com an.yandex.ru mc.yandex.ru yandexadexchange.net adfox.ru adfox.yandex.ru adriver.ru ad.mail.ru ' +
    'top-fwz1.mail.ru popads.net popcash.net propellerads.com propellerclick.com exoclick.com exosrv.com exdynsrv.com ' +
    'adsterra.com adsterratools.com hilltopads.net hilltopads.com clickadu.com juicyads.com trafficjunky.net ' +
    'trafficstars.com onclickads.net onclkds.com onclickalgo.com adcash.com mgid.com marketgid.com adskeeper.com ' +
    'adskeeper.co.uk bidvertiser.com revcontent.com pubmatic.com rubiconproject.com openx.net casalemedia.com ' +
    'smartadserver.com scorecardresearch.com quantserve.com hotjar.com mixpanel.com connect.facebook.net ads-twitter.com ' +
    'analytics.tiktok.com clarity.ms moatads.com adform.net teads.tv sharethrough.com 33across.com media.net admixer.net ' +
    'betweendigital.com realsrv.com a-ads.com acint.net directadvert.ru adhigh.net adlook.me zeropark.com richpush.co ' +
    'pushwhy.com pushnest.com push.express sendpulse.com onesignal.com pushpushgo.com luckyorange.com mouseflow.com ' +
    'smartlook.com yieldmo.com adtelligent.com vidazoo.com aniview.com spotxchange.com springserve.com ' +
    'imasdk.googleapis.com adsafeprotected.com doubleverify.com serving-sys.com adition.com').split(' ');
  var FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'use.typekit.net', 'fast.fonts.net', 'use.fontawesome.com'];

  function hostOf(u) {
    var m = /^(?:[a-z][a-z0-9+.-]*:)?\/\/([^\/?#:@]+)/i.exec(String(u || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function inList(h, list) {
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (h === d || (h.length > d.length && h.charAt(h.length - d.length - 1) === '.' && h.slice(-d.length) === d)) return true;
    }
    return false;
  }
  function blocked(u, fontsToo) {
    var h = hostOf(u);
    if (!h) return false;
    return inList(h, AD_HOSTS) || (fontsToo && prefs.lite && inList(h, FONT_HOSTS));
  }

  // pop-ups and pop-unders: on a TV there is nowhere for them to go
  function fakeWindow() {
    var f = {closed: true, opener: null, close: function () {}, focus: function () {}, blur: function () {},
      postMessage: function () {}, document: {write: function () {}, writeln: function () {}, close: function () {}, open: function () {}},
      location: {href: '', assign: function () {}, replace: function () {}}};
    f.window = f;
    return f;
  }
  try { W.open = function () { stats.blocked++; return fakeWindow(); }; } catch (e) {}

  // resources set from scripts
  function guard(proto, prop, fontsToo) {
    var d = proto && Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) return;
    Object.defineProperty(proto, prop, {configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) { if (blocked(v, fontsToo)) { stats.blocked++; return; } d.set.call(this, v); }});
  }
  guard(W.HTMLScriptElement && HTMLScriptElement.prototype, 'src');
  guard(W.HTMLIFrameElement && HTMLIFrameElement.prototype, 'src');
  guard(W.HTMLImageElement && HTMLImageElement.prototype, 'src');
  guard(W.HTMLLinkElement && HTMLLinkElement.prototype, 'href', true);
  var setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    var n = String(name).toLowerCase(), t = this.tagName;
    if ((n === 'src' || n === 'href') && (t === 'SCRIPT' || t === 'IFRAME' || t === 'IMG' || t === 'LINK') && blocked(value, t === 'LINK')) {
      stats.blocked++;
      return;
    }
    return setAttr.apply(this, arguments);
  };
  if (W.fetch) {
    var fetch0 = W.fetch;
    W.fetch = function (input) {
      var u = typeof input === 'string' ? input : input && input.url;
      if (u && blocked(u)) { stats.blocked++; return Promise.reject(new TypeError('Failed to fetch')); }
      return fetch0.apply(this, arguments);
    };
  }
  var xOpen = XMLHttpRequest.prototype.open, xSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__hubbNo = blocked(u); return xOpen.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (this.__hubbNo) { stats.blocked++; var x = this; setTimeout(function () { try { x.abort(); } catch (e) {} }, 0); return; }
    return xSend.apply(this, arguments);
  };
  if (navigator.sendBeacon) {
    var beacon0 = navigator.sendBeacon;
    navigator.sendBeacon = function (u) { if (blocked(u)) { stats.blocked++; return true; } return beacon0.apply(navigator, arguments); };
  }

  // resources written into the page's HTML: caught as the parser adds them
  function vet(n) {
    if (n.nodeType !== 1) return;
    var t = n.tagName;
    if (t === 'SCRIPT' || t === 'IFRAME' || t === 'IMG') {
      if (n.src && blocked(n.src)) {
        if (t === 'SCRIPT') n.type = 'javascript/blocked';
        if (n.parentNode) n.parentNode.removeChild(n);
        stats.blocked++;
        return;
      }
      if (t !== 'SCRIPT' && !n.hasAttribute('loading')) setAttr.call(n, 'loading', 'lazy');   // load only what is near the screen
      return;
    }
    if (t === 'LINK') {
      if (n.href && blocked(n.href, true)) { if (n.parentNode) n.parentNode.removeChild(n); stats.blocked++; }
      return;
    }
    if (t === 'META') { fixViewport(n); return; }
    if (n.firstElementChild && n.querySelectorAll) {
      var inner = n.querySelectorAll('script[src], iframe, img, link[href], meta[name]');
      for (var i = 0; i < inner.length; i++) vet(inner[i]);
    }
  }
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var a = list[i].addedNodes;
      for (var j = 0; j < a.length; j++) vet(a[j]);
    }
  }).observe(D, {childList: true, subtree: true});

  // a site that asks for a phone-sized layout (width=device-width and the like) is shown at the TV's own 1920 px
  function fixViewport(m) {
    if (!/^viewport$/i.test(m.getAttribute('name') || '')) return;
    if (m.getAttribute('content') !== 'width=1920') setAttr.call(m, 'content', 'width=1920');
  }

  // ad boxes that come from the site itself, and the light mode
  var COSMETIC = 'ins.adsbygoogle, [id^="google_ads"], [id^="div-gpt-ad"], [id*="taboola"], [class*="taboola"], ' +
    '[id*="outbrain"], [class*="outbrain"], [id^="adfox"], [id*="yandex_rtb"], [id^="yandex_ad"], [class*="yandex-adv"], ' +
    '[id*="adriver"], div[id^="mgid"], [class*="mgbox"], [id^="ScriptRoot"], .adsbox, .ad-banner, .banner-ad, .ads-banner, ' +
    '[class*="popunder"], [class*="push-subscribe"], [id*="onesignal"], iframe[src*="doubleclick"], iframe[src*="/ads/"]' +
    '{display:none !important;}';
  var LITE = '*,*::before,*::after{animation-duration:0.01s !important;animation-delay:0s !important;' +
    'animation-iteration-count:1 !important;transition-duration:0s !important;transition-delay:0s !important;' +
    'scroll-behavior:auto !important;text-shadow:none !important;}' +
    '*:not(video):not(img){box-shadow:none !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important;}';
  function sheet(css) {
    try { var sh = new CSSStyleSheet(); sh.replaceSync(css); return sh; } catch (e) { return null; }
  }
  function adopt(target, sh) {
    try { target.adoptedStyleSheets = target.adoptedStyleSheets.concat([sh]); return true; } catch (e) { return false; }
  }
  var pageSheet = sheet(''), style = null;
  function paintStyle() {
    var css = COSMETIC + (prefs.lite ? LITE : '');
    if (pageSheet) pageSheet.replaceSync(css); else style.textContent = css;
  }
  if (!pageSheet || !adopt(D, pageSheet)) {
    pageSheet = null;
    style = D.createElement('style');
    (function addStyle() {
      var root = D.head || D.documentElement;
      if (root) root.appendChild(style); else setTimeout(addStyle, 0);
    })();
  }
  paintStyle();

  // invisible layers stretched over the page to catch the first click and open an ad
  function sweep() {
    if (!D.body) return;
    var vw = W.innerWidth, vh = W.innerHeight, kids = D.body.children;
    for (var i = kids.length - 1; i >= 0; i--) {
      var el = kids[i];
      if (el === host || /^(SCRIPT|STYLE|LINK|VIDEO)$/.test(el.tagName)) continue;
      var cs = W.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
      if ((parseInt(cs.zIndex, 10) || 0) < 999) continue;
      var r = el.getBoundingClientRect();
      if (r.width * r.height < vw * vh * 0.45) continue;
      if (el.querySelector('video, img, input, button, form, h1, h2, p') || (el.textContent || '').replace(/\s/g, '').length > 2) continue;
      el.parentNode.removeChild(el);
      stats.removed++;
    }
  }

  // =====================================================================================================
  // 2. The remote
  // =====================================================================================================
  var host = null, shadow = null, ring = null, cur = null, typing = false, inFrame = null;
  var FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], ' +
    '[role="tab"], [role="menuitem"], [onclick], [tabindex]:not([tabindex="-1"]), video, iframe, summary, label[for]';

  function vh() { return W.innerHeight; }

  // zoom of the page, kept per site. Old Chromium reports boxes inside a zoomed body unscaled: zk turns them into
  // screen pixels (it is 1 where the browser already does that).
  var ZOOMS = [100, 80, 67, 125], zoom = 100, zk = 1;
  function loadZoom() { try { zoom = parseInt(localStorage.getItem('hubb.zoom'), 10) || 100; } catch (e) { zoom = 100; } }
  function applyZoom() {
    if (!D.body) return;
    D.body.style.zoom = zoom === 100 ? '' : String(zoom / 100);
    zk = 1;
    if (zoom === 100) return;
    var probe = D.createElement('div');
    probe.style.cssText = 'position:absolute;left:0;top:0;width:1000px;height:1px;visibility:hidden;pointer-events:none';
    D.body.appendChild(probe);
    var w = probe.getBoundingClientRect().width;
    D.body.removeChild(probe);
    if (w > 0) zk = (1000 * zoom / 100) / w;
  }
  function rectOf(el) {
    var r = el.getBoundingClientRect();
    if (zk === 1 || !D.body || !D.body.contains(el)) return r;
    return {left: r.left * zk, right: r.right * zk, top: r.top * zk, bottom: r.bottom * zk, width: r.width * zk, height: r.height * zk};
  }
  function usable(el) {
    if (!el || el === host || (host && host.contains(el))) return null;
    var r = rectOf(el);
    if (r.width < 8 || r.height < 8) return null;
    if (el.tagName === 'IFRAME' && (r.width < 220 || r.height < 120)) return null;   // only frames big enough to be players
    if (r.bottom < -vh() || r.top > vh() * 2 || r.right < 0 || r.left > W.innerWidth) return null;
    return r;
  }
  function shown(el) {
    var cs = W.getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  }
  function candidates() {
    var all = D.querySelectorAll(FOCUSABLE), out = [];
    for (var i = 0; i < all.length; i++) {
      var r = usable(all[i]);
      if (r) out.push({el: all[i], r: r});
    }
    return out;
  }

  // the nearest target in a direction: distance along it, plus three times the sideways offset (rows stay rows)
  function pick(dir, from, list) {
    var best = null, bestScore = 1e12;
    var fx = (from.left + from.right) / 2, fy = (from.top + from.bottom) / 2;
    for (var i = 0; i < list.length; i++) {
      var c = list[i], r = c.r;
      if (c.el === cur) continue;
      var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, main, side;
      if (dir === K.right) { if (r.left < from.right - 4 && cx <= fx + 4) continue; main = Math.max(0, r.left - from.right); side = overlap(r.top, r.bottom, from.top, from.bottom) ? 0 : Math.abs(cy - fy); }
      else if (dir === K.left) { if (r.right > from.left + 4 && cx >= fx - 4) continue; main = Math.max(0, from.left - r.right); side = overlap(r.top, r.bottom, from.top, from.bottom) ? 0 : Math.abs(cy - fy); }
      else if (dir === K.down) { if (r.top < from.bottom - 4 && cy <= fy + 4) continue; main = Math.max(0, r.top - from.bottom); side = overlap(r.left, r.right, from.left, from.right) ? 0 : Math.abs(cx - fx); }
      else { if (r.bottom > from.top + 4 && cy >= fy - 4) continue; main = Math.max(0, from.top - r.bottom); side = overlap(r.left, r.right, from.left, from.right) ? 0 : Math.abs(cx - fx); }
      var score = main + side * (dir === K.left || dir === K.right ? 3 : 1.5);
      if (score < bestScore && shown(c.el)) { bestScore = score; best = c; }
    }
    return best;
  }
  function overlap(a1, a2, b1, b2) { return a1 < b2 - 2 && b1 < a2 - 2; }

  function setCur(el, scroll) {
    cur = el;
    if (!el) { placeRing(null); return; }
    if (scroll) {
      var r = rectOf(el);
      if (r.top < 70 || r.bottom > vh() - 70) { try { el.scrollIntoView({block: 'center', inline: 'nearest'}); } catch (e) { el.scrollIntoView(); } }
    }
    placeRing(el);
  }
  function firstInView() {
    var list = candidates(), best = null, bd = 1e12;
    for (var i = 0; i < list.length; i++) {
      var r = list[i].r;
      if (r.top < 0 || r.top > vh() - 20) continue;
      var d = r.top * 2 + r.left;
      if (d < bd && shown(list[i].el)) { bd = d; best = list[i].el; }
    }
    return best;
  }
  function step(dir) {
    if (!cur || !D.contains(cur) || !usable(cur)) { setCur(firstInView(), false); if (cur) return; }
    var from = cur ? rectOf(cur) : {left: 0, right: 0, top: 0, bottom: 0};
    var next = pick(dir, from, candidates());
    if (next && (next.r.top > -vh() * 0.6 && next.r.bottom < vh() * 1.6)) { setCur(next.el, true); return; }
    // nothing close that way: scroll instead, then keep a target on screen
    if (dir === K.up && TOP && W.scrollY < 4 && !next) { openBar(); return; }
    if (dir === K.down || dir === K.up) {
      W.scrollBy(0, (dir === K.down ? 1 : -1) * vh() * 0.6);
      var r = cur && rectOf(cur);
      if (!r || r.bottom < 0 || r.top > vh()) setCur(firstInView(), false); else placeRing(cur);
    }
  }

  function press(el) {
    var t = el.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable) {
      var type = (el.type || '').toLowerCase();
      if (t === 'INPUT' && /^(checkbox|radio|submit|button|reset|image|file|range|color)$/.test(type)) { el.click(); return; }
      typing = true;
      el.focus();   // the TV's keyboard comes up
      placeRing(el);
      return;
    }
    if (t === 'VIDEO') { toggle(el); note('Кнопки плеєра — Синя кнопка вмикає курсор'); return; }
    if (t === 'IFRAME') { var fr = rectOf(el); cursorAuto = true; cursorStart(fr.left + fr.width / 2, fr.top + fr.height / 2); return; }
    var r = rectOf(el), x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
    ['mousedown', 'mouseup'].forEach(function (type) {
      try { el.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, view: W, clientX: x, clientY: y, button: 0})); } catch (e) {}
    });
    el.click();
  }

  // video
  function mainVideo() {
    var vids = D.querySelectorAll('video'), best = null, area = 0;
    for (var i = 0; i < vids.length; i++) {
      var r = vids[i].getBoundingClientRect(), a = r.width * r.height;
      if (a > area) { area = a; best = vids[i]; }
    }
    return best;
  }
  function toggle(v) { try { if (v.paused) v.play(); else v.pause(); } catch (e) {} }
  function seek(v, s) { try { v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - 1, v.currentTime + s)); } catch (e) {} note((s > 0 ? '+' : '−') + Math.abs(s) + ' с'); }
  function full(v) {
    var fs = D.fullscreenElement || D.webkitFullscreenElement;
    try {
      if (fs) (D.exitFullscreen || D.webkitExitFullscreen).call(D);
      else (v.requestFullscreen || v.webkitRequestFullscreen).call(v);
    } catch (e) {}
  }
  function media(cmd) {
    var v = mainVideo();
    if (!v) { tellFrames({hubb: 'media', cmd: cmd}); return; }
    if (cmd === 'toggle') toggle(v);
    else if (cmd === 'play') { try { v.play(); } catch (e) {} }
    else if (cmd === 'pause') { try { v.pause(); } catch (e) {} }
    else if (cmd === 'ff') seek(v, 30);
    else if (cmd === 'rw') seek(v, -30);
    else if (cmd === 'full') full(v);
  }
  function tellFrames(msg) {
    var f = D.querySelectorAll('iframe');
    for (var i = 0; i < f.length; i++) { try { f[i].contentWindow.postMessage(msg, '*'); } catch (e) {} }
  }

  // =====================================================================================================
  // The cursor: for players and anything else the arrows can't reach. Arrows move it (faster while held), OK clicks.
  // Over a frame (most players live in one) the frame's own copy of this script takes the cursor and the keys,
  // and hands them back when the cursor leaves it, so clicks inside players are real clicks in their own page.
  // =====================================================================================================
  var cursorOn = false, cursorAuto = false, cx = 0, cy = 0, cursorEl = null, overEl = null;
  var held = {dir: 0, t: 0, v: 0}, delegated = null, handoff = null, deaf = [];
  W.__hubbCursor = function () { return {on: cursorOn, x: cx, y: cy, delegated: !!delegated}; };
  function drawCursor() {
    if (!cursorEl) return;
    cursorEl.style.transform = 'translate(' + Math.round(cx) + 'px,' + Math.round(cy) + 'px)';
    cursorEl.className = cursorOn ? 'cursor on' : 'cursor';
  }
  function cursorStart(x, y, quiet) {
    cursorOn = true;
    delegated = null;
    cx = Math.max(0, Math.min(W.innerWidth - 2, x));
    cy = Math.max(0, Math.min(vh() - 2, y));
    placeRing(null);
    drawCursor();
    hover();
    if (!quiet) note('Курсор: стрілки — рухати · OK — натиснути · Синя — вимкнути');
  }
  function cursorStop() {
    cursorOn = false;
    drawCursor();
    if (overEl) { fire(overEl, 'mouseout'); overEl = null; }
  }
  function fire(el, type, buttons) {
    var o = {bubbles: !/(enter|leave)$/.test(type), cancelable: true, view: W, clientX: cx, clientY: cy,
      screenX: cx, screenY: cy, button: 0, buttons: buttons || 0};
    try {
      el.dispatchEvent(/^pointer/.test(type) && W.PointerEvent ?
        new PointerEvent(type, mix(o, {pointerId: 1, pointerType: 'mouse', isPrimary: true})) : new MouseEvent(type, o));
    } catch (e) {}
  }
  function pointTarget() {
    var el = D.elementFromPoint(cx, cy);
    return el && el !== host ? el : null;
  }
  function chain(el) { var a = []; for (; el && el.nodeType === 1; el = el.parentNode) a.push(el); return a; }
  function isFrame(el) { return el && (el.tagName === 'IFRAME' || el.tagName === 'FRAME'); }
  // hovering, so players show their controls
  function hover() {
    var el = pointTarget();
    if (!el) return;
    if (el !== overEl) {
      var from = chain(overEl), to = chain(el);
      if (overEl) { fire(overEl, 'pointerout'); fire(overEl, 'mouseout'); }
      from.forEach(function (e) { if (to.indexOf(e) < 0) { fire(e, 'pointerleave'); fire(e, 'mouseleave'); } });
      fire(el, 'pointerover'); fire(el, 'mouseover');
      to.reverse().forEach(function (e) { if (from.indexOf(e) < 0) { fire(e, 'pointerenter'); fire(e, 'mouseenter'); } });
      overEl = el;
    }
    fire(el, 'pointermove'); fire(el, 'mousemove');
    if (isFrame(el) && deaf.indexOf(el) < 0) offerFrame(el);
  }
  function cursorMove(dir) {
    var now = Date.now();
    held.v = held.dir === dir && now - held.t < 260 ? Math.min(held.v + 8, 64) : 16;
    held.dir = dir; held.t = now;
    var nx = cx + (dir === K.right ? held.v : dir === K.left ? -held.v : 0);
    var ny = cy + (dir === K.down ? held.v : dir === K.up ? -held.v : 0);
    var w = W.innerWidth, h = vh();
    if (!TOP && (nx < 0 || ny < 0 || nx >= w || ny >= h)) {   // leaving this frame: the page around it takes over
      cursorStop();
      W.parent.postMessage({hubb: 'cur-out', x: nx, y: ny}, '*');
      return;
    }
    if (ny < 4 && dir === K.up) {
      if (W.scrollY > 0) W.scrollBy(0, -held.v * 3);
      else if (TOP && cy < 4) { openBar(); return; }
    }
    if (ny > h - 4 && dir === K.down) W.scrollBy(0, held.v * 3);
    cx = Math.max(0, Math.min(w - 2, nx));
    cy = Math.max(0, Math.min(h - 2, ny));
    drawCursor();
    hover();
  }
  function cursorClick() {
    var el = pointTarget();
    if (cursorEl) { cursorEl.className = 'cursor on down'; setTimeout(drawCursor, 150); }
    if (!el) return;
    if (isFrame(el)) {
      if (deaf.indexOf(el) >= 0) note('Цей плеєр не пускає курсор — керуйте кнопками ⏯ ⏪ ⏩ і Зеленою');
      else offerFrame(el);
      return;
    }
    var t = el.tagName;
    var field = (t === 'INPUT' && !/^(checkbox|radio|submit|button|reset|image|file|range|color)$/i.test(el.type || '')) ||
      t === 'TEXTAREA' || el.isContentEditable;
    fire(el, 'pointerdown', 1); fire(el, 'mousedown', 1);
    if (field) { typing = true; try { el.focus(); } catch (e) {} }
    fire(el, 'pointerup'); fire(el, 'mouseup');
    if (t === 'VIDEO' && el.controls) toggle(el); else if (!field) fire(el, 'click');
  }
  // where a frame's content starts on screen, and how many screen pixels one of its pixels is
  function frameGeom(f) {
    var r = rectOf(f), s = f.offsetWidth ? r.width / f.offsetWidth : 1;
    return {left: r.left + f.clientLeft * s, top: r.top + f.clientTop * s, s: s};
  }
  function offerFrame(f) {
    if (handoff && handoff.frame === f) return;
    if (handoff) clearTimeout(handoff.timer);
    var g = frameGeom(f);
    // no answer: nothing of ours runs in that frame, so the cursor just passes over it
    handoff = {frame: f, timer: setTimeout(function () { if (handoff && handoff.frame === f) { deaf.push(f); handoff = null; } }, 700)};
    try { f.contentWindow.postMessage({hubb: 'cur-in', x: (cx - g.left) / g.s, y: (cy - g.top) / g.s}, '*'); } catch (e) {}
  }
  function frameOf(win) {
    var fs = D.querySelectorAll('iframe, frame');
    for (var i = 0; i < fs.length; i++) if (fs[i].contentWindow === win) return fs[i];
    return null;
  }
  function takeFocusBack(f) {
    try { if (f && f.blur) f.blur(); } catch (e) {}
    try { if (D.activeElement && isFrame(D.activeElement)) D.activeElement.blur(); W.focus(); } catch (e) {}
  }
  // Back or Blue while the cursor is on: what the top page does
  function cursorOff(where) {
    cursorStop();
    cursorAuto = false;
    if (prefs.cursor) { prefs.cursor = false; savePrefs(); }
    note('Курсор вимкнено · Синя — увімкнути знову');
    setCur(where || firstInView(), false);
  }
  function cursorBack(where) {
    if (D.fullscreenElement || D.webkitFullscreenElement) { media('full'); return; }
    if (cursorAuto) cursorOff(where);
    else goBack();
  }
  function frameMessage(ev, m) {
    if (m.hubb === 'cur-in' && ev.source === W.parent) {
      if (!D.body) return;
      W.parent.postMessage({hubb: 'cur-ack'}, '*');
      cursorStart(m.x, m.y, true);
      return true;
    }
    if (m.hubb === 'cur-cancel' && ev.source === W.parent) { cursorStop(); return true; }
    if (m.hubb === 'cur-ack' && handoff && ev.source === handoff.frame.contentWindow) {
      var f = handoff.frame;
      clearTimeout(handoff.timer);
      handoff = null;
      if (!cursorOn || pointTarget() !== f) { try { f.contentWindow.postMessage({hubb: 'cur-cancel'}, '*'); } catch (e) {} return true; }
      cursorOn = false;
      drawCursor();
      delegated = f;
      try { f.focus(); f.contentWindow.focus(); } catch (e) {}
      return true;
    }
    if (m.hubb === 'cur-out') {
      var fr = frameOf(ev.source);
      if (!fr) return true;
      var g = frameGeom(fr), x = g.left + m.x * g.s, y = g.top + m.y * g.s;
      delegated = null;
      takeFocusBack(fr);
      if ((m.stop || m.back) && !TOP) {   // a frame inside a frame: passed on to the top
        W.parent.postMessage({hubb: 'cur-out', x: x, y: y, stop: m.stop, back: m.back}, '*');
        return true;
      }
      if (m.stop) { cx = x; cy = y; cursorOff(fr); return true; }
      if (m.back) { cx = x; cy = y; cursorOn = true; cursorBack(fr); if (cursorOn) { drawCursor(); } return true; }
      cursorStart(x, y, true);
      return true;
    }
    if (m.hubb === 'cur-stop') {   // the top turned the cursor off while a frame had it
      cursorStop();
      if (delegated) { try { delegated.contentWindow.postMessage({hubb: 'cur-stop'}, '*'); } catch (e) {} delegated = null; }
      return true;
    }
    if (m.hubb === 'bar' && TOP) {
      takeFocusBack(delegated);
      delegated = null;
      openBar();
      return true;
    }
  }
  function blueKey() {
    if (!TOP) {   // a frame with the cursor: the top decides
      cursorStop();
      W.parent.postMessage({hubb: 'cur-out', x: cx, y: cy, stop: true}, '*');
      return;
    }
    if (startOn) return;
    if (cursorOn) { var el = pointTarget(); cursorOff(el && !isFrame(el) ? null : el); return; }
    if (delegated) {
      try { delegated.contentWindow.postMessage({hubb: 'cur-stop'}, '*'); } catch (e) {}
      var f = delegated;
      delegated = null;
      takeFocusBack(f);
      cursorOff(f);
      return;
    }
    prefs.cursor = true;
    savePrefs();
    cursorAuto = false;
    var r = cur && D.contains(cur) ? rectOf(cur) : null;
    cursorStart(r ? r.left + r.width / 2 : W.innerWidth / 2, r ? r.top + r.height / 2 : vh() / 2);
  }

  // frames (most video players live in one): OK on it steps inside, Back steps out
  function enter(frame) {
    inFrame = frame;
    placeRing(null);
    try { frame.focus(); frame.contentWindow.focus(); } catch (e) {}
    try { frame.contentWindow.postMessage({hubb: 'enter'}, '*'); } catch (e) {}
    note('Плеєр: OK — пауза · ←/→ — перемотка · Зелена — на весь екран · Назад — вийти');
  }
  function leaveFrame() {
    var f = inFrame;
    inFrame = null;
    try { if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); W.focus(); } catch (e) {}
    if (f && D.contains(f)) setCur(f, false);
  }
  W.addEventListener('message', function (ev) {
    var m = ev.data;
    if (!m || typeof m !== 'object' || !m.hubb) return;
    if (frameMessage(ev, m)) return;
    if (m.hubb === 'leave' && TOP) leaveFrame();
    else if (m.hubb === 'scroll' && TOP) W.scrollBy(0, m.dir * vh() * 0.85);
    else if (m.hubb === 'media') media(m.cmd);
    else if (m.hubb === 'enter' && !TOP) { var v = mainVideo(); setCur(v || firstInView(), false); }
  });

  // =====================================================================================================
  // 3. Hub's look: focus ring, notes, toolbar, start page
  // =====================================================================================================
  var CSS = ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:"SamsungOne","Samsung Sans","Roboto","Helvetica Neue",Arial,sans-serif}' +
    '.ring{position:fixed;left:0;top:0;width:10px;height:10px;border-radius:12px;pointer-events:none;' +
    'border:3px solid #f5f5f7;box-shadow:0 0 0 3px rgba(0,0,0,.55),0 0 22px rgba(245,245,247,.35);' +
    'transition:transform .14s cubic-bezier(.2,.8,.2,1),width .14s,height .14s,opacity .14s;opacity:0}' +
    '.ring.on{opacity:1}' +
    '.ring{z-index:3}.cursor{z-index:4}.start{z-index:1}.note{z-index:6}.bar{z-index:7}.addr{z-index:8}' +
    '.cursor{position:fixed;left:0;top:0;width:44px;height:44px;margin:-5px 0 0 -9px;pointer-events:none;opacity:0;transition:opacity .15s}' +
    '.cursor.on{opacity:1}.cursor svg{width:44px;height:44px;transition:transform .12s;transform-origin:20% 10%}' +
    '.cursor.down svg{transform:scale(.8)}' +
    '.note{position:fixed;left:50%;bottom:48px;max-width:1500px;transform:translate(-50%,24px);padding:0 34px;height:72px;line-height:72px;' +
    'border-radius:36px;background:rgba(28,28,32,.94);border:1.5px solid rgba(255,255,255,.14);color:#f5f5f7;font-size:24px;' +
    'font-weight:600;white-space:nowrap;opacity:0;transition:opacity .2s,transform .26s cubic-bezier(.2,.8,.2,1)}' +
    '.note.on{opacity:1;transform:translate(-50%,0)}' +
    '.bar{position:fixed;left:50%;top:28px;transform:translate(-50%,-140%);height:92px;padding:0 14px;border-radius:46px;' +
    'background:rgba(24,24,28,.96);border:1.5px solid rgba(255,255,255,.14);box-shadow:0 20px 50px rgba(0,0,0,.5);' +
    'white-space:nowrap;font-size:0;transition:transform .3s cubic-bezier(.2,.8,.2,1)}' +
    '.bar.on{transform:translate(-50%,0)}' +
    '.b{display:inline-block;vertical-align:top;margin:12px 4px;height:68px;min-width:68px;border-radius:34px;color:#d1d1d6;' +
    'position:relative;padding:0 22px;line-height:68px;font-size:22px;font-weight:600;transition:transform .16s}' +
    '.b svg{width:30px;height:30px;position:absolute;left:19px;top:19px}' +
    '.b.icon{width:68px;padding:0}' +
    '.b.wide{padding-left:62px;min-width:440px;max-width:520px;overflow:hidden;text-overflow:ellipsis;color:#a1a1a6;background:rgba(255,255,255,.07)}' +
    '.b.txt{padding-left:60px}' +
    '.b.f{background:#f5f5f7;color:#1c1c20;transform:scale(1.06)}' +
    '.b.on{color:#f5f5f7}' +
    '.addr{position:fixed;left:184px;top:150px;width:1552px;height:104px;border-radius:52px;border:2.5px solid #f5f5f7;' +
    'background:#1c1c20;color:#f5f5f7;font-size:34px;font-weight:600;padding:0 44px;outline:none;display:none}' +
    '.addr.on{display:block}' +
    '.start{position:fixed;left:0;top:0;width:100vw;height:100vh;background:#0d0d10;color:#f5f5f7;overflow:hidden}' +
    '.start .glow{position:absolute;left:-10%;top:-40%;width:90%;height:110%;border-radius:50%;' +
    'background:radial-gradient(circle,rgba(220,224,235,.12) 0%,rgba(220,224,235,0) 65%)}' +
    '.start h1{position:absolute;left:184px;top:96px;margin:0;font-size:30px;font-weight:600;color:#a1a1a6;letter-spacing:.2px}' +
    '.start .q{position:absolute;left:184px;top:150px;width:1552px;height:104px;border-radius:52px;background:rgba(255,255,255,.08);' +
    'border:1.5px solid rgba(255,255,255,.14);font-size:34px;font-weight:600;color:#8e8e93;line-height:101px;padding-left:96px;transition:transform .18s}' +
    '.start .q svg{position:absolute;left:36px;top:34px;width:34px;height:34px}' +
    '.start .q.f{background:#f5f5f7;color:#1c1c20;transform:scale(1.02)}' +
    '.start h2{position:absolute;left:184px;top:316px;margin:0;font-size:30px;font-weight:700}' +
    '.start .grid{position:absolute;left:184px;top:372px;width:1600px;font-size:0}' +
    '.t{display:inline-block;vertical-align:top;width:252px;margin:0 37px 30px 0;text-align:left}' +
    '.t .art{position:relative;width:252px;height:158px;border-radius:30px;background:linear-gradient(160deg,#2c2c31,#1a1a1e);' +
    'border:1.5px solid rgba(255,255,255,.10);transition:transform .2s cubic-bezier(.2,.8,.2,1)}' +
    '.t .art img{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:14px}' +
    '.t .art b{position:absolute;left:0;right:0;top:50%;margin-top:-30px;text-align:center;font-size:52px;font-weight:700;line-height:60px;color:#f5f5f7}' +
    '.t .nm{margin-top:14px;font-size:22px;font-weight:600;color:#8e8e93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.t.f .art{transform:scale(1.1);border:2.5px solid #f5f5f7}' +
    '.t.f .nm{color:#f5f5f7}' +
    '.start .hint{position:absolute;left:184px;bottom:56px;font-size:21px;font-weight:600;color:#6e6e73}' +
    '.start .status{position:absolute;right:184px;top:100px;font-size:22px;font-weight:600;color:#6e6e73}' +
    '.start .status.ok{color:#a8d5b0}.start .status.bad{color:#f0b38a}';

  var ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
    reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l4.5 4.5"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z"/>',
    bolt: '<path d="M13 3L5.5 13.2H11L10 21l7.5-10.2H12z"/>',
    zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l4.5 4.5M10.5 7.8v5.4M7.8 10.5h5.4"/>',
    pointer: '<path d="M6 3.5l11.5 7-5.1 1.4 3.1 5.5-2.3 1.3-3.1-5.5-3.9 3.6z"/>',
    home: '<path d="M4 10.4L12 4.2l8 6.2v8.6a1.5 1.5 0 0 1-1.5 1.5H15v-4.9a1.1 1.1 0 0 0-1.1-1.1h-3.8A1.1 1.1 0 0 0 9 15.6v4.9H5.5A1.5 1.5 0 0 1 4 19z"/>'
  };
  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
  }
  function mk(tag, cls, parent, html) {
    var e = D.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }

  function build() {
    if (host || !D.body) return;
    host = D.createElement('hubb-ui');
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    D.documentElement.appendChild(host);
    shadow = host.attachShadow ? host.attachShadow({mode: 'closed'}) : host;
    var uiSheet = sheet(CSS);
    if (!uiSheet || !adopt(shadow, uiSheet)) mk('style', '', shadow).textContent = CSS;
    ring = mk('div', 'ring', shadow);
    cursorEl = mk('div', 'cursor', shadow, '<svg viewBox="0 0 24 24"><path d="M5 2.5l13.5 8.2-6 1.6 3.6 6.4-2.7 1.5-3.6-6.4-4.6 4.2z" ' +
      'fill="#f5f5f7" stroke="#1c1c20" stroke-width="1.5" stroke-linejoin="round"/></svg>');
    noteEl = mk('div', 'note', shadow);
    if (TOP) buildBar();
    W.addEventListener('scroll', function () { if (cur) requestRing(); }, {passive: true});
    W.addEventListener('resize', function () { if (cur) requestRing(); });
  }

  var ringFrame = 0;
  function requestRing() { if (!ringFrame) ringFrame = requestAnimationFrame(function () { ringFrame = 0; placeRing(cur); }); }
  function placeRing(el) {
    if (!ring) return;
    if (!el || barOpen || startOn || cursorOn) { ring.className = 'ring'; return; }
    var r = rectOf(el), pad = 6;
    ring.style.transform = 'translate(' + Math.round(r.left - pad) + 'px,' + Math.round(r.top - pad) + 'px)';
    ring.style.width = Math.round(r.width + pad * 2) + 'px';
    ring.style.height = Math.round(r.height + pad * 2) + 'px';
    ring.className = 'ring on';
  }

  var noteEl = null, noteTimer = null;
  function note(text) {
    if (!noteEl) return;
    noteEl.textContent = text;
    noteEl.className = 'note on';
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { noteEl.className = 'note'; }, 3200);
  }

  // ---------- toolbar ----------
  var bar = null, barItems = [], barAt = 0, barOpen = false, addr = null;
  function buildBar() {
    bar = mk('div', 'bar', shadow);
    var defs = [['back', 'icon', 'Назад'], ['fwd', 'icon', 'Вперед'], ['reload', 'icon', 'Оновити'], ['search', 'wide', ''],
      ['star', 'txt', 'В улюблені'], ['bolt', 'txt', ''], ['zoom', 'txt', ''], ['pointer', 'txt', ''], ['home', 'icon', 'Старт']];
    barItems = defs.map(function (d) {
      var b = mk('div', 'b ' + d[1], bar, svg(d[0]) + (d[1] === 'icon' ? '' : '<span></span>'));
      if (d[1] === 'txt' && d[2]) b.querySelector('span').textContent = d[2];
      b._act = d[0];
      return b;
    });
    addr = mk('input', 'addr', shadow);
    addr.setAttribute('placeholder', 'Пошук або адреса сайту');
    addr.addEventListener('keydown', function (ev) {
      if (ev.keyCode === K.ok || ev.keyCode === K.imeDone) { ev.preventDefault(); ev.stopPropagation(); go(addr.value); }
      else if (ev.keyCode === K.back || ev.keyCode === K.esc || ev.keyCode === K.imeCancel) { ev.preventDefault(); ev.stopPropagation(); closeAddr(); }
    }, true);
    addr.addEventListener('change', function () { if (addr.value) go(addr.value); });
  }
  function refreshBar() {
    var s = barItems[3].querySelector('span');
    s.textContent = startOn ? 'Пошук або адреса сайту' : (D.title ? D.title + ' — ' : '') + location.hostname;
    barItems[5].querySelector('span').textContent = prefs.lite ? 'Легкий режим' : 'Повний режим';
    barItems[5].classList.toggle('on', prefs.lite);
    barItems[6].querySelector('span').textContent = 'Масштаб ' + zoom + '%';
    barItems[7].querySelector('span').textContent = prefs.cursor ? 'Курсор: увімк.' : 'Курсор';
    barItems[7].classList.toggle('on', !!prefs.cursor);
  }
  function openBar() {
    if (!bar) return;
    refreshBar();
    barOpen = true;
    bar.className = 'bar on';
    barAt = 3;
    focusBar(3);
    placeRing(null);
  }
  function closeBar() {
    barOpen = false;
    if (bar) bar.className = 'bar';
    barItems.forEach(function (b) { b.classList.remove('f'); });
    if (startOn) focusStart(startAt); else if (cursorOn) drawCursor(); else placeRing(cur);
  }
  function focusBar(i) {
    barAt = Math.max(0, Math.min(barItems.length - 1, i));
    barItems.forEach(function (b, j) { b.classList.toggle('f', j === barAt); });
  }
  function barAct() {
    var a = barItems[barAt]._act;
    if (a === 'back') { closeBar(); goBack(); }
    else if (a === 'fwd') { closeBar(); history.forward(); }
    else if (a === 'reload') { closeBar(); location.reload(); }
    else if (a === 'search') openAddr('');
    else if (a === 'star') { closeBar(); addFavourite(); }
    else if (a === 'bolt') {
      prefs.lite = !prefs.lite;
      savePrefs();
      paintStyle();
      refreshBar();
      note(prefs.lite ? 'Легкий режим: анімації, тіні й шрифти сайтів вимкнено' : 'Повний режим: сайти як є');
    }
    else if (a === 'zoom') {
      zoom = ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length];
      try { localStorage.setItem('hubb.zoom', String(zoom)); } catch (e) {}
      applyZoom();
      refreshBar();
      note('Масштаб цього сайту: ' + zoom + '%');
    }
    else if (a === 'pointer') { closeBar(); blueKey(); }
    else if (a === 'home') { closeBar(); location.href = START; }
  }
  function openAddr(value) {
    addr.value = value || '';
    addr.className = 'addr on';
    typing = true;
    setTimeout(function () { addr.focus(); }, 30);
  }
  function closeAddr() {
    addr.className = 'addr';
    typing = false;
    try { addr.blur(); } catch (e) {}
  }
  function go(text) {
    text = String(text || '').trim();
    closeAddr();
    closeBar();
    if (!text) return;
    var url = /^[a-z]+:\/\//i.test(text) ? text :
      (/^[^\s]+\.[a-zа-яіїєґ]{2,}([\/:?#].*)?$/i.test(text) ? 'https://' + text : SEARCH + encodeURIComponent(text));
    if (startOn) remember(text);
    location.href = url;
  }
  function goBack() {
    if (history.length > 1) history.back();
    else location.href = START;
  }
  function addFavourite() {
    var fav = {u: location.href, t: (D.title || location.hostname).slice(0, 60)};
    location.href = START + '#add=' + encodeURIComponent(JSON.stringify(fav));
  }

  // ---------- start page ----------
  var startOn = false, startEl = null, startItems = [], startAt = 0;
  var DEFAULT_FAV = [{u: 'https://www.youtube.com/', t: 'YouTube'}, {u: 'https://www.google.com/', t: 'Google'},
    {u: 'https://uk.wikipedia.org/', t: 'Вікіпедія'}, {u: 'https://sinoptik.ua/', t: 'Синоптик'}];
  function load(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v || fallback; } catch (e) { return fallback; } }
  function store(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  function remember(q) {
    var list = load('hubb.recent', []).filter(function (x) { return x !== q; });
    list.unshift(q);
    store('hubb.recent', list.slice(0, 8));
  }
  function favIcon(u) { return 'https://icons.duckduckgo.com/ip3/' + hostOf(u) + '.ico'; }

  function buildStart() {
    var favs = load('hubb.fav', null) || DEFAULT_FAV.slice();
    var added = /[#&]add=([^&]+)/.exec(location.hash);
    if (added) {
      try {
        var f = JSON.parse(decodeURIComponent(added[1]));
        favs = favs.filter(function (x) { return x.u !== f.u; });
        favs.unshift(f);
        store('hubb.fav', favs);
        setTimeout(function () { note('Додано в улюблені: ' + f.t); }, 300);
      } catch (e) {}
      try { history.replaceState(null, '', START); } catch (e) {}
    }
    startEl = mk('div', 'start', shadow);
    mk('div', 'glow', startEl);
    var d = new Date(), days = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', 'пʼятниця', 'субота'];
    mk('h1', '', startEl).textContent = 'Hub Browser · ' + days[d.getDay()] + ', ' + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    var q = mk('div', 'q', startEl, svg('search') + 'Пошук або адреса сайту');
    q._act = 'q';
    mk('h2', '', startEl).textContent = 'Улюблені';
    var grid = mk('div', 'grid', startEl);
    startItems = [q];
    favs.slice(0, 12).forEach(function (f) {
      var t = mk('div', 't', grid);
      var art = mk('div', 'art', t);
      var img = mk('img', '', art);
      img.onerror = function () { art.removeChild(img); mk('b', '', art).textContent = (f.t || hostOf(f.u)).charAt(0).toUpperCase(); };
      img.src = favIcon(f.u);
      mk('div', 'nm', t).textContent = f.t || hostOf(f.u);
      t._fav = f;
      startItems.push(t);
    });
    var status = mk('div', 'status', startEl);
    function showStatus(final) {
      if (W.__hubbInjected) { status.className = 'status ok'; status.textContent = '✓ Блокування реклами працює на всіх сайтах'; }
      else if (final) { status.className = 'status bad'; status.textContent = '⚠ TizenBrew не підключив Hub Browser до сайтів: на інших сайтах реклама не блокуватиметься'; }
    }
    setTimeout(function () { showStatus(false); }, 3000);
    setTimeout(function () { showStatus(true); }, 12000);
    mk('div', 'hint', startEl).textContent = 'OK — відкрити · Жовта — прибрати з улюблених · на будь-якому сайті: ▲ угорі сторінки або Червона — меню, канали ± — гортати';
    startOn = true;
    focusStart(0);
  }
  function focusStart(i) {
    startAt = Math.max(0, Math.min(startItems.length - 1, i));
    startItems.forEach(function (e, j) { e.classList.toggle('f', j === startAt); });
  }
  function moveStart(dir) {
    var COLS = 6;
    if (startAt === 0) { if (dir === K.down && startItems.length > 1) focusStart(1); else if (dir === K.up) openBar(); return; }
    var i = startAt - 1;
    if (dir === K.left && i % COLS) focusStart(startAt - 1);
    else if (dir === K.right && i % COLS < COLS - 1) focusStart(startAt + 1);
    else if (dir === K.up) focusStart(i < COLS ? 0 : startAt - COLS);
    else if (dir === K.down && i + COLS < startItems.length - 1) focusStart(startAt + COLS);
  }
  function actStart() {
    var e = startItems[startAt];
    if (e._act === 'q') { openAddr(''); return; }
    location.href = e._fav.u;
  }
  function removeFav() {
    var e = startItems[startAt];
    if (!e || !e._fav) return;
    var favs = (load('hubb.fav', null) || DEFAULT_FAV.slice()).filter(function (x) { return x.u !== e._fav.u; });
    store('hubb.fav', favs);
    note('Прибрано: ' + (e._fav.t || hostOf(e._fav.u)));
    e.parentNode.removeChild(e);
    startItems.splice(startAt, 1);
    focusStart(Math.min(startAt, startItems.length - 1));
  }

  // =====================================================================================================
  // Keys
  // =====================================================================================================
  W.addEventListener('keydown', function (ev) {
    var k = ev.keyCode, a = D.activeElement;
    // typing in a field: the TV's keyboard and the field get every key, Back leaves the field
    if (typing || (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable) && a !== D.body)) {
      if (k === K.back || k === K.esc || k === K.imeCancel) {
        ev.preventDefault(); ev.stopPropagation();
        typing = false;
        if (addr && addr.className.indexOf('on') >= 0) closeAddr(); else try { a.blur(); } catch (e) {}
        placeRing(cur);
      }
      if ((k === K.ok || k === K.imeDone) && a && a.tagName === 'INPUT' && a !== addr) typing = false;   // submitted: back to the remote
      return;
    }
    var handled = true;
    if (k === K.chUp || k === K.pgUp || k === K.chDown || k === K.pgDown) {
      var dir = (k === K.chDown || k === K.pgDown) ? 1 : -1;
      if (TOP) { W.scrollBy(0, dir * vh() * 0.85); if (cur && !usable(cur)) setCur(firstInView(), false); else placeRing(cur); }
      else W.top.postMessage({hubb: 'scroll', dir: dir}, '*');
    }
    else if (k === K.playPause) media('toggle');
    else if (k === K.play) media('play');
    else if (k === K.pause) media('pause');
    else if (k === K.ff) media('ff');
    else if (k === K.rw) media('rw');
    else if (k === K.green) media('full');
    else if (k === K.red) { if (TOP) { if (barOpen) closeBar(); else openBar(); } else { cursorStop(); W.top.postMessage({hubb: 'bar'}, '*'); } }
    else if (k === K.blue) blueKey();
    else if (k === K.yellow) { if (startOn) removeFav(); else handled = false; }
    else if (barOpen) {
      if (k === K.left) focusBar(barAt - 1);
      else if (k === K.right) focusBar(barAt + 1);
      else if (k === K.ok) barAct();
      else if (k === K.down || k === K.back || k === K.esc) closeBar();
    }
    else if (startOn) {
      if (k === K.left || k === K.right || k === K.up || k === K.down) moveStart(k);
      else if (k === K.ok) actStart();
      else if (k === K.back || k === K.esc) {
        try { W.tizen.application.getCurrentApplication().exit(); }
        catch (e) { if (history.length > 1) history.back(); else note('Щоб повернутися в Hub, натисніть Home'); }
      }
      else handled = false;
    }
    else if (cursorOn) {
      if (k === K.left || k === K.right || k === K.up || k === K.down) cursorMove(k);
      else if (k === K.ok) cursorClick();
      else if (k === K.back || k === K.esc || k === K.bksp) {
        if (TOP) cursorBack(null);
        else if (D.fullscreenElement || D.webkitFullscreenElement) media('full');
        else { cursorStop(); W.parent.postMessage({hubb: 'cur-out', x: cx, y: cy, back: true}, '*'); }
      }
      else handled = false;
    }
    else if (delegated && (k === K.left || k === K.right || k === K.up || k === K.down || k === K.ok)) {
      // the frame that had the cursor lost the keys (it reloaded, say): the cursor comes back here
      try { delegated.contentWindow.postMessage({hubb: 'cur-stop'}, '*'); } catch (e) {}
      cursorStart(cx, cy, true);
    }
    else if (cur && cur.tagName === 'VIDEO' && (k === K.left || k === K.right)) seek(cur, k === K.right ? 10 : -10);
    else if (k === K.left || k === K.right || k === K.up || k === K.down) step(k);
    else if (k === K.ok) { if (cur && D.contains(cur)) press(cur); else setCur(firstInView(), false); }
    else if (k === K.back || k === K.esc || (k === K.bksp && !typing)) {
      if (!TOP) { W.parent.postMessage({hubb: 'leave'}, '*'); placeRing(null); }
      else if (D.fullscreenElement || D.webkitFullscreenElement) media('full');
      else goBack();
    }
    else handled = false;
    if (handled) { ev.preventDefault(); ev.stopPropagation(); }
  }, true);

  // =====================================================================================================
  // Start
  // =====================================================================================================
  function ready() {
    build();
    var metas = D.querySelectorAll('meta[name]');
    for (var i = 0; i < metas.length; i++) fixViewport(metas[i]);
    loadZoom();
    applyZoom();
    if (TOP && isStart()) buildStart();
    else if (TOP && prefs.cursor) cursorStart(W.innerWidth / 2, vh() / 2, true);
    sweep();
    setTimeout(sweep, 1500);
    setTimeout(sweep, 4000);
    setTimeout(sweep, 9000);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready); else ready();
})();
