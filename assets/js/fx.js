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

  /* ---------- hero story ---------- */
  var hero = $('#hero'), stage = $('#stage'), rig = $('#rig'), interior = $('#interior'), cap = $('#storyCap');
  var story = [], capIdx = -1;
  var pointer = { x: 0, y: 0, inside: false, nx: 0, ny: 0 };
  var tilt = { x: 0, y: 0 };
  var lastScroll = -1e9, hazardOn = false, heroVisible = true, litDone = false, running = false;

  window.addEventListener('pv5:ready', function () { story = window.PV5.site.story || []; setCap(0); update(); });
  function setCap(i) {
    if (i === capIdx || !story[i]) return; capIdx = i;
    cap.querySelector('.cap-tag').textContent = story[i].tag;
    cap.querySelector('.cap-title').textContent = story[i].title;
    cap.querySelector('.cap-text').textContent = story[i].text;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      heroVisible = es[0].isIntersecting;
      if (heroVisible) { hero.classList.add('lit'); litDone = true; kick(); }
    }, { threshold: 0.05 }).observe(hero);
  } else { hero.classList.add('lit'); }

  function progress() {
    var r = hero.getBoundingClientRect(), total = hero.offsetHeight - window.innerHeight;
    return total > 0 ? clamp(-r.top / total, 0, 1) : 0;
  }
  var P = 0;
  function update() {
    if (reduced) { hero.classList.add('lit'); hero.style.setProperty('--door', 0); hero.style.setProperty('--ip', 1); interior.classList.add('on'); setCap(0); return; }
    P = progress();
    var door = ease(clamp((P - 0.26) / 0.40, 0, 1));
    var ip = ease(clamp((P - 0.66) / 0.22, 0, 1));
    hero.style.setProperty('--door', door.toFixed(4));
    hero.style.setProperty('--ip', ip.toFixed(4));
    interior.style.pointerEvents = ip > 0.5 ? 'auto' : 'none';
    setCap(P < 0.26 ? 0 : P < 0.66 ? 1 : 2);
  }
  function onScroll() { lastScroll = performance.now(); kick(); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', kick);

  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }
  function loop(now) {
    update();
    var scrolling = now - lastScroll < 900;
    var haz = !reduced && heroVisible && scrolling && P < 0.995;
    if (haz !== hazardOn) { hazardOn = haz; hero.classList.toggle('hazard', haz); }
    if (!reduced && fine && heroVisible) {
      var tx = pointer.inside ? pointer.nx : 0, ty = pointer.inside ? pointer.ny : 0;
      tilt.x = lerp(tilt.x, ty * -5, 0.08); tilt.y = lerp(tilt.y, tx * 9, 0.08);
    } else { tilt.x = lerp(tilt.x, 0, 0.1); tilt.y = lerp(tilt.y, 0, 0.1); }
    var scrollRy = reduced ? 0 : lerp(-9, 7, P);
    rig.style.setProperty('--rx', tilt.x.toFixed(2) + 'deg');
    rig.style.setProperty('--ry', (tilt.y + scrollRy).toFixed(2) + 'deg');
    var more = scrolling || Math.abs(tilt.x - (pointer.inside ? pointer.ny * -5 : 0)) > 0.05 || Math.abs(tilt.y - (pointer.inside ? pointer.nx * 9 : 0)) > 0.05;
    if (more && heroVisible) requestAnimationFrame(loop); else running = false;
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
      var art = stage.querySelector('.car.is-active .art');
      if (art) { var a = art.getBoundingClientRect(); art.style.setProperty('--px', ((e.clientX - a.left) / a.width * 100).toFixed(1) + '%'); art.style.setProperty('--py', ((e.clientY - a.top) / a.height * 100).toFixed(1) + '%'); }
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
