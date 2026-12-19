/* Alfredo Brocal Serrano · portfolio
   Content is complete without JS; this file adds the language switch,
   the CO2 story, the plotter wipe and the section highlight. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var LANG_KEY = 'abs-lang';

  /* ---------------- Language ---------------- */
  var META = {
    es: {
      title: 'Alfredo Brocal Serrano · Data Science',
      desc: 'Estudiante del Máster en Data Science (UCM) que busca prácticas. Elche · Alicante · Murcia · Madrid · remoto. Cinco proyectos con datos reales: turismo en la Costa Blanca, alquiler frente a sueldos, CO₂, un asistente RAG y Google Play.'
    },
    en: {
      title: 'Alfredo Brocal Serrano · Data Science',
      desc: 'MSc Data Science student at UCM looking for an internship. Elche · Alicante · Murcia · Madrid · remote. Five projects with real data: Costa Blanca tourism, rent versus salaries, CO₂, a RAG assistant and Google Play.'
    }
  };
  var lang = 'es';

  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* private mode */ } }
  function recall(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  function initialLang() {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'es' || q === 'en') return q;
    var saved = recall(LANG_KEY);
    if (saved === 'es' || saved === 'en') return saved;
    var nav = (navigator.language || 'es').toLowerCase();
    return nav.indexOf('es') === 0 ? 'es' : 'en';
  }

  // Each translatable node keeps its Spanish original the first time it is switched.
  function swap(el, attr, enVal, toHTML) {
    var key = 'es' + attr.replace(/-/g, '');
    if (!(key in el.dataset)) {
      el.dataset[key] = attr === 'Text' ? (toHTML ? el.innerHTML : el.textContent)
        : (el.getAttribute(attr) || '');
    }
    var val = lang === 'en' ? enVal : el.dataset[key];
    if (attr === 'Text') {
      if (toHTML) el.innerHTML = val; else el.textContent = val;
    } else {
      el.setAttribute(attr, val);
    }
  }

  function applyLang() {
    document.querySelectorAll('[data-en]').forEach(function (el) { swap(el, 'Text', el.getAttribute('data-en'), false); });
    document.querySelectorAll('[data-en-html]').forEach(function (el) { swap(el, 'Text', el.getAttribute('data-en-html'), true); });
    document.querySelectorAll('[data-en-alt]').forEach(function (el) { swap(el, 'alt', el.getAttribute('data-en-alt')); });
    document.querySelectorAll('[data-en-aria-label]').forEach(function (el) { swap(el, 'aria-label', el.getAttribute('data-en-aria-label')); });
    root.lang = lang;
    document.title = META[lang].title;
    var d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute('content', META[lang].desc);
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    });
    if (story) story.draw();
    window.dispatchEvent(new Event('resize'));
  }

  function initLang() {
    lang = initialLang();
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.lang === lang) return;
        lang = b.dataset.lang;
        store(LANG_KEY, lang);
        applyLang();
      });
    });
    if (lang !== 'es') applyLang();
  }

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'es' ? '.' : ','); }

  /* ---------------- Plotter wipe ---------------- */
  function initWipe() {
    if (reduceMotion.matches || !('IntersectionObserver' in window)) return;
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-wipe]'));
    var vh = window.innerHeight;
    els.forEach(function (el) {
      // only hide what is below the fold, so nothing visible ever blinks out
      if (el.getBoundingClientRect().top > vh * 0.9) el.classList.add('is-pending');
    });
    // A clipped <g> has zero visible area, so IntersectionObserver never reports it;
    // watch its <svg> instead and draw the group when that comes into view.
    var watched = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var el = watched.get(en.target);
          el.classList.add('is-drawn');
          el.classList.remove('is-pending');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    els.forEach(function (el) {
      if (!el.classList.contains('is-pending')) return;
      var target = el.ownerSVGElement || el;
      watched.set(target, el);
      io.observe(target);
    });
  }

  /* ---------------- Current section in nav ---------------- */
  function initSpy() {
    if (!('IntersectionObserver' in window)) return;
    var links = {};
    document.querySelectorAll('.nav__links a').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var ids = Object.keys(links);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = links[en.target.id];
        if (!a) return;
        if (en.isIntersecting) {
          ids.forEach(function (id) { links[id].removeAttribute('aria-current'); });
          a.setAttribute('aria-current', 'true');
        } else if (a.getAttribute('aria-current')) {
          a.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ids.forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ---------------- Plates hold as one sheet ---------------- */
  // On wide screens the shorter column of each plate stays pinned while the longer one scrolls.
  function initPlates() {
    var wide = window.matchMedia('(min-width: 1101px)');
    function layout() {
      var nav = document.querySelector('.nav');
      var room = window.innerHeight - (nav ? nav.offsetHeight : 56) - 24;
      document.querySelectorAll('.plate').forEach(function (p) {
        var a = p.querySelector('.plate__body'), b = p.querySelector('.plate__figs');
        if (!a || !b) return;
        p.querySelectorAll('.is-sticky').forEach(function (el) { el.classList.remove('is-sticky'); });
        if (!wide.matches || Math.abs(a.offsetHeight - b.offsetHeight) < 120) return;
        var short = a.offsetHeight < b.offsetHeight ? a : b;
        if (short.offsetHeight <= room) short.classList.add('is-sticky');
      });
    }
    layout();
    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
  }

  /* ---------------- CO2 story told with scroll ---------------- */
  // Each step owns one year. The chart moves to that year only when its step
  // reaches the reading line, so the text and the counter always agree.
  function initStory() {
    var box = document.getElementById('co2-story');
    var dataEl = document.getElementById('fig1-data');
    if (!box || !dataEl) return;
    var data = JSON.parse(dataEl.textContent);
    var svg = document.getElementById('st-chart');
    var yrEl = document.getElementById('st-yr');
    var valsEl = document.getElementById('st-vals');
    var steps = Array.prototype.slice.call(box.querySelectorAll('.story__steps li'));
    var n = data.y.length, y0 = data.y[0];
    var coal = data.v.map(function (r) { return r[0]; });
    var oil = data.v.map(function (r) { return r[1]; });
    var tot = data.t;
    var cur = 0, target = 0, raf = 0;
    var NS = 'http://www.w3.org/2000/svg';
    var L = { es: ['Total', 'Carbón', 'Petróleo'], en: ['Total', 'Coal', 'Oil'] };

    function draw() {
      var W = svg.clientWidth, H = svg.clientHeight;
      if (!W || !H) return;
      var k = Math.round(cur);
      var padR = W < 520 ? 66 : 86, padB = 22, padT = 8;
      var pw = W - padR, ph = H - padB - padT, max = 40000;
      function X(i) { return i / (n - 1) * pw; }
      function Y(v) { return padT + ph - v / max * ph; }
      function path(arr, upto) {
        var d = '';
        for (var i = 0; i <= upto; i++) d += (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(arr[i]).toFixed(1);
        return d;
      }
      var h = '';
      [10000, 20000, 30000, 40000].forEach(function (g) {
        h += '<line x1="0" x2="' + pw + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="#111" stroke-width="0.6" opacity="0.3"/>' +
          '<text class="t-dim" x="2" y="' + (Y(g) - 5) + '">' + g / 1000 + ' Gt</text>';
      });
      [1900, 1950, 2000].forEach(function (yr) {
        h += '<text x="' + X(yr - y0) + '" y="' + (H - 4) + '" text-anchor="' + (yr === 1900 ? 'start' : 'middle') + '">' + yr + '</text>';
      });
      // whole series, faint, so the reader sees where it is going
      h += '<path d="' + path(tot, n - 1) + '" fill="none" stroke="#c9c9c4" stroke-width="2"/>';
      h += '<path d="' + path(tot, k) + 'L' + X(k).toFixed(1) + ',' + Y(0) + 'L0,' + Y(0) + 'Z" fill="#111" opacity="0.08"/>';
      h += '<path d="' + path(coal, k) + '" fill="none" stroke="#111" stroke-width="2" stroke-dasharray="5 3"/>';
      h += '<path d="' + path(oil, k) + '" fill="none" stroke="#d0201a" stroke-width="2.4"/>';
      h += '<path d="' + path(tot, k) + '" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round"/>';
      h += '<line x1="0" x2="' + pw + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="#111" stroke-width="2"/>';
      h += '<line x1="' + X(k) + '" x2="' + X(k) + '" y1="' + padT + '" y2="' + Y(0) + '" stroke="#111" stroke-width="1" stroke-dasharray="3 3"/>';
      // labels sit on the lines at the current year, pushed apart so they never collide
      var labs = [[Y(tot[k]), L[lang][0], ''], [Y(coal[k]), L[lang][1], ''], [Y(oil[k]), L[lang][2], 't-red']]
        .sort(function (a, b) { return a[0] - b[0]; });
      for (var i = 1; i < labs.length; i++) if (labs[i][0] - labs[i - 1][0] < 17) labs[i][0] = labs[i - 1][0] + 17;
      var lx = Math.min(X(k) + 8, pw + 6);
      labs.forEach(function (l) { h += '<text class="t-m ' + l[2] + '" x="' + lx + '" y="' + (l[0] + 5) + '">' + l[1] + '</text>'; });
      h += '<circle cx="' + X(k) + '" cy="' + Y(tot[k]) + '" r="5" fill="#f4f4f1" stroke="#111" stroke-width="2.5"/>';
      svg.innerHTML = h;
      yrEl.textContent = data.y[k];
      var f = function (v) { return fmt(Math.round(v)) + ' Mt'; };
      valsEl.innerHTML = '<span><b>' + f(tot[k]) + '</b> ' + (lang === 'es' ? 'en total' : 'total') + '</span>' +
        '<span>' + L[lang][1] + ' ' + f(coal[k]) + '</span><span class="r">' + L[lang][2] + ' ' + f(oil[k]) + '</span>';
    }

    function tick() {
      raf = 0;
      var d = target - cur;
      if (reduceMotion.matches || Math.abs(d) < 0.5) cur = target;
      else cur += d * 0.14;
      draw();
      if (cur !== target) raf = requestAnimationFrame(tick);
    }
    function go(i) {
      target = i;
      if (!raf) raf = requestAnimationFrame(tick);
    }
    function onScroll() {
      var line = window.innerHeight * (window.innerWidth < 1200 ? 0.86 : 0.6);
      var active = 0;
      steps.forEach(function (s, i) { if (s.querySelector('.story__y').getBoundingClientRect().top < line) active = i; });
      steps.forEach(function (s, i) { s.classList.toggle('is-on', i === active); });
      go(+steps[active].dataset.year - y0);
    }
    story = { draw: draw };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', draw);
    if ('ResizeObserver' in window) new ResizeObserver(draw).observe(svg);
    onScroll();
    cur = target; draw();
  }
  var story = null;

  /* ---------------- Project index ---------------- */
  function initIndex() {
    var nav = document.getElementById('pj-index');
    if (!nav) return;
    var links = Array.prototype.slice.call(nav.querySelectorAll('a'));
    var plates = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
    var list = nav.querySelector('ol');
    var last = -1;
    function update() {
      var line = window.innerHeight * 0.35;
      var active = -1;
      plates.forEach(function (p, i) {
        var r = p.getBoundingClientRect();
        var prog = Math.max(0, Math.min(1, (line - r.top) / r.height));
        links[i].style.setProperty('--p', prog.toFixed(3));
        if (r.top < line && r.bottom > line) active = i;
      });
      if (active === last) return;
      last = active;
      links.forEach(function (a, i) {
        if (i === active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      // on the horizontal bar, keep the active project in view
      if (active > -1 && list.scrollWidth > list.clientWidth) {
        var a = links[active];
        list.scrollTo({ left: a.parentNode.offsetLeft - 16, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      }
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------------- How I work: cards settle as the next one arrives ---------------- */
  function initMethod() {
    if (reduceMotion.matches) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll('.method__card'));
    function update() {
      cards.forEach(function (c, i) {
        var next = cards[i + 1];
        if (!next) return;
        var r = next.getBoundingClientRect();
        var p = Math.max(0, Math.min(1, 1 - (r.top - 120) / window.innerHeight));
        c.style.transform = 'scale(' + (1 - p * 0.05).toFixed(4) + ')';
      });
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  function boot() {
    [initStory, initLang, initWipe, initSpy, initPlates, initIndex, initMethod].forEach(function (fn) {
      try { fn(); } catch (err) { if (window.console) console.warn('[portfolio]', fn.name, err); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
