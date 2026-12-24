/* AlgoTrade v35 : écrans Scan, Positions, Analyse, Capital. Les données viennent de AlgoCore (core.js). */
(function () {
'use strict';
const C = window.AlgoCore, S = C.state, F = C.fmt, N = window.AlgoNames, V = window.AlgoViz, $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf = d => new Intl.NumberFormat('fr-FR', {minimumFractionDigits: d, maximumFractionDigits: d});
const pc = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(d).format(Math.abs(v)) + ' %';
const tone = v => v > 0 ? 'up' : v < 0 ? 'dn' : 'mu';
const day = iso => new Date(iso + (String(iso).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'});
const K = () => V.K();
const PAL = () => document.body.classList.contains('dark') ? ['#B8F23C', '#3DDC97', '#5AA8FF', '#FF9F43', '#A98BFF', '#9AA3A6'] : ['#1F6B45', '#C9A15B', '#6CA9FF', '#C2553A', '#8D7BD1', '#7B7A72'];
const TABS = ['scan', 'pos', 'ana', 'cap'];
let tab = 'scan', open = new Set(), sheetFn = null, period = '3m';
const nameOf = o => (N ? N.resolve(o).name : (o.title || o.ticker));
const series = t => { const s = S.sparks && S.sparks.series && S.sparks.series[t]; return Array.isArray(s) && s.length >= 5 ? s : null; };

/* ---------- Scan : seulement ce qui est encore actionnable ---------- */
const MAXAGE_H = {cfd: 24, short_term: 48, swing: 48, long_term: 120};
function active(a) {
  if (!C.afterReset(a.ts) || S.dismissed.has(a.id) || C.takenIds().has(a.id) || a.status === 'closed') return false;
  if (!a.direction || !(a.amount_eur > 0)) return false;
  const now = Date.now();
  if (a.expires_ts && Date.parse(a.expires_ts) < now) return false;
  if (a.category === 'event') return !a.exit_date || a.exit_date >= C.todayISO();
  return (now - Date.parse(a.ts)) / 36e5 <= (MAXAGE_H[a.category] || 48);
}
function figures(a) {
  const ref = a.ref_px || C.parseLevel(a.entry, 'entry'), tgt = a.target_px || C.parseLevel(a.target, 'target'), stp = a.stop_px || C.parseLevel(a.stop, 'stop');
  const dir = a.direction === 'short' ? -1 : 1, lev = a.category === 'cfd' ? (C.levOf(a) || 1) : 1, fees = 2 * C.feeOf(a), amt = Number(a.amount_eur) || 0;
  /* gain et perte nets des frais d'achat et de vente */
  const net = x => amt > 0 ? (amt * x / 100 - fees) / amt * 100 : x;
  const g = ref && tgt && a.category !== 'event' ? net((tgt / ref - 1) * 100 * dir * lev) : null, l = ref && stp ? net((stp / ref - 1) * 100 * dir * lev) : null;
  return {ref, tgt, stp, gain: g, loss: l, gainEur: g != null ? a.amount_eur * g / 100 : null, fees};
}
const ideas = () => (S.alerts || []).filter(active).sort((a, b) => (b.conviction || 0) - (a.conviction || 0) || String(b.ts).localeCompare(String(a.ts)));

function ideaHtml(a) {
  const f = figures(a), isOpen = open.has(a.id), ev = a.category === 'event', sp = series(a.ticker), short = a.direction === 'short';
  const plan = [['Entrée', a.entry], ['Stop', a.stop], [ev ? 'Vente' : 'Objectif', a.target], ['Horizon', a.horizon]].filter(([, v]) => v).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('');
  const src = (a.sources || []).filter(s => /^https?:\/\//.test(s.url)).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>`).join('');
  const big = ev && a.exit_date ? `<div class="big mid ink">${esc(day(a.exit_date))}</div><div class="bigsub">jour de la vente</div>`
    : f.gain != null ? `<div class="big ${short ? '' : ''}">${pc(f.gain)}</div><div class="bigsub">${esc(F.signed(f.gainEur, 0))} pour ${esc(a.amount_eur)} € investis${f.fees ? ' · frais compris' : ''}</div>` : `<div class="big mid ink">${esc(a.amount_eur)} €</div><div class="bigsub">à investir</div>`;
  const chart = sp ? V.spark(sp, {h: 84, color: short ? K().dn : K().up}) : V.levels({stop: f.stp, entry: f.ref, target: f.tgt, last: S.stockQuotes && S.stockQuotes[a.ticker] ? S.stockQuotes[a.ticker].last : null});
  const conv = Number(a.conviction) || 0;
  return `<article class="card idea ${short ? 'sh' : ''} ${isOpen ? 'open' : ''}" data-id="${esc(a.id)}">
    <span class="badge ${short ? 'dn' : ''}">${short ? '↘ VENDRE À DÉCOUVERT' : '↗ ACHETER'}</span>
    <div class="nm">${esc(nameOf(a))}</div><div class="tk">${esc(a.ticker || '')}${N && N.resolve(a).xtb ? ' · XTB ' + esc(N.resolve(a).xtb) : ''}${sp ? ' · 45 derniers jours' : ''}</div>
    ${big}<div style="margin-top:12px">${chart}</div>
    <div class="stats"><div><svg class="ti" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/></svg><small>Durée</small><b>${esc(ev ? 'À la vente' : (a.horizon || '–'))}</b></div><div><svg class="ti dn" viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M12 9v4M12 16v.1"/></svg><small>Perte max</small><b class="dn">${f.loss != null ? pc(f.loss) : '–'}</b></div><div><svg class="ti" viewBox="0 0 24 24"><ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/></svg><small>Montant</small><b>${esc(a.amount_eur)} €</b></div></div>
    ${conv ? `<div class="gauge">Confiance<i><b style="width:${Math.min(100, conv * 10)}%"></b></i><span>${conv}/10</span></div>` : ''}
    <div class="row"><button class="btn main" data-take="${esc(a.id)}">J'ai acheté</button><button class="btn ghost" data-more="${esc(a.id)}">${isOpen ? 'Réduire' : 'En savoir plus'}</button></div>
    <div class="more"><div>${a.thesis || a.summary ? `<p class="why">${esc(a.thesis || a.summary)}</p>` : ''}${plan ? `<div class="plan">${plan}</div>` : ''}${a.risk ? `<p class="why"><b>Risque principal.</b> ${esc(a.risk)}</p>` : ''}${src ? `<div class="src">${src}</div>` : ''}
      <button class="link" data-skip="${esc(a.id)}">Ne plus afficher cette idée</button></div></div></article>`;
}
function viewScan() {
  const list = ideas(); let body;
  if (S.alertsErr === 'token') body = `<div class="err">Pour charger les idées, ajoute ton jeton GitHub dans les réglages (roue dentée en haut à droite).</div>`;
  else if (S.alertsErr) body = `<div class="err">Impossible de charger les idées : ${esc(S.alertsErr)}.</div>`;
  else if (S.alerts === null) body = `<div class="empty"><p>Chargement…</p></div>`;
  else if (!list.length) body = `<div class="empty"><div class="ic">✳</div><h2>Rien à acheter aujourd'hui.</h2><p>Le scan tourne en arrière-plan. Tu recevras une notification dès qu'une bonne idée apparaît.</p></div>`;
  else body = list.map(ideaHtml).join('') + `<p class="fine">Aide à la décision, pas un conseil financier. Les gains affichés sont des objectifs, jamais garantis. Tu peux perdre tout ou partie de ta mise.</p>`;
  const fresh = S.alerts && S.alerts.length ? Math.max(...S.alerts.map(a => Date.parse(a.ts) || 0)) : 0;
  return `<h1>Scan.</h1><p class="sub">${list.length ? (list.length === 1 ? 'Une idée du moment.' : list.length + ' idées du moment, la meilleure en premier.') : "L'analyse tourne en continu."}</p>
    <div class="status"><b></b>${S.alerts ? 'Analyse à jour' : 'Connexion…'}${fresh ? ' · dernière idée ' + esc(F.ago(new Date(fresh).toISOString())) : ''}</div>${body}`;
}

/* ---------- données communes Positions / Analyse ---------- */
function perfEvents() {
  const all = S.positions.positions.map(C.positionView), now = Date.now(), ev = [];
  for (const p of all) {
    if (p.status === 'closed') { if (p.exit && isFinite(p.exit.eur)) ev.push({t: Date.parse(p.exit.ts), d: p.exit.eur, closed: true, p}); }
    else if (p.res) ev.push({t: now, d: p.res.eur, closed: false, p});
  }
  return ev;
}
function cumulative(ev, since) {
  const rows = ev.filter(e => !since || e.t >= since).sort((a, b) => a.t - b.t); if (!rows.length) return [];
  const starts = S.positions.positions.map(p => Date.parse(p.openedAt)).filter(isFinite), t0 = Math.max(since || 0, Math.min(...starts, rows[0].t));
  let v = 0; const pts = [{x: t0, v: 0}]; for (const e of rows) { v += e.d; pts.push({x: Math.max(e.t, t0 + 1), v}); } return pts;
}
const PER = [['1m', '1 mois', 30], ['3m', '3 mois', 90], ['all', 'Tout', 0]];
const sinceOf = () => { const p = PER.find(x => x[0] === period); return p && p[2] ? Date.now() - p[2] * 864e5 : 0; };

/* ---------- Positions ---------- */
function posHtml(raw) {
  const p = C.positionView(raw), r = p.res, sp = series(p.ticker), since = Math.max(0, Math.round((Date.now() - Date.parse(p.openedAt)) / 864e5));
  const al = (S.alerts || []).find(a => a.id === p.alertId) || {};
  let sig = '';
  if (p.hit === 'stop') sig = `<div class="sig sell">Vends maintenant : le stop est touché. Mieux vaut limiter la perte.</div>`;
  else if (p.hit === 'target') sig = `<div class="sig win">Objectif atteint : c'est le moment d'encaisser le gain.</div>`;
  else if (al.exit_date && al.exit_date <= C.todayISO()) sig = `<div class="sig sell">Vends aujourd'hui avant la clôture.</div>`;
  else if (al.exit_date) sig = `<div class="sig win">Vente prévue le ${esc(day(al.exit_date))}.</div>`;
  if (!sig && !isFinite(p.stop)) sig = `<div class="sig warn">Pas de stop défini : place-en un chez ton courtier.</div>`;
  const chart = sp ? V.spark(sp, {h: 64, color: r && r.eur < 0 ? K().dn : K().up}) : V.levels({stop: p.stop, entry: p.entry, target: p.target, last: p.last});
  return `<div class="card pos"><div class="t"><div><div class="n">${esc(nameOf({ticker: p.ticker, title: p.title}))}</div><div class="s">${esc(p.ticker)} · ${esc(p.amount)} € · depuis ${since} j</div></div>
    <div class="v ${r ? tone(r.eur) : 'mu'}"><b>${r ? esc(F.signed(r.eur, 0)) : 'en attente'}</b><small>${r ? pc(r.pct) : 'du premier cours'}</small></div></div>
    <div style="margin-top:10px">${chart}</div>${sig}<div class="row"><button class="btn ghost" data-close="${esc(p.id)}">J'ai vendu</button></div></div>`;
}
function viewPos() {
  const open_ = S.positions.positions.filter(p => p.status !== 'closed'), vs = open_.map(C.positionView), ok = vs.filter(v => v.res);
  const eur = ok.reduce((s, v) => s + v.res.eur, 0), inv = ok.reduce((s, v) => s + v.amount, 0), pts = cumulative(perfEvents().filter(e => !e.closed || true), 0);
  const total = ok.length ? `<div class="card"><div class="lab">Résultat de tes positions ouvertes</div><div class="big mid ${eur < 0 ? 'neg' : eur > 0 ? '' : 'ink'}">${esc(F.signed(eur, 0))}</div><div class="bigsub">${pc(inv ? eur / inv * 100 : 0)} sur ${esc(F.eur(inv, 0))} investis · frais compris</div>
    ${pts.length > 1 ? `<div style="margin-top:12px">${V.spark(pts, {h: 80, zero: true, color: eur < 0 ? K().dn : K().up})}</div>` : ''}</div>` : '';
  const body = open_.length ? open_.map(posHtml).join('') : `<div class="empty"><div class="ic">◌</div><h2>Aucune position.</h2><p>Quand tu achètes une idée du Scan, touche « J'ai acheté » : elle apparaît ici avec le moment de vendre.</p></div>`;
  return `<h1>Positions.</h1><p class="sub">Ce que tu détiens, et quand le vendre.</p>${total}${body}`;
}

/* ---------- Analyse ---------- */
function viewAna() {
  if (anaMode === 'sim') return viewSim();
  const ev = perfEvents(); if (!ev.length) return `<h1>Analyse.</h1><p class="sub">Tes résultats, en clair.</p>${modeSeg('mine')}<div class="empty"><div class="ic">◔</div><h2>Rien à analyser pour l'instant.</h2><p>Dès que tu suis une position, ses résultats et ses courbes apparaissent ici.</p></div>`;
  const since = sinceOf(), pts = cumulative(ev, since), net = pts.length ? pts[pts.length - 1].v : 0;
  const closed = ev.filter(e => e.closed && (!since || e.t >= since)), wins = closed.filter(e => e.d > 0), losses = closed.filter(e => e.d < 0);
  const avg = a => a.length ? a.reduce((s, e) => s + e.d, 0) / a.length : null, rate = closed.length ? wins.length / closed.length * 100 : null;
  const open_ = S.positions.positions.filter(p => p.status !== 'closed'), parts = open_.map((p, i) => ({v: p.amount, name: nameOf({ticker: p.ticker, title: p.title}), color: PAL()[i % 6]}));
  const months = {}; closed.forEach(e => { const k = new Date(e.t).toISOString().slice(0, 7); months[k] = (months[k] || 0) + e.d; });
  const mItems = Object.keys(months).sort().slice(-6).map(k => ({label: new Date(k + '-15').toLocaleDateString('fr-FR', {month: 'short'}).replace('.', ''), v: months[k]}));
  const base = ev.reduce((s, e) => s + e.p.amount, 0), cal = S.calib && S.calib.direction && S.calib.direction.all;
  const best = ev.slice().sort((a, b) => b.d - a.d)[0], worst = ev.slice().sort((a, b) => a.d - b.d)[0];
  return `<h1>Analyse.</h1><p class="sub">Tes résultats, en clair.</p>${modeSeg('mine')}
    <div class="card"><div class="lab">Résultat net, latent inclus</div><div class="big ${net < 0 ? 'neg' : net > 0 ? '' : 'ink'}">${esc(F.signed(net, 0))}</div><div class="bigsub">${base ? pc(net / base * 100) + ' sur ' + esc(F.eur(base, 0)) + ' engagés · frais compris' : ''}</div>
      <div style="margin-top:14px">${V.spark(pts, {h: 110, zero: true, color: net < 0 ? K().dn : K().up}) || '<p class="bigsub">Pas encore assez de points pour tracer la courbe.</p>'}</div>
      <div class="seg">${PER.map(([k, l]) => `<button data-period="${k}" aria-pressed="${period === k}">${l}</button>`).join('')}</div></div>
    <div class="kp"><div class="card"><small>Réussite</small><b>${rate == null ? '–' : nf(0).format(rate) + ' %'}</b><small>${closed.length} position${closed.length > 1 ? 's' : ''} clôturée${closed.length > 1 ? 's' : ''}</small></div>
      <div class="card"><small>Positions ouvertes</small><b>${open_.length}</b><small>en ce moment</small></div>
      <div class="card"><small>Gain moyen</small><b class="up">${avg(wins) == null ? '–' : esc(F.signed(avg(wins), 0))}</b></div>
      <div class="card"><small>Perte moyenne</small><b class="dn">${avg(losses) == null ? '–' : esc(F.signed(avg(losses), 0))}</b></div></div>
    ${parts.length ? `<div class="card"><div class="lab">Répartition du capital engagé</div><div class="donut">${V.donut(parts)}<div class="leg">${parts.map(p => `<div><span><i style="background:${p.color}"></i>${esc(p.name)}</span><b>${nf(0).format(p.v / parts.reduce((s, x) => s + x.v, 0) * 100)} %</b></div>`).join('')}</div></div></div>` : ''}
    ${mItems.length ? `<div class="card"><div class="lab">Résultat par mois (positions clôturées)</div>${V.bars(mItems)}</div>` : ''}
    <div class="card"><div class="lab">Plus gros écarts</div><div class="leg">${best && best.d > 0 ? `<div><span>Meilleure position</span><b class="${tone(best.d)}">${esc(nameOf({ticker: best.p.ticker, title: best.p.title}))} · ${esc(F.signed(best.d, 0))}</b></div>` : ''}${worst && worst.d < 0 ? `<div><span>Pire position</span><b class="${tone(worst.d)}">${esc(nameOf({ticker: worst.p.ticker, title: worst.p.title}))} · ${esc(F.signed(worst.d, 0))}</b></div>` : ''}</div></div>
    ${cal && isFinite(cal.rate) ? `<div class="card"><div class="lab">Fiabilité mesurée des alertes passées</div><div class="big mid ink">${nf(0).format(cal.rate)} %</div><div class="bigsub">d'alertes gagnantes, mesurées sur les cours réels${isFinite(cal.n) ? ' (' + cal.n + ' alertes)' : ''}.</div></div>` : ''}
    <p class="fine">Estimations d'après les derniers cours connus. Rien ici n'est un conseil financier.</p>`;
}

/* ---------- Capital ---------- */
function viewCap() {
  const L = S.ledger, c = C.computeLedger(L), total = c.value, snaps = C.snapshots(L, 12).map(x => ({x: Date.parse(x.date), v: Object.values(x.values).reduce((a, v) => a + v, 0)}));
  const rows = L.accounts.map((n, i) => ({n, v: c.acc[n].value, color: PAL()[i % 6]})), parts = rows.filter(r => r.v > 0);
  return `<h1>Capital.</h1><p class="sub">Où est ton épargne, compte par compte.</p>
    <div class="card"><div class="lab">Capital total</div><div class="big ink">${esc(F.eur(total))}</div>
      ${snaps.length > 1 ? `<div style="margin-top:12px">${V.spark(snaps, {h: 90, color: K().up})}</div>` : ''}</div>
    <div class="card"><div class="lab">Répartition par compte</div>${parts.length ? `<div class="donut">${V.donut(parts.map(r => ({v: r.v, color: r.color})))}<div class="leg">${parts.map(r => `<div><span><i style="background:${r.color}"></i>${esc(r.n)}</span><b>${nf(0).format(total > 0 ? r.v / total * 100 : 0)} %</b></div>`).join('')}</div></div>` : '<p class="bigsub">Aucun montant renseigné.</p>'}</div>
    <div class="card"><div class="lab">Touche un montant pour le mettre à jour</div>${rows.map(r => `<div class="acc"><div class="l"><b>${esc(r.n)}</b><small>${nf(0).format(total > 0 ? Math.max(0, r.v) / total * 100 : 0)} %</small><div class="bar"><i style="width:${total > 0 ? Math.max(0, r.v) / total * 100 : 0}%;background:${r.color}"></i></div></div><button class="amt" data-edit="${esc(r.n)}">${esc(F.eur(r.v))}</button></div>`).join('')}
      <button class="link" data-addacc>+ Ajouter un compte</button></div>`;
}

/* ---------- thème : clair (défaut) ou sombre « aurore » ---------- */
let theme = 'light'; try { theme = localStorage.getItem('at.theme') || 'light'; } catch (e) { /* ignore */ }
function applyTheme(t) {
  theme = t; document.body.classList.toggle('dark', t === 'dark'); document.documentElement.classList.toggle('dark', t === 'dark'); try { localStorage.setItem('at.theme', t); } catch (e) { /* ignore */ }
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#07090B' : '#F6F2EA';
}
applyTheme(theme);

/* ---------- « Si tu avais tout pris » : toutes les idées 7/10 et plus depuis le départ, comparées à ce que tu as réellement pris ---------- */
const SIM_START = '2026-12-19T00:00:00Z';
let anaMode = 'mine';
const modeSeg = m => `<div class="seg" style="margin:0 0 14px"><button data-amode="mine" aria-pressed="${m === 'mine'}">Mes résultats</button><button data-amode="sim" aria-pressed="${m === 'sim'}">Si j'avais tout pris</button></div>`;
function viewSim() {
  const sigs = C.alertSignals().filter(x => String(x.ts) >= SIM_START && x.stake > 0), now = Date.now(), t0 = Date.parse(SIM_START);
  const val = x => x.stake * x.lev * x.move / 100 - 2 * (x.fee || 0);
  const simEv = sigs.map(x => ({t: x.open ? now : Date.parse(x.exitTs), d: val(x), x}));
  const realEv = perfEvents().filter(e => Date.parse(e.p.openedAt) >= t0);
  const cum = ev => { const r = ev.slice().sort((a, b) => a.t - b.t); let v = 0; const pts = [{x: t0, v: 0}]; for (const e of r) { v += e.d; pts.push({x: Math.max(e.t, t0 + 1), v}); } return pts; };
  const simPts = cum(simEv), realPts = cum(realEv), sim = simPts[simPts.length - 1].v, real = realPts[realPts.length - 1].v, gap = sim - real;
  const head = modeSeg('sim'), since = new Date(SIM_START).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
  if (!sigs.length) return `<h1>Analyse.</h1><p class="sub">Ce que ça aurait donné.</p>${head}<div class="card"><div class="lab">Simulation depuis le ${esc(since)}</div><div class="big mid ink">0 €</div><div class="bigsub">Aucune idée envoyée depuis le départ. Dès la prochaine, elle est comptée ici avec le montant conseillé, du jour où elle est envoyée jusqu'à son stop, son objectif ou sa date de vente.</div></div>`;
  const rows = sigs.slice().sort((a, b) => String(b.ts).localeCompare(String(a.ts))).map(x => { const v = val(x), pct = x.move * x.lev;
    return `<div class="sim"><div class="l"><b>${esc(x.name)}<span class="tag ${x.taken ? 'on' : ''}">${x.taken ? 'PRIS' : 'NON PRIS'}</span></b><small>${esc(x.stake)} € · ${x.open ? 'en cours' : 'terminé'} · ${esc(F.dateShort(x.ts))}</small></div><div class="r ${tone(v)}"><b>${esc(F.signed(v, 0))}</b><small>${pc(pct)}</small></div></div>`; }).join('');
  const missed = sigs.filter(x => !x.taken), missedEur = missed.reduce((s, x) => s + val(x), 0);
  return `<h1>Analyse.</h1><p class="sub">Ce que ça aurait donné.</p>${head}
    <div class="card"><div class="lab">Si tu avais tout pris, depuis le ${esc(since)}</div><div class="big ${sim < 0 ? 'neg' : sim > 0 ? '' : 'ink'}">${esc(F.signed(sim, 0))}</div>
      <div class="bigsub">${sigs.length} idée${sigs.length > 1 ? 's' : ''} · ${esc(F.eur(sigs.reduce((s, x) => s + x.stake, 0), 0))} engagés</div>
      <div style="margin-top:14px">${V.duo({pts: simPts, color: K().up}, {pts: realPts, color: K().ink}, {h: 130})}</div>
      <div class="lg" style="margin:10px 0 0"><span><i style="border-color:${K().up}"></i>Tout pris ${esc(F.signed(sim, 0))}</span><span><i class="d" style="border-color:${K().ink}"></i>Ce que tu as pris ${esc(F.signed(real, 0))}</span></div></div>
    <div class="kp"><div class="card"><small>Écart</small><b class="${tone(gap)}">${esc(F.signed(gap, 0))}</b><small>${gap >= 0 ? 'gagné en plus' : 'évité en ne les prenant pas'}</small></div>
      <div class="card"><small>Idées non prises</small><b>${missed.length}</b><small>${esc(F.signed(missedEur, 0))} au total</small></div></div>
    <div class="card"><div class="lab">Idée par idée</div>${rows}</div>
    <p class="fine">Chaque idée est comptée avec son montant conseillé, de son envoi jusqu'au stop, à l'objectif ou à la date de vente. Les idées en cours utilisent le dernier cours connu. Simulation indicative, sans frais ni écarts de prix.</p>`;
}

/* ---------- rendu ---------- */
function render() {
  $('#scan').innerHTML = viewScan(); $('#pos').innerHTML = viewPos(); $('#ana').innerHTML = viewAna(); $('#cap').innerHTML = viewCap();
  const n = ideas().length, np = S.positions.positions.filter(p => p.status !== 'closed' && ['stop', 'target'].includes(C.positionView(p).hit)).length;
  const b = $('#bd'); b.hidden = !n; b.textContent = n; const q = $('#bp'); q.hidden = !np; q.textContent = np;
}
function go(t) { if (!TABS.includes(t)) t = 'scan'; tab = t; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === t)); document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.go === t)); scrollTo(0, 0); if (t === 'scan') C.markAlertsSeen(); }
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); };

