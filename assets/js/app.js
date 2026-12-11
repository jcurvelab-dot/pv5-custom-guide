/* PV5 개조 업체 안내 — 데이터(data/*.json)를 읽어 화면을 그립니다. 업체 추가·수정은 JSON만 고치면 됩니다. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var telHref = function (t) { var m = String(t).match(/\d[\d-]*\d/); return 'tel:' + (m ? m[0].replace(/-/g, '') : ''); };
  var fmtDate = function (iso) { var p = iso.split('-'); return p[0] + '년 ' + Number(p[1]) + '월 ' + Number(p[2]) + '일'; };

  Promise.all(['data/site.json', 'data/categories.json', 'data/companies.json'].map(function (u) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); });
  })).then(function (d) { init(d[0], d[1], d[2]); }).catch(function (e) {
    document.body.insertAdjacentHTML('beforeend', '<p style="padding:90px 20px;text-align:center">데이터를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</p>');
    console.error(e);
  });

  function init(site, cats, companies) {
    var catById = {}; cats.forEach(function (c) { catById[c.id] = c; });
    var official = companies.filter(function (c) { return c.official_partner; });
    var regular = companies.filter(function (c) { return !c.official_partner; });
    var latest = companies.map(function (c) { return c.updated; }).sort().pop();
    var sidosAll = {}; companies.forEach(function (c) { [c.region_sido].concat(c.sido_also || []).forEach(function (s) { sidosAll[s] = 1; }); });
    var state = { cat: 'all', sido: 'all', q: '', metro: false };
    var modelKeys = Object.keys(site.models);

    window.PV5 = { site: site, cats: cats, companies: companies };

    /* texts */
    document.title = site.title + ' | ' + site.counsel.dealer + ' ' + site.counsel.name + ' ' + site.counsel.role;
    $('#heroSub').textContent = site.description;
    $('#doorNote').textContent = site.door_note;
    var S = site.sections;
    $('#catTitle').textContent = S.categories.title; $('#catSub').textContent = S.categories.sub;
    $('#offTitle').textContent = S.official.title; $('#offSub').textContent = site.official_note || S.official.sub;
    $('#findTitle').textContent = S.find.title; $('#findSub').textContent = S.find.sub;
    $('#regTitle').textContent = S.regions.title; $('#regSub').textContent = S.regions.sub;
    $('#disclaimer').textContent = site.disclaimer;
    $('#updated').textContent = '마지막 업데이트 ' + fmtDate(latest);
    $('#countAll').textContent = '등록 업체 ' + companies.length + '곳';
    $('#photoNote').textContent = site.photo_note;
    var cn = site.counsel;
    $('#cDealer').textContent = cn.dealer; $('#cName').textContent = cn.name + ' ' + cn.role;
    $('#cText').textContent = cn.text;
    var tel = 'tel:' + cn.tel.replace(/-/g, '');
    $('#cTel').href = tel; $('#cTel').textContent = '☎ ' + cn.tel + ' 전화하기';
    $('#fab').href = tel; $('#fab small') && ($('#fab small').textContent = cn.tel);
    $('#sign').innerHTML = esc(cn.dealer) + ' · ' + esc(cn.name) + ' ' + esc(cn.role) + ' · <a href="' + tel + '">' + esc(cn.tel) + '</a>';

    /* hero stats */
    var usedCats = cats.filter(function (c) { return companies.some(function (x) { return x.categories.indexOf(c.id) > -1; }); });
    $('#heroStats').innerHTML =
      '<li><b>' + companies.length + '곳</b>등록 업체</li><li><b>' + usedCats.length + '가지</b>개조 종류</li><li><b>' + Object.keys(sidosAll).length + '곳</b>시·도</li>';

    /* hero: toggle + cars */
    var tg = $('#modelToggle');
    tg.innerHTML = '<span class="pill"></span>' + modelKeys.map(function (k, i) {
      return '<button type="button" role="tab" data-model="' + k + '" data-label="' + esc(site.models[k].label) + '" aria-selected="' + (i === 0) + '">' + esc(site.models[k].label) + '</button>';
    }).join('');
    var holder = $('#holder');
    holder.innerHTML = modelKeys.map(function (k) { return carHtml(k, site.models[k]); }).join('');
    function carHtml(k, m) {
      var g = m.geo, pct = function (v, t) { return (v / t * 100).toFixed(3) + '%'; };
      var box = function (o, extra) { return 'left:' + pct(o.x, g.w) + ';top:' + pct(o.y, g.h) + ';width:' + pct(o.w, g.w) + ';height:' + pct(o.h, g.h) + ';' + (extra || ''); };
      var lamp = function (cls, o) { return '<i class="lamp ' + cls + '" style="left:' + pct(o.x, g.w) + ';top:' + pct(o.y, g.h) + ';width:' + pct(o.w, g.w) + ';height:' + pct(o.h, g.h) + ';' + (o.rot ? '--rot:' + o.rot + 'deg;' : '') + '"></i>'; };
      return '<div class="car" data-model="' + k + '" style="--ar:' + g.w + '/' + g.h + '">' +
        '<div class="art">' +
        '<img class="body" src="' + m.img + '" alt="기아 PV5 ' + esc(m.label) + ' 측면 (기아 공식 이미지)" width="' + g.w + '" height="' + g.h + '" decoding="async">' +
        '<img class="lit" src="' + m.img + '" alt="" aria-hidden="true" loading="lazy">' +
        lamp('beam', g.beam) + lamp('head', g.head) +
        '<div class="opening" style="' + box(g.door, '-webkit-mask-image:url(' + m.door + ');mask-image:url(' + m.door + ');') + '"></div>' +
        '<img class="door" src="' + m.door + '" alt="" aria-hidden="true" style="' + box(g.door) + '">' +
        lamp('tail', g.tail) + lamp('turn front', g.front_turn) + lamp('turn rear', g.rear_turn) +
        '</div></div>';
    }
    var current = modelKeys[0];
    function setModel(k) {
      if (k === current && holder.querySelector('.is-active')) return;
      var idx = modelKeys.indexOf(k);
      holder.querySelectorAll('.car').forEach(function (el) {
        var i = modelKeys.indexOf(el.dataset.model);
        el.classList.toggle('is-active', i === idx);
        el.classList.toggle('is-left', i < idx);
        el.classList.toggle('is-right', i > idx);
      });
      tg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.model === k)); });
      var m = site.models[k];
      $('#modelLine').innerHTML = '<b>' + esc(m.label) + '</b> → ' + esc(m.line);
      current = k; movePill();
      window.dispatchEvent(new CustomEvent('pv5:model', { detail: k }));
    }
    function movePill() {
      var b = tg.querySelector('[aria-selected=true]'), pill = tg.querySelector('.pill');
      if (!b) return; pill.style.width = b.offsetWidth + 'px'; pill.style.transform = 'translateX(' + (b.offsetLeft - 5) + 'px)';
    }
    tg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setModel(b.dataset.model); });
    window.addEventListener('resize', movePill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);
    current = null; setModel(modelKeys[0]);

    /* interior cards (hero stage 3) */
    $('#interior').innerHTML = site.interior.map(function (it) {
      return '<a href="#find" data-cat="' + it.cat + '"><img src="' + it.img + '" alt="' + esc(it.alt) + '" loading="lazy" decoding="async"><span>' + esc(it.title) + '</span></a>';
    }).join('');
    $('#interior').addEventListener('click', function (e) { var a = e.target.closest('a[data-cat]'); if (a) { setCat(a.dataset.cat, false); } });

    /* categories overview */
    $('#catGrid').innerHTML = usedCats.map(function (c, i) {
      var n = companies.filter(function (x) { return x.categories.indexOf(c.id) > -1; }).length;
      return '<button type="button" class="cat reveal" style="--i:' + (i % 6) + '" data-cat="' + c.id + '"><span class="emo">' + c.emoji + '</span><h3>' + esc(c.name) + '</h3><p>' + esc(c.desc) + '</p><div class="cnt"><b>' + n + '</b> 곳</div></button>';
    }).join('');
    $('#catGrid').addEventListener('click', function (e) { var b = e.target.closest('.cat'); if (b) setCat(b.dataset.cat, true); });

    /* card html */
    function cardHtml(c, i) {
      var tags = c.categories.map(function (id) { return '<span class="tag">' + esc(catById[id] ? catById[id].name : id) + '</span>'; }).join('');
      var ph = c.photo ? '<div class="ph"><img src="' + esc(c.photo) + '" alt="' + esc(c.name) + ' PV5 작업 사진" loading="lazy" decoding="async"><span class="cr">사진: ' + esc(c.photo_credit) + '</span></div>' : '<div class="ph none" aria-hidden="true">' + esc((catById[c.categories[0]] || {}).emoji || '🚐') + '</div>';
      var price = c.price_public ? '<div class="price"><b>가격</b> ' + esc(c.price_public) + '<small>' + esc(c.price_note ? c.price_note + ' · ' : '') + esc(site.price_label) + '</small></div>' : '<div class="price"><b>가격</b> ' + esc(site.price_none) + '</div>';
      var acts = c.tel.map(function (t) { return '<a class="btn-tel" href="' + telHref(t) + '" aria-label="' + esc(c.name) + ' 전화 ' + esc(t) + '">☎ ' + esc(t) + '</a>'; }).join('') +
        c.links.map(function (l) { return '<a class="btn-link" href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>'; }).join('') +
        (c.contact_note ? '<span class="note">' + esc(c.contact_note) + '</span>' : '');
      return '<article class="card reveal' + (c.official_partner ? ' official' : '') + '" style="--i:' + (i % 6) + '" data-id="' + c.id + '" tabindex="0">' + ph +
        '<div class="body">' + (c.official_partner ? '<span class="badge-official">기아 공식</span>' : '') + '<h3>' + esc(c.name) + '</h3><div class="loc">📍 ' + esc(c.region_detail) + '</div><div class="tags">' + tags + '</div>' +
        '<p class="work">' + esc(c.work) + '</p>' + price + '<div class="actions">' + acts + '</div></div></article>';
    }
    function bindCards(root) {
      root.querySelectorAll('.reveal').forEach(function (el) { window.PV5fx && window.PV5fx.observe(el); });
    }
    $('#officialGrid').innerHTML = official.map(cardHtml).join(''); bindCards($('#officialGrid'));

    /* finder */
    var chipsEl = $('#chips');
    function chipsHtml() {
      var all = '<button type="button" class="chip" data-cat="all" aria-pressed="' + (state.cat === 'all') + '">전체<small>' + regular.length + '</small></button>';
      return all + usedCats.map(function (c) {
        var n = regular.filter(function (x) { return x.categories.indexOf(c.id) > -1; }).length;
        return n ? '<button type="button" class="chip" data-cat="' + c.id + '" aria-pressed="' + (state.cat === c.id) + '">' + esc(c.name) + '<small>' + n + '</small></button>' : '';
      }).join('');
    }
    chipsEl.addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) { state.cat = b.dataset.cat; renderFind(); } });
    var sidoEl = $('#sido');
    var sidoCount = {}; regular.forEach(function (c) { [c.region_sido].concat(c.sido_also || []).forEach(function (s) { sidoCount[s] = (sidoCount[s] || 0) + 1; }); });
    sidoEl.innerHTML = '<option value="all">전체 지역</option>' + site.sidos.filter(function (s) { return sidoCount[s]; }).map(function (s) { return '<option value="' + s + '">' + s + ' (' + sidoCount[s] + ')</option>'; }).join('');
    sidoEl.addEventListener('change', function () { state.sido = sidoEl.value; renderFind(); });
    $('#q').addEventListener('input', function (e) { state.q = e.target.value.trim().toLowerCase(); renderFind(); });
    $('#metro').addEventListener('change', function (e) { state.metro = e.target.checked; renderFind(); });
    $('#reset').addEventListener('click', function () { state = { cat: 'all', sido: 'all', q: '', metro: false }; sidoEl.value = 'all'; $('#q').value = ''; $('#metro').checked = false; renderFind(); });

    function match(c) {
      var sidos = [c.region_sido].concat(c.sido_also || []);
      if (state.cat !== 'all' && c.categories.indexOf(state.cat) < 0) return false;
      if (state.sido !== 'all' && sidos.indexOf(state.sido) < 0) return false;
      if (state.metro && !sidos.some(function (s) { return site.metro.indexOf(s) > -1; })) return false;
      if (state.q) {
        var hay = (c.name + ' ' + c.region_detail + ' ' + c.work + ' ' + c.categories.map(function (id) { return catById[id] ? catById[id].name : ''; }).join(' ')).toLowerCase();
        if (hay.indexOf(state.q) < 0) return false;
      }
      return true;
    }
    function renderFind() {
      chipsEl.innerHTML = chipsHtml();
      var list = regular.filter(match);
      $('#grid').innerHTML = list.map(cardHtml).join(''); bindCards($('#grid'));
      $('#empty').hidden = list.length > 0;
      $('#result').textContent = '검색 결과 ' + list.length + '곳' + (state.cat !== 'all' ? ' · ' + catById[state.cat].name : '') + (state.sido !== 'all' ? ' · ' + state.sido : '') + (state.metro ? ' · 수도권' : '');
    }
    function setCat(id, scroll) {
      state = { cat: id, sido: 'all', q: '', metro: false }; sidoEl.value = 'all'; $('#q').value = ''; $('#metro').checked = false; renderFind();
      if (scroll) document.getElementById('find').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }
    renderFind();

    /* regions */
    var order = site.sidos.filter(function (s) { return sidosAll[s]; });
    $('#regionList').innerHTML = order.map(function (s, i) {
      var items = companies.filter(function (c) { return [c.region_sido].concat(c.sido_also || []).indexOf(s) > -1; });
      var lis = items.map(function (c) {
        var t = c.tel[0] ? '<a href="' + telHref(c.tel[0]) + '">☎ ' + esc(c.tel[0]) + '</a>' : '<span>' + esc(c.contact_note || '홈페이지 참고') + '</span>';
        return '<li><span>' + esc(c.name) + '<em>' + esc(c.region_detail) + '</em></span>' + t + '</li>';
      }).join('');
      return '<details class="reg reveal" style="--i:' + (i % 6) + '"' + (i < 2 ? ' open' : '') + '><summary>' + esc(s) + ' <span class="n">' + items.length + '곳</span></summary><ul>' + lis + '</ul></details>';
    }).join('');
    $('#regionList').querySelectorAll('.reveal').forEach(function (el) { window.PV5fx && window.PV5fx.observe(el); });

    /* detail dialog */
    var dlg = $('#detail');
    function openDetail(id) {
      var c = companies.filter(function (x) { return String(x.id) === String(id); })[0]; if (!c) return;
      var tags = c.categories.map(function (k) { return '<span class="tag">' + esc(catById[k] ? catById[k].name : k) + '</span>'; }).join('');
      dlg.innerHTML = '<button class="x" type="button" aria-label="닫기">✕</button>' +
        (c.photo ? '<div class="dph"><img src="' + esc(c.photo) + '" alt="' + esc(c.name) + ' PV5 작업 사진"></div>' : '') +
        '<div class="db"><h3>' + esc(c.name) + '</h3><div class="loc">📍 ' + esc(c.region_detail) + '</div><div class="tags">' + tags + '</div>' +
        '<p class="work-full">' + esc(c.work) + '</p>' +
        (c.price_public ? '<div class="price"><b>가격</b> ' + esc(c.price_public) + '<small>' + esc(site.price_label) + '</small></div>' : '<div class="price"><b>가격</b> ' + esc(site.price_none) + '</div>') +
        '<div class="actions">' + c.tel.map(function (t) { return '<a class="btn-tel" href="' + telHref(t) + '">☎ ' + esc(t) + '</a>'; }).join('') +
        c.links.map(function (l) { return '<a class="btn-link" href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + '</a>'; }).join('') +
        (c.contact_note ? '<span class="note">' + esc(c.contact_note) + '</span>' : '') + '</div>' +
        (c.photo ? '<small style="color:#7A8594">사진: ' + esc(c.photo_credit) + '</small>' : '') + '<small style="color:#7A8594">' + esc(site.disclaimer) + '</small></div>';
      dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest('dialog .x')) { dlg.close(); return; }
      if (e.target === dlg) { dlg.close(); return; }
      if (e.target.closest('a')) return;
      var card = e.target.closest('.card[data-id]'); if (card) openDetail(card.dataset.id);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var card = e.target.closest && e.target.closest('.card[data-id]'); if (card && e.target === card) openDetail(card.dataset.id); } });

    window.dispatchEvent(new CustomEvent('pv5:ready'));
  }
})();
