/* Globo de la portada: emisiones de CO2 por país, 1900–2021.
   Cada punto de tierra pertenece a un país. El área roja de sus puntos reparte
   las toneladas que ese país emite en el año elegido.
   Datos en globe-data.js (window.GLOBE), generados por tools/build-globe.mjs. */
(function () {
  'use strict';

  var root = document.documentElement;
  var fig = document.getElementById('globo');
  var G = window.GLOBE;
  var serie = document.getElementById('fig1-data');
  if (!fig || !G || !serie) return;

  var world = JSON.parse(serie.textContent).t;      // total mundial por año (Mt)
  var cv = fig.querySelector('canvas');
  var ctx = cv.getContext('2d');
  var stage = fig.querySelector('.globe__stage');
  var tag = fig.querySelector('.globe__tag');
  var range = fig.querySelector('input[type="range"]');
  var play = fig.querySelector('.globe__play');
  var yrEl = fig.querySelector('.globe__yr');
  var totEl = fig.querySelector('.globe__tot');
  var area = fig.querySelector('.globe__area');
  var rows = Array.prototype.slice.call(fig.querySelectorAll('.globe__top button'));
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var LAST = world.length - 1;
  var TOUCH = 35;                                   // Mt por punto con las que los puntos se tocan
  var SPACING = Math.sqrt(4 * Math.PI / G.n);       // separación entre puntos, en radios de la esfera
  var RAD = Math.PI / 180;

  /* ---------- puntos ---------- */
  var GA = Math.PI * (3 - Math.sqrt(5));
  function fib(i) {
    var y = 1 - (i + 0.5) / G.n * 2, r = Math.sqrt(1 - y * y), l = GA * i;
    return [r * Math.sin(l), y, r * Math.cos(l)];   // longitud 0 mirando al frente
  }
  function undelta(a) { var s = 0; return a.map(function (d) { s += d; return s; }); }

  function fromLonLat(ll) {
    var lon = ll[0] * RAD, lat = ll[1] * RAD;
    return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  }
  var countries = G.c.map(function (c) {
    var pts = c[2].ll ? [fromLonLat(c[2].ll)] : undelta(c[2]).map(fib);
    var m = [0, 0, 0];
    pts.forEach(function (p) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; });
    var k = Math.hypot(m[0], m[1], m[2]) || 1;
    return { id: c[0], v: c[1], p: pts, c: [m[0] / k, m[1] / k, m[2] / k] };
  });
  var base = undelta(G.base).map(fib);

  /* ---------- estado ---------- */
  var year = reduce ? LAST : 0;
  var START = 2 * RAD, SWEEP = 66 * RAD, TILT = 26 * RAD;   // de Europa a Asia mientras pasan los años
  var yaw = reduce ? START + SWEEP : START, pitch = TILT;
  var vYaw = 0, vPitch = 0;
  var playing = !reduce, intro = !reduce, t0 = 0;
  var drag = null, hover = null, pinned = null, fly = null;
  var size = 0, R = 0, dpr = 1, dirty = true, visible = true, raf = 0, shown = -1;
  var col = {};
  var DRIFT = 0.05;                                 // rad/s
  var INTRO = 7000;                                 // ms para recorrer 1900–2021

  function readColors() {
    var s = getComputedStyle(fig);
    ['disc', 'land', 'em', 'sel'].forEach(function (k) { col[k] = s.getPropertyValue('--g-' + k).trim(); });
    dirty = true;
  }

  /* ---------- idioma ---------- */
  var SHORT = { es: { US: 'EE. UU.' }, en: { US: 'USA', GB: 'UK' } };
  var names = {};
  function lang() { return root.lang === 'en' ? 'en' : 'es'; }
  function name(id) {
    var l = lang();
    if (SHORT[l][id]) return SHORT[l][id];
    if (!names[l]) { try { names[l] = new Intl.DisplayNames([l], { type: 'region' }); } catch (e) { names[l] = { of: function (x) { return x; } }; } }
    return names[l].of(id);
  }
  function num(n) {
    if (n > 0 && n < 1) return '<1';
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang() === 'es' ? '.' : ',');
  }
  function ordinal(n) {
    if (lang() === 'es') return n + '.º';
    var t = n % 100;
    return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  }

  /* ---------- lectura: año, total y los cinco primeros ---------- */
  function ranking(y) { return countries.slice().sort(function (a, b) { return b.v[y] - a.v[y]; }); }
  var rank = [];
  function read(force) {
    var y = Math.round(year);
    if (y === shown && !force) return;
    shown = y;
    rank = ranking(y);
    yrEl.textContent = G.y0 + y;
    totEl.textContent = num(world[y]) + ' Mt';
    range.value = G.y0 + y;
    range.setAttribute('aria-valuetext', (G.y0 + y) + ': ' + num(world[y]) + ' Mt');
    area.style.clipPath = 'inset(0 ' + (100 - y / LAST * 100) + '% 0 0)';
    rows.forEach(function (b, i) {
      var c = rank[i];
      b.dataset.id = c.id;
      b.children[0].textContent = name(c.id);
      b.children[1].textContent = num(c.v[y]);
      b.setAttribute('aria-pressed', String(!!pinned && pinned.id === c.id));
    });
    label();
  }

  function label() {
    var c = hover || pinned;
    if (!c) { tag.hidden = true; return; }
    var y = Math.round(year), v = c.v[y];
    tag.hidden = false;
    tag.children[0].textContent = name(c.id);
    tag.children[1].textContent = v > 0
      ? num(v) + ' Mt · ' + (lang() === 'es' ? ordinal(rank.indexOf(c) + 1) + ' del mundo' : ordinal(rank.indexOf(c) + 1) + ' in the world')
      : (lang() === 'es' ? 'sin emisiones registradas' : 'no recorded emissions');
  }

  /* ---------- dibujo ---------- */
  function draw() {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var o = size / 2, cell = R * SPACING / 2, land = Math.max(0.75, cell * 0.3);
    var f = Math.floor(year), t = year - f, g = Math.min(LAST, f + 1);
    var active = hover || pinned;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath(); ctx.arc(o, o, R, 0, 6.2832); ctx.fillStyle = col.disc; ctx.fill();

    function pass(list, r, color) {
      ctx.beginPath();
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        var x = p[0] * cy - p[2] * sy, z = p[0] * sy + p[2] * cy;
        var y = p[1] * cp - z * sp; z = p[1] * sp + z * cp;
        if (z < 0.04) continue;
        var q = r * (0.42 + 0.58 * z), X = o + x * R * 0.985, Y = o - y * R * 0.985;
        ctx.moveTo(X + q, Y); ctx.arc(X, Y, q, 0, 6.2832);
      }
      ctx.fillStyle = color; ctx.fill();
    }

    pass(base, land, col.land);
    countries.forEach(function (c) {
      var v = c.v[f] + (c.v[g] - c.v[f]) * t;
      var r = cell * Math.sqrt(v / c.p.length / TOUCH);
      c.r = Math.max(r, land);
      if (r < land) pass(c.p, land, c === active ? col.sel : col.land);
      if (r > 0.3) pass(c.p, r, c === active ? col.sel : col.em);
    });

    if (active) {
      var a = active.c, ax = a[0] * cy - a[2] * sy, az = a[0] * sy + a[2] * cy;
      var ay = a[1] * cp - az * sp; az = a[1] * sp + az * cp;
      var left = (cv.offsetLeft || 0) + o + ax * R, top = (cv.offsetTop || 0) + o - ay * R;
      var half = tag.offsetWidth / 2;
      left = Math.max(half, Math.min(stage.clientWidth - half, left));
      tag.style.transform = 'translate(' + (left - half).toFixed(1) + 'px,' + (top - tag.offsetHeight - 16).toFixed(1) + 'px)';
      tag.style.visibility = az > 0.08 ? 'visible' : 'hidden';
    }
  }

  function pick(x, y) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), o = size / 2;
    var best = null, bd = Infinity;
    countries.forEach(function (c) {
      var reach = Math.max(R * SPACING * 0.8, c.r + 4);
      c.p.forEach(function (p) {
        var X = p[0] * cy - p[2] * sy, z = p[0] * sy + p[2] * cy;
        var Y = p[1] * cp - z * sp; z = p[1] * sp + z * cp;
        if (z < 0.04) return;
        var d = Math.hypot(o + X * R * 0.985 - x, o - Y * R * 0.985 - y);
        if (d < reach && d < bd) { bd = d; best = c; }
      });
    });
    return best;
  }

  /* ---------- movimiento ---------- */
  function setPlaying(on) {
    playing = on;
    play.classList.toggle('is-on', on);
    var es = lang() === 'es';
    play.setAttribute('aria-label', on ? (es ? 'Pausar' : 'Pause') : (es ? 'Reproducir de 1900 a 2021' : 'Play from 1900 to 2021'));
    last = 0; kick();
  }
  function stopIntro() { intro = false; fly = null; }

  var last = 0;
  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (playing) {
      if (intro) {
        if (!t0) t0 = now - year / LAST * INTRO;
        var was = year / LAST, k = Math.min(1, (now - t0) / INTRO);
        year = k * LAST;
        if (!drag && !reduce) yaw += (smooth(k) - smooth(was)) * SWEEP;
        if (k === 1) { intro = false; if (reduce) setPlaying(false); }
        dirty = true;
      } else if (!drag && !fly && !hover && !reduce) { yaw += DRIFT * dt; dirty = true; }
    }
    if (fly) {
      fly.k = Math.min(1, fly.k + dt / 0.9);
      var e = 1 - Math.pow(1 - fly.k, 3);
      yaw = fly.y0 + fly.dy * e; pitch = fly.p0 + fly.dp * e;
      if (fly.k === 1) fly = null;
      dirty = true;
    }
    if (!drag && (Math.abs(vYaw) > 0.01 || Math.abs(vPitch) > 0.01)) {
      yaw += vYaw * dt; pitch = clamp(pitch + vPitch * dt);
      var damp = Math.pow(0.04, dt); vYaw *= damp; vPitch *= damp;
      dirty = true;
    }
    if (dirty) { dirty = false; read(); draw(); }
    if (visible && !document.hidden && (playing || fly || drag || Math.abs(vYaw) > 0.01 || Math.abs(vPitch) > 0.01)) kick();
    else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function paint() { dirty = true; kick(); }
  function smooth(k) { return k * k * (3 - 2 * k); }
  function clamp(p) { return Math.max(-1.1, Math.min(1.1, p)); }

  function flyTo(c) {
    var ty = Math.atan2(c.c[0], c.c[2]), tp = clamp(Math.asin(c.c[1]) * 0.8);
    var dy = (ty - yaw) % (2 * Math.PI);
    if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    vYaw = vPitch = 0;
    if (reduce) { yaw = ty; pitch = tp; paint(); return; }
    fly = { k: 0, y0: yaw, dy: dy, p0: pitch, dp: tp - pitch };
    kick();
  }
  function pin(c, go) {
    pinned = c && pinned === c ? null : c;
    hover = null;
    if (pinned) { intro = false; if (playing) setPlaying(false); if (go) flyTo(pinned); }
    read(true); paint();
  }

  /* ---------- entradas ---------- */
  function local(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    fly = null; vYaw = vPitch = 0;
    drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* puntero ya soltado */ }
    cv.classList.add('is-drag');
  });
  cv.addEventListener('pointermove', function (e) {
    if (drag) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(8, e.timeStamp - drag.t) / 1000;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      yaw -= dx / R; pitch = clamp(pitch + dy / R);
      vYaw = 0.6 * vYaw + 0.4 * (-dx / R / dt); vPitch = 0.6 * vPitch + 0.4 * (dy / R / dt);
      drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
      if (drag.moved > 5 && hover) { hover = null; label(); }
      paint(); return;
    }
    if (e.pointerType !== 'mouse') return;
    var p = local(e), c = pick(p[0], p[1]);
    if (c !== hover) { hover = c; label(); paint(); }
  });
  function release(e) {
    if (!drag) return;
    var click = drag.moved < 6 && e.type === 'pointerup', idle = e.timeStamp - drag.t > 90;
    drag = null; cv.classList.remove('is-drag');
    if (reduce || idle || e.type === 'pointercancel') vYaw = vPitch = 0;
    vYaw = Math.max(-6, Math.min(6, vYaw)); vPitch = Math.max(-4, Math.min(4, vPitch));
    if (click) { vYaw = vPitch = 0; var p = local(e); pin(pick(p[0], p[1]), false); }
    last = 0; paint();
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', function () { if (hover) { hover = null; label(); paint(); } });

  range.addEventListener('input', function () {
    stopIntro(); if (playing) setPlaying(false);
    year = +range.value - G.y0; read(); paint();
  });
  play.addEventListener('click', function () {
    if (playing) { intro = false; setPlaying(false); return; }
    pinned = null; hover = null; intro = true; t0 = 0;
    if (year >= LAST - 0.5) {
      year = 0;
      if (!reduce) { yaw = START; pitch = TILT; }
    }
    read(true); setPlaying(true);
  });
  rows.forEach(function (b) {
    b.addEventListener('click', function () {
      pin(countries.filter(function (c) { return c.id === b.dataset.id; })[0], true);
    });
  });

  /* ---------- tamaño, visibilidad, idioma y color ---------- */
  function fit() {
    var w = cv.clientWidth;
    if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = w; R = size / 2 - 1;
    cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
    draw(); paint();
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(cv); else window.addEventListener('resize', fit);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
    visible = es[es.length - 1].isIntersecting; last = 0;
    if (intro && visible) t0 = 0;
    if (visible) paint();
  }).observe(cv);
  document.addEventListener('visibilitychange', function () { last = 0; t0 = 0; if (!document.hidden) paint(); });
  new MutationObserver(function () { readColors(); read(true); setPlaying(playing); paint(); })
    .observe(root, { attributes: true, attributeFilter: ['lang', 'data-color'] });

  // curva del total mundial, que hace de carril del control de años
  var d = 'M0,100';
  world.forEach(function (v, i) { d += 'L' + (i / LAST * 100).toFixed(2) + ',' + (100 - v / 37000 * 96).toFixed(2); });
  Array.prototype.forEach.call(fig.querySelectorAll('.globe__track path'), function (p) { p.setAttribute('d', d + 'L100,100Z'); });

  fig.classList.add('is-live');
  readColors();
  fit();
  read(true);
  setPlaying(playing);
})();
