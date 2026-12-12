/* 연출: 스크롤 스토리(라이트·깜빡이·도어), 3D 틸트, 리빌, 커서. prefers-reduced-motion이면 정지 상태로 보여 줍니다. */
(function () {
  'use strict';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s) { return document.querySelector(s); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var ease = function (t) { return t * t * (3 - 2 * t); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  /* ---------- reveal ---------- */
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  function observe(el) { if (!io || reduced) { el.classList.add('in'); return; } io.observe(el); }
  window.PV5fx = { observe: observe };
  window.addEventListener('pv5:ready', function () { document.querySelectorAll('.reveal').forEach(observe); });
  document.querySelectorAll('.reveal').forEach(observe);

  /* ---------- hero story: 비스듬한 각도 → 정면 (공식 360° 프레임) ---------- */
  var hero = $('#hero'), stage = $('#stage'), scene = $('#scene'), interior = $('#interior'), cap = $('#storyCap');
  var story = [], capIdx = -1, fr = null, frameNow = -1, frameImgs = {}, passFrame, passLit, passRefl, carPass;
  var pointer = { inside: false, nx: 0, ny: 0 };
  var tilt = { x: 0, y: 0 };
  var lastScroll = -1e9, hazardOn = false, heroVisible = true, running = false, ready = false, frontOn = false;

  window.addEventListener('pv5:ready', function () {
    story = window.PV5.site.story || []; fr = window.PV5.site.models.passenger.frames;
    passFrame = $('#passFrame'); passLit = $('#passLit'); passRefl = $('#passRefl'); carPass = $('#carPass');
    // 프레임 미리 불러오기(정면까지 필요한 것 먼저)
    var order = [];
    for (var n = fr.from; n >= fr.to; n--) order.push(n);
    if (fine && !reduced) for (var m = fr.range[0]; m <= fr.range[1]; m++) if (order.indexOf(m) < 0) order.push(m);
    order.forEach(function (n, i) { setTimeout(function () { var im = new Image(); im.decoding = 'async'; im.onload = function () { if (ready) update(); }; im.src = window.PV5.frameSrc(n); frameImgs[n] = im; }, i * 25); });
    ready = true; setCap(0); update(); kick();
  });
  function setCap(i) {
    if (i === capIdx || !story[i]) return; capIdx = i;
    cap.querySelector('.cap-tag').textContent = story[i].tag;
    cap.querySelector('.cap-title').textContent = story[i].title;
    cap.querySelector('.cap-text').textContent = story[i].text;
  }
  function setFrame(n) {
    if (n === frameNow || !passFrame) return;
    var src = window.PV5.frameSrc(n), im = frameImgs[n];
    if (im && !(im.complete && im.naturalWidth)) return; // 아직 안 받은 프레임은 건너뜀(깜빡임 방지)
    frameNow = n; passFrame.src = src; passLit.src = src; passRefl.src = src;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      heroVisible = es[0].isIntersecting;
      if (heroVisible) { hero.classList.add('lit'); kick(); }
    }, { threshold: 0.02 }).observe(hero);
  } else { hero.classList.add('lit'); }

  function progress() {
    var r = hero.getBoundingClientRect(), total = hero.offsetHeight - window.innerHeight;
    return total > 0 ? clamp(-r.top / total, 0, 1) : 0;
  }
  var P = 0, E = 0;
  function apply(e, ip, extra) {
    // e: 0(비스듬) → 1(정면 완성)
    var st = hero.style;
    st.setProperty('--e', e.toFixed(4));
    st.setProperty('--ip', ip.toFixed(4));
    st.setProperty('--persp', lerp(900, 1500, e).toFixed(0) + 'px');
    st.setProperty('--ps', lerp(0.9, 1.22, e).toFixed(4));
    st.setProperty('--pz', lerp(-40, 150, e).toFixed(1) + 'px');
    st.setProperty('--px2', lerp(4, -10, e).toFixed(2) + '%');
    st.setProperty('--py2', lerp(0, 10, e).toFixed(1) + 'px');
    st.setProperty('--cx', lerp(0, -10, e).toFixed(2) + '%');
    st.setProperty('--cz', lerp(-120, -300, e).toFixed(1) + 'px');
    st.setProperty('--cs', lerp(1, 0.92, e).toFixed(4));
    st.setProperty('--gy', (e * 220).toFixed(1) + 'px');
    st.setProperty('--shw', lerp(1, 0.8, e).toFixed(3));
    var fl = clamp((e - 0.78) / 0.22, 0, 1);
    st.setProperty('--fl', fl.toFixed(3));
    var isFront = e > 0.9;
    if (isFront !== frontOn) { frontOn = isFront; carPass && carPass.classList.toggle('front', isFront); }
    if (fr) setFrame(Math.round(lerp(fr.from, fr.to, e) + (extra || 0)));
    interior.style.pointerEvents = ip > 0.5 ? 'auto' : 'none';
  }
  function update() {
    if (window.PV5GL) return;
    if (reduced) { hero.classList.add('lit'); apply(1, 1, 0); setCap(1); return; }
    P = progress();
    E = ease(clamp(P / 0.62, 0, 1));
    var ip = ease(clamp((P - 0.66) / 0.22, 0, 1));
    var extra = (fine && pointer.inside && E < 0.95) ? Math.round(-pointer.nx * 2) : 0;
    apply(E, ip, extra);
    setCap(P < 0.22 ? 0 : P < 0.64 ? 1 : 2);
  }
  function onScroll() { lastScroll = performance.now(); kick(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', kick);

  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }
  function loop(now) {
    if (ready) update();
    var scrolling = now - lastScroll < 900;
    var haz = !reduced && heroVisible && scrolling && P < 0.995;
    if (haz !== hazardOn) { hazardOn = haz; hero.classList.toggle('hazard', haz); }
    var tx = (!reduced && fine && pointer.inside) ? pointer.nx : 0, ty = (!reduced && fine && pointer.inside) ? pointer.ny : 0;
    var baseRx = reduced ? 6 : lerp(16, 5, E), baseRy = reduced ? 0 : lerp(-14, 0, E);
    tilt.x = lerp(tilt.x, ty * -4, 0.08); tilt.y = lerp(tilt.y, tx * 7, 0.08);
    scene.style.setProperty('--rx', (baseRx + tilt.x).toFixed(2) + 'deg');
    scene.style.setProperty('--ry', (baseRy + tilt.y).toFixed(2) + 'deg');
    var settling = Math.abs(tilt.x - ty * -4) > 0.05 || Math.abs(tilt.y - tx * 7) > 0.05;
    if ((scrolling || settling || !ready) && heroVisible) requestAnimationFrame(loop); else running = false;
  }
  update(); kick();

  /* ---------- pointer: stage parallax + spotlight ---------- */
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var r = stage.getBoundingClientRect();
    var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    pointer.inside = inside;
    pointer.nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    pointer.ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    stage.classList.toggle('spot', inside && fine && !reduced);
    if (inside) {
      stage.querySelectorAll('.car .art').forEach(function (art) {
        var a = art.getBoundingClientRect();
        art.style.setProperty('--mx', ((e.clientX - a.left) / a.width * 100).toFixed(1) + '%');
        art.style.setProperty('--my', ((e.clientY - a.top) / a.height * 100).toFixed(1) + '%');
      });
      kick();
    }
  }, { passive: true });
  document.addEventListener('pointerleave', function () { pointer.inside = false; stage.classList.remove('spot'); }, true);

  /* ---------- 3D tilt cards (mouse hover, touch press) ---------- */
  if (!reduced) {
    var tiltEl = null;
    var setTilt = function (el, e) {
      var r = el.getBoundingClientRect();
      var x = clamp((e.clientX - r.left) / r.width, 0, 1) - 0.5, y = clamp((e.clientY - r.top) / r.height, 0, 1) - 0.5;
      el.style.setProperty('--ty', (x * 12).toFixed(2) + 'deg'); el.style.setProperty('--tx', (-y * 10).toFixed(2) + 'deg');
      el.classList.add('tilting');
    };
    var clearTilt = function (el) { if (!el) return; el.style.setProperty('--tx', '0deg'); el.style.setProperty('--ty', '0deg'); el.classList.remove('tilting'); };
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var el = e.target.closest ? e.target.closest('.card,.cat') : null;
      if (el !== tiltEl) { clearTilt(tiltEl); tiltEl = el; }
      if (el) setTilt(el, e);
    }, { passive: true });
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      var el = e.target.closest('.card,.cat'); if (el) { tiltEl = el; setTilt(el, e); }
    }, { passive: true });
    ['pointerup', 'pointercancel'].forEach(function (t) { document.addEventListener(t, function (e) { if (e.pointerType === 'touch') { clearTilt(tiltEl); tiltEl = null; } }, { passive: true }); });
    document.addEventListener('mouseleave', function () { clearTilt(tiltEl); tiltEl = null; });
  }

  /* ---------- custom cursor (desktop only) ---------- */
  if (fine && !reduced) {
    var dot = $('#cDot'), ring = $('#cRing'), label = $('#cLabel');
    document.body.classList.add('has-cursor');
    var m = { x: -100, y: -100 }, rp = { x: -100, y: -100 }, started = false;
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      m.x = e.clientX; m.y = e.clientY;
      dot.style.transform = 'translate3d(' + m.x + 'px,' + m.y + 'px,0)';
      if (!started) { started = true; rp.x = m.x; rp.y = m.y; cursorLoop(); }
    }, { passive: true });
    var ringRaf = false;
    function cursorLoop() {
      rp.x = lerp(rp.x, m.x, 0.16); rp.y = lerp(rp.y, m.y, 0.16);
      ring.style.transform = 'translate3d(' + rp.x.toFixed(1) + 'px,' + rp.y.toFixed(1) + 'px,0)';
      if (Math.abs(rp.x - m.x) > 0.3 || Math.abs(rp.y - m.y) > 0.3) requestAnimationFrame(cursorLoop); else ringRaf = false;
      ringRaf = true;
    }
    window.addEventListener('pointermove', function () { if (!ringRaf) { ringRaf = true; requestAnimationFrame(cursorLoop); } }, { passive: true });
    document.addEventListener('mouseover', function (e) {
      var t = e.target; if (!t.closest) return;
      var txt = t.closest('input,select,textarea');
      ring.className = 'cursor-ring'; dot.classList.remove('hide'); label.textContent = '';
      if (txt) { ring.style.opacity = 0; dot.classList.add('hide'); return; }
      ring.style.opacity = '';
      var b;
      if ((b = t.closest('.toggle button'))) { ring.classList.add('big'); label.textContent = b.dataset.label; }
      else if (t.closest('a[href^="tel:"]')) { ring.classList.add('big'); label.textContent = '전화'; }
      else if (t.closest('.card')) { ring.classList.add('big'); label.textContent = '보기'; }
      else if (t.closest('.cat')) { ring.classList.add('big'); label.textContent = '선택'; }
      else if (t.closest('.interior a')) { ring.classList.add('big'); label.textContent = '보기'; }
      else if (t.closest('a,button,summary,.switch,.chip')) { ring.classList.add('big'); }
      else if (t.closest('#stage')) { ring.classList.add('car'); label.textContent = 'PV5'; dot.classList.add('hide'); }
    });
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = document.createElement('i'); r.className = 'spark'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r);
      for (var i = 0; i < 6; i++) {
        var s = document.createElement('i'); s.className = 'spark s'; var a = Math.PI * 2 * i / 6 + Math.random() * 0.6, d = 26 + Math.random() * 22;
        s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px');
        if (i % 2) s.style.background = '#1B75FF'; document.body.appendChild(s); setTimeout(function (n) { n.remove(); }.bind(null, s), 700);
      }
      setTimeout(function () { r.remove(); }, 700);
    });
    document.addEventListener('mouseleave', function () { ring.style.opacity = 0; dot.classList.add('hide'); });
    document.addEventListener('mouseenter', function () { ring.style.opacity = ''; dot.classList.remove('hide'); });
  }
})();
