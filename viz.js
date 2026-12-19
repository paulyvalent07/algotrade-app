/* Petits graphiques SVG sans dépendance : courbe lissée, anneau, barres, niveaux. */
(function () {
  'use strict';
  let uid = 0;
  const dark = () => document.body.classList.contains('dark');
  const K = () => dark() ? {up: '#B8F23C', dn: '#FF6A55', ink: '#F2F4F3', mut: '#7C8588', soft: 'rgba(255,255,255,.10)', dot: '#0B0F12'} : {up: '#1F6B45', dn: '#C2553A', ink: '#15191A', mut: '#A39F93', soft: '#F0EBE0', dot: '#FFFFFF'};
  const glow = (c, r = 5) => dark() && /^#[0-9a-f]{6}$/i.test(c) ? ` style="filter:drop-shadow(0 0 ${r}px ${c}99)"` : '';
  const f1 = n => Math.round(n * 10) / 10;
  /* courbe lissée monotone (Fritsch-Carlson) : jamais de boucle ni de dépassement, même avec des points très inégalement espacés */
  function smooth(P) {
    const n = P.length; if (n < 3) return P.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
    const dx = [], sl = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0] || 1e-6; sl[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
    m[0] = sl[0]; m[n - 1] = sl[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (sl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / sl[i], b = m[i + 1] / sl[i], h = Math.hypot(a, b); if (h > 3) { m[i] = 3 * a / h * sl[i]; m[i + 1] = 3 * b / h * sl[i]; }
    }
    let d = 'M' + f1(P[0][0]) + ' ' + f1(P[0][1]);
    for (let i = 0; i < n - 1; i++) { const t = dx[i] / 3; d += 'C' + f1(P[i][0] + t) + ' ' + f1(P[i][1] + m[i] * t) + ' ' + f1(P[i + 1][0] - t) + ' ' + f1(P[i + 1][1] - m[i + 1] * t) + ' ' + f1(P[i + 1][0]) + ' ' + f1(P[i + 1][1]); }
    return d;
  }
  /* vals : tableau de nombres (ou {x,v} si l'axe est un temps). opts : color, w, h, area, zero (ligne à 0), dot */
  function spark(vals, o = {}) {
    const w = o.w || 320, h = o.h || 90, pad = o.pad == null ? 6 : o.pad, color = o.color || K().up;
    if (!vals || vals.length < 2) return '';
    const xs = vals.map((v, i) => (v && v.x != null ? v.x : i)), ys = vals.map(v => (v && v.v != null ? v.v : v));
    let lo = Math.min(...ys), hi = Math.max(...ys); if (o.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi === lo) { hi += 1; lo -= 1; }
    const x0 = Math.min(...xs), x1 = Math.max(...xs) || 1, sx = x => pad + (x1 === x0 ? 0 : (x - x0) / (x1 - x0)) * (w - 2 * pad), sy = y => pad + (1 - (y - lo) / (hi - lo)) * (h - 2 * pad);
    const P = ys.map((y, i) => [sx(xs[i]), sy(y)]), line = smooth(P), id = 'g' + (++uid), last = P[P.length - 1];
    const z = o.zero && lo < 0 && hi > 0 ? `<line x1="${pad}" x2="${w - pad}" y1="${f1(sy(0))}" y2="${f1(sy(0))}" stroke="${K().mut}" stroke-width="1" stroke-dasharray="3 4" opacity=".6"/>` : '';
    return `<svg class="sp" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${z}${o.area === false ? '' : `<path class="ar" d="${line}L${f1(last[0])} ${h}L${f1(P[0][0])} ${h}Z" fill="url(#${id})"/>`}<path class="ln" pathLength="1" d="${line}" stroke="${color}"${glow(color)}/>
      ${o.dot === false ? '' : `<circle cx="${f1(last[0])}" cy="${f1(last[1])}" r="4.5" fill="${K().dot}" stroke="${color}" stroke-width="2.2"${glow(color, 6)}/>`}</svg>`;
  }
  /* anneau : parts [{v, color}] */
  function donut(parts, size = 128) {
    const tot = parts.reduce((s, p) => s + Math.max(0, p.v), 0); if (!(tot > 0)) return '';
    const r = 44, c = 2 * Math.PI * r; let off = 0;
    const arcs = parts.filter(p => p.v > 0).map(p => { const len = p.v / tot * c, s = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${p.color}" stroke-width="16" stroke-dasharray="${Math.max(0, len - 2).toFixed(2)} ${(c - Math.max(0, len - 2)).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 60 60)"/>`; off += len; return s; }).join('');
    return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">${arcs}</svg>`;
  }
  /* barres positives / négatives : items [{label, v}] */
  function bars(items, o = {}) {
    if (!items.length) return '';
    const w = 320, h = o.h || 110, pad = 6, max = Math.max(1, ...items.map(i => Math.abs(i.v))), mid = items.some(i => i.v < 0) ? h * .6 : h - 22, bw = (w - 2 * pad) / items.length;
    const b = items.map((it, i) => { const hh = Math.abs(it.v) / max * (it.v >= 0 ? mid - 6 : h - 22 - mid), y = it.v >= 0 ? mid - hh : mid, x = pad + i * bw + bw * .18;
      return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(bw * .64)}" height="${f1(Math.max(2, hh))}" rx="4" fill="${it.v >= 0 ? K().up : K().dn}"/><text x="${f1(x + bw * .32)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="${K().mut}">${it.label}</text>`; }).join('');
    return `<svg class="sp" viewBox="0 0 ${w} ${h}" style="height:${h}px" aria-hidden="true"><line x1="${pad}" x2="${w - pad}" y1="${mid}" y2="${mid}" stroke="${K().soft}"/>${b}</svg>`;
  }
  /* piste stop — entrée — objectif quand aucune courbe de prix n'est disponible */
  function levels({stop, entry, target, last}) {
    const v = [stop, entry, target, last].filter(Number.isFinite); if (v.length < 2) return '';
    const lo = Math.min(...v), hi = Math.max(...v), p = x => 6 + (hi === lo ? .5 : (x - lo) / (hi - lo)) * 308, dot = (x, c, r) => Number.isFinite(x) ? `<circle cx="${f1(p(x))}" cy="24" r="${r}" fill="${c}"/>` : '';
    return `<svg class="sp" viewBox="0 0 320 48" style="height:48px" aria-hidden="true"><rect x="6" y="21" width="308" height="6" rx="3" fill="${K().soft}"/>${dot(stop, K().dn, 5)}${dot(target, K().up, 5)}${dot(entry, K().ink, 4)}${dot(last, '#6CA9FF', 6)}</svg>`;
  }
  /* deux courbes sur le même repère : a = {pts, color}, b = {pts, color} ; pts [{x, v}] */
  function duo(A, B, o = {}) {
    const w = 320, h = o.h || 130, pad = 8, all = A.pts.concat(B.pts); if (all.length < 2) return '';
    let lo = Math.min(0, ...all.map(p => p.v)), hi = Math.max(0, ...all.map(p => p.v)); if (hi === lo) { hi += 1; lo -= 1; }
    const x0 = Math.min(...all.map(p => p.x)), x1 = Math.max(...all.map(p => p.x)), sx = x => pad + (x1 === x0 ? 0 : (x - x0) / (x1 - x0)) * (w - 2 * pad), sy = y => pad + (1 - (y - lo) / (hi - lo)) * (h - 2 * pad);
    const draw = (S, dash) => { if (S.pts.length < 2) return ''; const P = S.pts.map(p => [sx(p.x), sy(p.v)]), l = P[P.length - 1]; return `<path class="ln" pathLength="1" d="${smooth(P)}" stroke="${S.color}"${dash ? ' stroke-dasharray="5 5" style="animation:none;stroke-dashoffset:0"' : ''}/><circle cx="${f1(l[0])}" cy="${f1(l[1])}" r="4.5" fill="${K().dot}" stroke="${S.color}" stroke-width="2.2"/>`; };
    return `<svg class="sp" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px" aria-hidden="true"><line x1="${pad}" x2="${w - pad}" y1="${f1(sy(0))}" y2="${f1(sy(0))}" stroke="${K().mut}" stroke-width="1" stroke-dasharray="3 4" opacity=".6"/>${draw(B, true)}${draw(A, false)}</svg>`;
  }
  window.AlgoViz = {spark, donut, bars, levels, duo, K};
})();
