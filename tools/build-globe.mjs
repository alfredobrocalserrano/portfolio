// Genera ../globe-data.js: emisiones por país y año + puntos de tierra del globo de la portada.
// Datos:  data/CO2_Emissions_Clean.csv del repo global-co2-analysis-dashboard (Global Carbon Budget 2022)
// Mapa:   world-atlas (Natural Earth, dominio público)
// Uso:    npm i world-atlas topojson-client d3-geo i18n-iso-countries
//         node build-globe.mjs ruta/CO2_Emissions_Clean.csv
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { geoContains, geoBounds, geoCentroid, geoArea } from 'd3-geo';
const require = createRequire(import.meta.url);
const iso = require('i18n-iso-countries');
const atlas = require('world-atlas/countries-50m.json');

const N = 20000;              // puntos repartidos por toda la esfera (espiral de Fibonacci)
const Y0 = 1900, Y1 = 2021;

// 1 · emisiones (columna Total, Mt) por país
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).slice(1);
const em = {};
for (const r of rows) {
  const m = r.match(/("[^"]*"|[^,]*),([^,]*),(\d+),([^,]*)/);
  const [, , code, year, total] = m;
  if (code.length !== 3 || ['WLD', 'XIT', 'KWT'].includes(code) && /Global|International|Oil Fires/.test(m[1])) continue;
  (em[code] ??= Array(Y1 - Y0 + 1).fill(0))[+year - Y0] += +total;
}

// 2 · polígonos con su código ISO
const feats = feature(atlas, atlas.objects.countries).features.map(f => {
  const a3 = f.properties.name === 'Kosovo' ? 'KSV' : f.id ? iso.numericToAlpha3(f.id) : undefined;
  return { f, a3, b: geoBounds(f) };
});
const inBox = ([[w, s], [e, n]], [lon, lat]) =>
  lat >= s - 0.01 && lat <= n + 0.01 && (w <= e ? lon >= w - 0.01 && lon <= e + 0.01 : lon >= w || lon <= e);

// territorios lejanos dentro del polígono del país: se quedan como tierra sin dato
const overseas = (a3, lon, lat) =>
  (a3 === 'FRA' && !(lon > -6 && lon < 10 && lat > 41)) || (a3 === 'NOR' && lat > 73);

const GA = Math.PI * (3 - Math.sqrt(5));
const dots = {}, base = [];
for (let i = 0; i < N; i++) {
  const y = 1 - (i + 0.5) / N * 2, lat = Math.asin(y) * 180 / Math.PI;
  let lon = (GA * i * 180 / Math.PI) % 360; if (lon > 180) lon -= 360;
  if (lat < -84) continue;
  const hit = feats.find(x => inBox(x.b, [lon, lat]) && geoContains(x.f, [lon, lat]));
  if (!hit) continue;
  if (hit.a3 && em[hit.a3] && !overseas(hit.a3, lon, lat)) (dots[hit.a3] ??= []).push(i);
  else base.push(i);
}

// 3 · países que emiten pero son más pequeños que la malla: un punto en su centro
const r1 = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
const delta = a => a.map((v, i) => i ? v - a[i - 1] : v);
const out = [], lost = [];
for (const [a3, v] of Object.entries(em)) {
  let extra = 0;
  if (!dots[a3]) {
    const f = feats.filter(x => x.a3 === a3).sort((p, q) => geoArea(q.f) - geoArea(p.f))[0];
    if (!f) { if (Math.max(...v) >= 1) lost.push([a3, Math.max(...v)]); continue; }
    if (Math.max(...v) < 1) continue;
    extra = { ll: geoCentroid(f.f).map(c => Math.round(c * 10) / 10) };
  }
  out.push([a3 === 'KSV' ? 'XK' : iso.alpha3ToAlpha2(a3), v.map(r1), extra || delta(dots[a3])]);
}
out.sort((a, b) => b[1].at(-1) - a[1].at(-1));
fs.writeFileSync(new URL('../globe-data.js', import.meta.url),
  '/* Generado por tools/build-globe.mjs · Global Carbon Budget 2022 (CO2_Emissions_Clean.csv) · Natural Earth */\n' +
  'window.GLOBE=' + JSON.stringify({ y0: Y0, n: N, c: out, base: delta(base) }) + ';\n');
console.log('países', out.length, '| puntos', Object.values(dots).flat().length, '+', base.length, 'sin dato | sin polígono', JSON.stringify(lost));
console.log('suma 2021', out.reduce((s, c) => s + c[1].at(-1), 0), out.slice(0, 6).map(c => c[0] + ' ' + c[1].at(-1) + ' Mt / ' + (c[2].length) + ' pts').join(' · '));