/* ---------- feuilles ---------- */
function sheet(html, ok) { $('#sheet').innerHTML = html; sheetFn = ok; $('#bg').classList.add('on'); $('#sheet').classList.add('on'); }
function closeSheet() { $('#bg').classList.remove('on'); $('#sheet').classList.remove('on'); sheetFn = null; }
const num = s => parseFloat(String($(s).value).replace(',', '.'));
function takeSheet(id) {
  const a = S.alerts.find(x => x.id === id); if (!a) return; const f = figures(a);
  sheet(`<h3>Tu as acheté ${esc(nameOf(a))} ?</h3><p>Je le suis pour toi et je te dis quand vendre. Corrige si ton ordre réel est différent.</p>
    <label>Montant investi (€)</label><input id="f-amt" inputmode="decimal" value="${esc(a.amount_eur)}"><label>Prix d'achat</label><input id="f-px" inputmode="decimal" value="${esc(f.ref || '')}">
    <div class="row"><button class="btn ghost" data-x>Annuler</button><button class="btn main" data-ok>Suivre cette position</button></div>`, () => {
    try { const r = C.takePosition(a, {amount: num('#f-amt'), entry: num('#f-px'), stop: f.stp, target: a.category === 'event' ? null : f.tgt, note: '', reason: ''}); closeSheet(); go('pos'); render(); toast('Position suivie'); Promise.resolve(r).catch(() => {}); }
    catch (e) { toast(e.message); }
  });
}
function sellSheet(id) {
  const p = C.positionView(S.positions.positions.find(x => x.id === id));
  sheet(`<h3>Tu as vendu ?</h3><p>Indique le prix de vente pour clôturer le suivi.</p><label>Prix de vente</label><input id="f-px" inputmode="decimal" value="${esc(p.last || '')}">
    <div class="row"><button class="btn ghost" data-x>Annuler</button><button class="btn main" data-ok>Clôturer</button></div>`, () => {
    try { const r = C.closePosition(id, num('#f-px')); closeSheet(); render(); toast('Position clôturée'); Promise.resolve(r).catch(() => {}); } catch (e) { toast(e.message); }
  });
}
function editSheet(name) {
  const v = C.computeLedger(S.ledger).acc[name].value;
  sheet(`<h3>${esc(name)}</h3><p>Valeur actuelle de ce compte.</p><label>Montant (€)</label><input id="f-v" inputmode="decimal" value="${esc(v)}">
    <div class="row"><button class="btn ghost" data-x>Annuler</button><button class="btn main" data-ok>Enregistrer</button></div>`, () => { try { const r = C.setAmount(name, num('#f-v')); closeSheet(); render(); toast('Montant mis à jour'); Promise.resolve(r).catch(() => {}); } catch (e) { toast(e.message); } });
}
function addSheet() {
  sheet(`<h3>Nouveau compte</h3><p>Nom du compte ou de la banque.</p><label>Nom</label><input id="f-n" placeholder="Ex. Trade Republic">
    <div class="row"><button class="btn ghost" data-x>Annuler</button><button class="btn main" data-ok>Ajouter</button></div>`, () => { try { const r = C.addAccount($('#f-n').value.trim()); closeSheet(); render(); Promise.resolve(r).catch(() => {}); } catch (e) { toast(e.message); } });
}
const PUSH = {on: 'Activées sur cet appareil.', off: 'Désactivées.', denied: 'Refusées : autorise-les dans Réglages > Notifications > AlgoTrade.', install: "Sur iPhone : Partager, « Sur l'écran d'accueil », puis ouvre l'app depuis son icône.", unsupported: 'Non gérées par ce navigateur.'};
async function settingsSheet() {
  const st = await C.pushStatus();
  sheet(`<h3>Réglages</h3><p>Notifications : <b style="color:var(--ink)">${esc(PUSH[st] || PUSH.off)}</b></p>
    <label style="margin-top:0">Apparence</label><div class="opts"><button data-theme="light" aria-pressed="${theme === 'light'}">Clair</button><button data-theme="dark" aria-pressed="${theme === 'dark'}">Sombre · aurore</button></div>
    <div class="row">${st === 'on' ? '<button class="btn ghost" data-push="test">Tester</button><button class="btn red" data-push="off">Couper</button>' : `<button class="btn main" data-push="on" ${st === 'install' || st === 'unsupported' ? 'disabled' : ''}>Activer les notifications</button>`}</div>
    <label>Jeton GitHub (lecture des idées et sauvegarde)</label><input id="f-tok" type="password" autocomplete="off" placeholder="${S.settings.token ? '•••••••• (enregistré)' : 'ghp_…'}">
    <label>Frais par ordre en € (Revolut : 1,07 ; compté à l'achat et à la vente)</label><input id="f-fee" type="text" inputmode="decimal" value="${esc(String(C.state.settings.feeEur ?? 1.07).replace('.', ','))}">
    <div class="row"><button class="btn ghost" data-x>Fermer</button><button class="btn main" data-ok>Enregistrer</button></div><button class="link" data-classic>Ouvrir l'ancienne version (radar, événements)</button>`, () => {
    const v = $('#f-tok').value.trim(), fee = parseFloat($('#f-fee').value.replace(',', '.')), ch = {...S.settings}; let msg = '';
    if (v) { ch.token = v; msg = 'Jeton enregistré'; }
    if (isFinite(fee) && fee >= 0 && fee !== C.state.settings.feeEur) { ch.feeEur = fee; msg = 'Frais mis à jour'; }
    if (msg) { C.saveSettings(ch); toast(msg); render(); } closeSheet();
  });
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return; const d = t.dataset;
  if (d.go) return go(d.go);
  if (t.id === 'gear') return settingsSheet();
  if (d.more) { open.has(d.more) ? open.delete(d.more) : open.add(d.more); return render(); }
  if (d.amode) { anaMode = d.amode; render(); return scrollTo(0, 0); }
  if (d.theme) { applyTheme(d.theme); render(); return settingsSheet(); }
  if (d.period) { period = d.period; return render(); }
  if (d.take) return takeSheet(d.take);
  if (d.close) return sellSheet(d.close);
  if (d.edit) return editSheet(d.edit);
  if (d.addacc !== undefined) return addSheet();
  if (d.skip) { C.dismissAlert(d.skip); return; }
  if (d.classic !== undefined) return location.assign('classic.html');
  if ('x' in d) return closeSheet();
  if ('ok' in d && sheetFn) return sheetFn();
  if (d.push) { try { if (d.push === 'on') await C.enablePush(); if (d.push === 'off') await C.disablePush(); if (d.push === 'test') await C.testNotification(); toast(d.push === 'on' ? 'Notifications activées' : d.push === 'off' ? 'Notifications coupées' : 'Test envoyé'); } catch (err) { toast(err.message); } settingsSheet(); }
});
$('#bg').addEventListener('click', closeSheet);

/* animation d'ouverture d'origine, une fois par session */
(function () {
  const sp = $('#splash'); let shown = false;
  try { shown = sessionStorage.getItem('at.splash') === '1'; sessionStorage.setItem('at.splash', '1'); } catch (e) { /* ignore */ }
  if (shown || matchMedia('(prefers-reduced-motion: reduce)').matches) { sp.remove(); return; }
  setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 900); }, 2300);
})();
/* les courbes se tracent à l'ouverture, pas à chaque mise à jour des données */
setTimeout(() => document.body.classList.remove('fresh'), 3600);

C.on('change', render);
render(); C.loadAll();
setInterval(() => { if (!document.hidden) C.loadLive(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) C.loadAll(); });
{ const h = location.hash.slice(1); if (h === 'positions') go('pos'); else if (TABS.includes(h)) go(h); }
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.serviceWorker.controller) { let rl = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!rl) { rl = true; location.reload(); } }); }
  navigator.serviceWorker.addEventListener('message', e => { const t = e.data && e.data.goto; go(t === 'positions' ? 'pos' : t); C.loadAll(); });
}
})();
