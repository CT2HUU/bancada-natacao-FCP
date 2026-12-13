'use strict';
// ===== Bancada Natação FCP – interface =====
const AND = window.Android || null; // ponte nativa (casca Android), se existir
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { fmt, fmtSec, dmy } = Core;

// ---------- Armazenamento (IndexedDB, com reserva em localStorage) ----------
const IDB = {
  db: null,
  open() { return new Promise((res, rej) => { try { const q = indexedDB.open('bancada', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { this.db = q.result; res(); }; q.onerror = () => rej(q.error); } catch (e) { rej(e); } }); },
  get(k) { return new Promise((res, rej) => { const q = this.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  set(k, v) { return new Promise((res, rej) => { const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
};
let S = Core.newState(), saveT = null;
async function loadState() {
  try { await IDB.open(); const s = await IDB.get('state'); if (s) S = s; }
  catch (e) { try { const s = JSON.parse(localStorage.getItem('bancada_state')); if (s) S = s; } catch (_) {} }
  S = Object.assign(Core.newState(), S);
}
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try { await IDB.set('state', S); } catch (e) { try { localStorage.setItem('bancada_state', JSON.stringify(S)); } catch (_) { toast('Não foi possível guardar os dados.'); } }
  }, 250);
}

// ---------- Aspeto (Sistema / Claro / Escuro) ----------
function applyTheme() {
  const t = S.theme === 'light' || S.theme === 'dark' ? S.theme : 'system', r = document.documentElement;
  if (t === 'system') delete r.dataset.theme; else r.dataset.theme = t;
  try { localStorage.setItem('bancada_theme', t); } catch (e) {}
  const dark = t === 'dark' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0b1220' : '#0b3a8c';
}
function setTheme(t) { S.theme = t; save(); applyTheme(); render(); }
if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme()); } catch (e) {}

// ---------- Utilitários ----------
let view = 'home', sub = {}, showAll = false;
function toast(t, ms) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), ms || 3000); }
const busy = (on, t) => { $('#busy').classList.toggle('on', on); if (t) $('#busytxt').textContent = t; };
const nm = l => { const a = S.athletes[l]; return a ? (a.disp || a.name) : l; };
const first = l => nm(l).split(' ')[0];
const escOf = l => { const a = S.athletes[l]; return a && a.birth ? Core.escalao(a.birth, new Date().toISOString().slice(0, 10)) : ''; };
const yob = l => { const a = S.athletes[l]; return a && a.birth ? a.birth.slice(0, 4) : ''; };
const isFol = l => S.follow.includes(l);
const poolName = c => c === 'L' ? 'longa' : 'curta';
const stroke = k => k.split(' ')[1] || '';
function go(v, s) { view = v; sub = s || {}; render(); window.scrollTo(0, 0); }
function pruneMeets() { Object.keys(S.meets).forEach(id => { if (!S.programs[id] && !S.results.some(r => r.m === id) && !(S.dsq || []).some(r => r.m === id)) delete S.meets[id]; }); }
function toggleFollow(l) { const i = S.follow.indexOf(l); i >= 0 ? S.follow.splice(i, 1) : S.follow.push(l); save(); render(); }
const COLORS = ['#1d5fd6', '#e11d48', '#16a34a', '#f59e0b'];

// ---------- Gráfico (mais alto = mais rápido) ----------
function lineChart(series, mark) {
  const all = series.flatMap(s => s.pts.map(p => p.t)).concat(mark ? [mark] : []);
  if (all.length < 2) return '<p class="muted">O gráfico aparece a partir de 2 tempos.</p>';
  const W = 330, H = 150, P = 30, mn = Math.min(...all), mx = Math.max(...all), rg = Math.max(mx - mn, 1);
  const ds = [...new Set(series.flatMap(s => s.pts.map(p => p.d)))].sort();
  const X = d => ds.length < 2 ? W / 2 : P + ds.indexOf(d) * (W - 2 * P) / (ds.length - 1);
  const Y = v => 14 + (v - mn) * (H - 34) / rg;
  let g = `<line x1="${P}" x2="${W - 8}" y1="${Y(mn)}" y2="${Y(mn)}" stroke="#16a34a" stroke-dasharray="3 3"/><text x="2" y="${Y(mn) + 3}" font-size="9" fill="#16a34a">${fmt(mn)}</text><text x="2" y="${H - 6}" font-size="9" fill="#888">${fmt(mx)}</text>`;
  series.forEach((s, i) => {
    const c = s.color || COLORS[i % 4];
    g += `<path d="${s.pts.map((p, j) => (j ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.t).toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="2.2"/>` + s.pts.map(p => `<circle class="pt" data-tip="${esc((series.length > 1 ? s.name + ' · ' : '') + dmy(p.d) + ' · ' + fmt(p.t))}" cx="${X(p.d).toFixed(1)}" cy="${Y(p.t).toFixed(1)}" r="3.4" fill="${p.t === mn ? '#16a34a' : c}"/>`).join('');
  });
  if (mark) g += `<line x1="${P}" x2="${W - 8}" y1="${Y(mark)}" y2="${Y(mark)}" stroke="#f59e0b" stroke-dasharray="2 3"/>`;
  const dl = ds.length > 1 ? `<text x="${P}" y="${H - 6}" font-size="9" fill="#888" dx="30">${dmy(ds[0])}</text><text x="${W - 8}" y="${H - 6}" font-size="9" fill="#888" text-anchor="end">${dmy(ds[ds.length - 1])}</text>` : '';
  return `<div class="chartw"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Evolução dos tempos (toca num ponto para ver a data e o tempo)">${g}${dl}</svg><div class="tip" hidden></div></div>` +
    (series.length > 1 ? `<div class="leg">${series.map((s, i) => `<span><i style="background:${s.color || COLORS[i % 4]}"></i>${esc(s.name)}</span>`).join('')}</div>` : '');
}

// Toque no gráfico: mostra data e tempo do ponto mais próximo
document.addEventListener('click', ev => {
  document.querySelectorAll('.chartw .tip').forEach(t => { t.hidden = true; });
  document.querySelectorAll('.chartw .pt.sel').forEach(c => c.classList.remove('sel'));
  const svg = ev.target.closest && ev.target.closest('.chartw svg'); if (!svg) return;
  const pts = [...svg.querySelectorAll('.pt')]; if (!pts.length) return;
  let best = null, bd = Infinity;
  pts.forEach(c => { const r = c.getBoundingClientRect(), dx = r.left + r.width / 2 - ev.clientX, dy = r.top + r.height / 2 - ev.clientY, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = c; } });
  if (!best || bd > 45 * 45) return;
  const w = svg.parentNode, tip = w.querySelector('.tip'), r = best.getBoundingClientRect(), wr = w.getBoundingClientRect();
  best.classList.add('sel'); tip.textContent = best.dataset.tip; tip.hidden = false;
  const x = r.left + r.width / 2 - wr.left, tw = tip.offsetWidth;
  tip.style.left = Math.max(0, Math.min(wr.width - tw, x - tw / 2)) + 'px';
  const y = r.top - wr.top; tip.style.top = (y > 40 ? y - tip.offsetHeight - 8 : y + 16) + 'px';
});

// ---------- Render ----------
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === (view === 'prova' || view === 'prog' ? 'home' : view === 'athp' ? 'ath' : view)));
  const R = { home: vHome, prog: vProg, prova: vProva, ath: vAthletes, athp: vAthPage, cmp: vCompare, cert: vCert, data: vData };
  $('#main').innerHTML = (R[view] || vHome)();
  tick();
  if (view === 'data') appVer();
  if (view === 'ath') renderList();
}

// ---------- Início: contagem decrescente ----------
const prog = () => S.programs[S.current];
// ---------- Ajuste de horário (adiantamentos/atrasos) + alarme ----------
const deltaMin = () => { const p = prog(); return p && +p.delta || 0; };
const tms = (e) => new Date(e.time).getTime() + deltaMin() * 60000;
const hhmm = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const alarmLead = () => S.alarmMin == null ? 5 : S.alarmMin;
function setDelta(v) { const p = prog(); if (!p) return; p.delta = Math.max(-240, Math.min(240, Math.round(+v) || 0)); save(); render(); }
function nudgeDelta(d) { setDelta(deltaMin() + d); }
let adjOpen = false;
// Série que (com o desvio atual) está a decorrer agora: a última cuja hora ajustada já passou, no dia de hoje
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function seriesToday() { const L = Core.seriesOf(prog()), td = L.filter(x => x.date === todayISO()); return td.length ? td : L; }
const serT = x => new Date(x.time).getTime();
const serLbl = x => `Prova ${x.ev}, Série ${x.heat}`;
const serDesc = x => `${x.sex ? x.sex.replace(/\.$/, '') + ' ' : ''}${x.key}${x.cat ? ' ' + x.cat : ''}`;
function nowSeriesHtml() {
  const L = seriesToday(); if (!L.length) return '<span class="muted">Sem séries no programa.</span>';
  const now = Date.now(), dm = deltaMin() * 60000;
  if (L[0].date !== todayISO()) return `<span class="muted">A competição não é hoje (${esc(dmy(L[0].date))}).</span>`;
  let i = -1; L.forEach((x, j) => { if (serT(x) + dm <= now) i = j; });
  if (i < 0) return `Ainda não começou · 1.ª série (${esc(serLbl(L[0]))}) às <b>${hhmm(serT(L[0]) + dm)}</b>`;
  const c = L[i], nx = L[i + 1];
  if (!nx && now - (serT(c) + dm) > 15 * 60000) return 'Programa do dia terminado.';
  return `Está a decorrer a <b>${esc(serLbl(c))}</b> <span class="muted">(${esc(serDesc(c))})</span>${nx ? `<br><span class="muted">A seguir: ${esc(serLbl(nx))} às ${hhmm(serT(nx) + dm)}</span>` : ''}`;
}
// Escolher a série que está a começar → desvio = hora atual − hora prevista dessa série
function pickSeries(v) {
  if (v === '') return; const L = seriesToday(), x = L[+v]; if (!x) return;
  const d = Math.round((Date.now() - serT(x)) / 60000);
  if (Math.abs(d) > 240) { toast('Desvio de ' + d + ' min — demasiado grande. Confirma a série escolhida.'); render(); return; }
  setDelta(d); toast(serLbl(x) + ' a começar às ' + hhmm(Date.now()) + ' → ' + (d ? (d > 0 ? 'atrasada ' : 'adiantada ') + Math.abs(d) + ' min' : 'a horas') );
}
function deltaBox() {
  const d = deltaMin(), sm = d ? (d > 0 ? '+' : '−') + Math.abs(d) + ' min' : 'sem ajuste';
  const head = `<button class="adjh" onclick="adjOpen=!adjOpen;render()"><b>⏱ Ajuste de horário</b><span>${sm} ${adjOpen ? '▴' : '▾'}</span></button>`;
  if (!adjOpen) return `<div class="card adj">${head}</div>`;
  const L = seriesToday(), now = Date.now();
  // pré-seleciona a série prevista mais próxima da hora atual (com o desvio atual)
  let near = -1, bd = Infinity; L.forEach((x, j) => { const g = Math.abs(serT(x) + d * 60000 - now); if (g < bd) { bd = g; near = j; } });
  const opts = L.map((x, j) => `<option value="${j}">Prova ${x.ev} · Série ${x.heat}/${x.heats} · ${esc(serDesc(x))}</option>`).join('');
  const partial = !(prog().series && prog().series.length);
  return `<div class="card adj">${head}
   <p class="muted">Adiantada (−) ou atrasada (+) face ao programa. Todas as horas e contagens passam a contar com isto.</p>
   <p class="adjlbl">1 · Por minutos</p>
   <div class="adjrow"><button onclick="nudgeDelta(-5)">−5</button><button onclick="nudgeDelta(-1)">−1</button>
    <span class="adjx"><input type="number" inputmode="numeric" value="${d}" onchange="setDelta(this.value)"><small>min</small></span>
    <button onclick="nudgeDelta(1)">+1</button><button onclick="nudgeDelta(5)">+5</button></div>
   <div class="adjnow">${nowSeriesHtml()}${d ? ' <button class="sm" onclick="setDelta(0)">Repor</button>' : ''}</div>
   <p class="adjlbl">2 · Pela série que está a começar agora</p>
   <select onchange="pickSeries(this.value)"><option value="">Escolhe a prova/série que está a começar…</option>${opts}</select>
   ${near >= 0 ? `<p class="muted" style="margin:2px 0 8px">Mais provável agora: ${esc(serLbl(L[near]))}.</p>` : ''}
   ${partial ? '<p class="muted" style="margin:2px 0 8px">Só aparecem as séries com atletas do FC Porto. Para teres todas, volta a carregar o PDF do programa.</p>' : ''}
   <label>Alarme: avisar quantos minutos antes da prova<input type="number" min="0" max="120" inputmode="numeric" value="${alarmLead()}" onchange="S.alarmMin=Math.max(0,+this.value||0);save();render()"></label></div>`;
}
const isAndroid = /android/i.test(navigator.userAgent);
function alarmBtn(e, cls) {
  const at = tms(e) - alarmLead() * 60000;
  return `<button class="${cls || 'sm'}" onclick="setAlarm(${e.ev},'${e.lic}')">⏰ Alerta às ${hhmm(at)}</button>`;
}
function setAlarm(ev, lic) {
  const p = prog(), e = p && p.entries.find(x => x.ev === ev && x.lic === lic); if (!e) return;
  const at = tms(e) - alarmLead() * 60000, d = new Date(at), title = entryName(e) + ' · ' + e.key + ' (prova ' + e.ev + ', série ' + e.heat + ', pista ' + e.lane + ')';
  if (at < Date.now() - 30000) { toast('Essa hora já passou'); return; }
  shareIcs(e, title);
}
function icsDate(ms) { const d = new Date(ms), z = n => String(n).padStart(2, '0'); return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + 'T' + z(d.getHours()) + z(d.getMinutes()) + '00'; }
async function shareIcs(e, title) {
  const start = tms(e), lead = alarmLead();
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bancada FCP//PT', 'BEGIN:VEVENT', 'UID:' + Date.now() + '-' + e.ev + e.lic + '@bancada', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    'DTSTART:' + icsDate(start), 'DTEND:' + icsDate(start + 10 * 60000), 'SUMMARY:' + title.replace(/[,;]/g, ' '), 'BEGIN:VALARM', 'ACTION:AUDIO', 'TRIGGER:-PT' + lead + 'M', 'DESCRIPTION:' + title.replace(/[,;]/g, ' '), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' }), file = new File([blob], 'prova-' + e.ev + '.ics', { type: 'text/calendar;charset=utf-8' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; } } catch (x) { if (x && x.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  toast('Abre o ficheiro descarregado para o adicionar ao Calendário');
}
function entryName(e) { return S.athletes[e.lic] ? nm(e.lic) : Core.titleCase(e.name); }
const manualOf = (e) => S.results.find(r => r.l === e.lic && r.d === e.date && r.k === e.key && r.m === S.current && r.src === 'manual');
const resultOf = (e) => S.results.find(r => r.l === e.lic && r.d === e.date && r.k === e.key && r.m === S.current);
function entries(all) { const p = prog(); return p ? p.entries.filter(e => all ? Core.isFCP(e.club) : isFol(e.lic)).sort((a, b) => a.time.localeCompare(b.time) || a.lane - b.lane) : []; }
function rowHtml(e, now) {
  const t = tms(e), has = resultOf(e), past = t < now;
  return `<button class="row ${has ? 'done' : past ? 'past' : ''}" onclick="go('prova',{ev:${e.ev},lic:'${e.lic}'})">
   <div class="rt"><b>${hhmm(t)}</b><span class="cd" data-t="${t}" data-done="${has ? 1 : ''}">${has ? '✓' : Core.countdown(t - now)}</span></div>
   <div class="rb"><b>${esc(entryName(e))}</b><br><span>${esc(e.key)} · prova ${e.ev} · série ${e.heat}/${e.heats} · pista ${e.lane}${e.seed ? ' · insc. ' + fmt(e.seed) : ''}</span></div>
   ${has ? `<div class="rr">${fmt(has.t)}</div>` : ''}</button>`;
}
function vHome() {
  const p = prog();
  if (!p) return `<div class="card"><h2>Bem-vindo 👋</h2>
   <p>Para começares, carrega o <b>PDF do programa</b> da competição (o ficheiro com as séries e as pistas).</p>
   <button class="big" onclick="$('#f-prog').click()">📄 Carregar programa (PDF)</button>
   <p class="muted">Também podes consultar o histórico e comparar atletas em «Atletas» e «Comparar». Em «Dados» carregas o histórico e os resultados de torneios anteriores.</p></div>`;
  const now = Date.now(), L = entries(showAll), nx = L.find(e => tms(e) + 60000 > now && !resultOf(e));
  const noUrl = Core.noUrl;
  const sv = (S.addrs || {})[invKey()] || {}, loc = noUrl(p.venue || sv.loc), addr = noUrl(p.address || sv.addr), q = [loc, addr].filter(Boolean).join(', ') || [p.place, p.city].filter(Boolean).join(', ');
  const mapUrl = (p.maps && /^https?:\/\//i.test(p.maps)) ? p.maps : (q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '');
  let h = `<div class="meet"><b>${esc(p.name)}</b><br><span>${p.d1 ? '📅 ' + esc(Core.dataExtenso(p.d1, p.d2)) + '<br>' : ''}📍 ${esc(loc || p.place)}${addr ? ' · ' + esc(addr) : ''}<br>🏊 Piscina ${p.pool === 'L' ? 'longa (50 m)' : 'curta (25 m)'}</span>
   ${mapUrl ? `<a class="nav" href="${esc(mapUrl)}" target="_blank" rel="noopener">🧭 Navegar até lá (Google Maps)</a>` : ''}</div>`;
  if (nx) {
    const t = tms(nx), dl = deltaMin();
    h += `<button class="hero" onclick="go('prova',{ev:${nx.ev},lic:'${nx.lic}'})"><small>PRÓXIMA PROVA</small>
      <div class="big2 cd" data-t="${t}">${Core.countdown(t - now)}</div>
      <div><b>${esc(entryName(nx))}</b> vai nadar <b>${esc(nx.key)}</b></div>
      <div class="muted2">série ${nx.heat}/${nx.heats} · pista ${nx.lane} · às ${hhmm(t)}${dl ? ' <small>(programa ' + nx.time.slice(11, 16) + ', ' + (dl > 0 ? '+' : '−') + Math.abs(dl) + ' min)</small>' : ''}</div>
      <div class="muted2">${heroTarget(nx, p.pool || 'C')}</div></button>
      <div class="chips">${alarmBtn(nx, 'big wa')}</div>`;
  } else h += `<div class="card"><p>Sem mais provas pendentes para os atletas seguidos${L.length ? ' — vê abaixo os tempos por lançar.' : '.'}</p></div>`;
  h += deltaBox();
  h += `<div class="chips"><button class="${!showAll ? 'on' : ''}" onclick="showAll=false;render()">Os meus atletas</button><button class="${showAll ? 'on' : ''}" onclick="showAll=true;render()">Todo o FC Porto</button><button onclick="go('prog')">Programa completo</button><button onclick="openInvite()">✉️ Convite família</button></div>`;
  return h + (L.length ? L.map(e => rowHtml(e, now)).join('') : '<p class="muted">Nenhum atleta seguido nesta competição. Escolhe «Todo o FC Porto» e abre a prova de um atleta para o seguir.</p>');
}
function vProg() {
  const p = prog(); if (!p) return vHome();
  const evs = {}; p.entries.forEach(e => { (evs[e.ev] = evs[e.ev] || { e, l: [] }).l.push(e); });
  const now = Date.now();
  return `<button class="back" onclick="go('home')">← Voltar</button>` + Object.values(evs).sort((a, b) => a.e.ev - b.e.ev).map(g => `<h3>Prova ${g.e.ev} · ${g.e.sex} ${esc(g.e.key)} <small>${esc(g.e.cat)}</small></h3>` + g.l.sort((a, b) => a.time.localeCompare(b.time)).map(e => rowHtml(e, now)).join('')).join('');
}

// ---------- Detalhe de uma prova (dia da competição) ----------
const curE = () => { const p = prog(); return p && p.entries.find(e => e.ev === sub.ev && e.lic === sub.lic); };
function vProva() {
  const e = curE(); if (!e) return '<p>Prova não encontrada.</p>';
  const pool = prog().pool, hist = Core.history(S, e.lic, e.key, pool).filter(r => !(r.m === S.current && r.d === e.date)), an = Core.analyse(hist), t = tms(e), done = resultOf(e);
  const other = Core.analyse(Core.history(S, e.lic, e.key, pool === 'C' ? 'L' : 'C'));
  let h = `<button class="back" onclick="go('home')">← Voltar</button>
   <div class="card"><h2>${esc(entryName(e))}</h2><p><b>${esc(e.key)}</b> · ${e.sex} · prova ${e.ev}<br>Série ${e.heat}/${e.heats} · pista ${e.lane} · ${hhmm(t)}<br><span class="cd big3" data-t="${t}" data-done="${done ? 1 : ''}">${done ? '✓ feito' : Core.countdown(t - Date.now())}</span></p>
   <button class="sm" onclick="toggleFollow('${e.lic}')">${isFol(e.lic) ? '★ A seguir' : '☆ Seguir atleta'}</button>
   <button class="sm" onclick="go('athp',{lic:'${e.lic}'})">Ver ficha</button>
   ${done ? '' : alarmBtn(e)}
   <p class="muted">Tempo de inscrição: <b>${e.seed ? fmt(e.seed) : 'NT (sem tempo)'}</b></p></div>`;
  { const dq = dsqOf(e.lic, e.key); if (dq.length) h += `<div class="card dqw"><h3>⚠️ ${/^f/i.test(e.sex || '') ? 'Desclassificada' : 'Desclassificado'} ${dq.length === 1 ? 'uma vez' : dq.length + ' vezes'} nesta prova</h3>${dsqRows(dq.slice(0, 3), 1)}${dq.length > 3 ? `<p class="muted">+ ${dq.length - 3} em «Histórico» na ficha.</p>` : ''}</div>`; }
  h += `<div class="card"><h3>Resumo (piscina ${poolName(pool)})</h3>`;
  if (an) {
    h += `<div class="stats"><div><small>Melhor tempo</small><b>${fmt(an.best)}</b><i>${dmy(an.bestAt.d)}</i></div><div><small>Último</small><b>${fmt(an.last.t)}</b><i>${dmy(an.last.d)}</i></div><div><small>Média</small><b>${fmt(an.avg)}</b><i>${an.n} provas</i></div></div>`;
    if (e.seed) h += `<p>Inscrição vs melhor: ${e.seed <= an.best ? 'inscrito abaixo do melhor tempo' : 'inscrição ' + fmtSec(e.seed - an.best) + ' acima do melhor'}.</p>`;
    h += `<p>Desde o 1.º registo (${dmy(an.first.d)}): ${an.sinceFirst > 0 ? '<b class="ok">melhorou ' + fmtSec(an.sinceFirst) + '</b>' : an.sinceFirst < 0 ? 'mais lento ' + fmtSec(an.sinceFirst) : 'igual'}.${an.trend != null ? ' Últimos 3 vs 3 anteriores: ' + (an.trend > 0 ? '<b class="ok">▲ ' + fmtSec(an.trend) + ' mais rápido</b>' : an.trend < 0 ? '▼ ' + fmtSec(an.trend) + ' mais lento' : 'estável') + '.' : ''}</p>`;
    h += lineChart([{ name: nm(e.lic), pts: hist.slice(-8).map(r => ({ d: r.d, t: r.t })) }], done && done.t);
    h += histTable(hist.slice(-6));
  } else {
    h += '<p class="muted">Sem tempos registados nesta prova/piscina. O tempo de hoje fica como referência.</p>';
    const rel = {}; Core.bests(S, e.lic) && Object.entries(Core.bests(S, e.lic)).forEach(([k, o]) => { if (k !== e.key && stroke(k) === stroke(e.key) && o[pool]) rel[k] = o[pool].t; });
    const ks = Object.keys(rel); if (ks.length) h += '<p><b>Provas parecidas (melhores):</b> ' + ks.map(k => esc(k) + ' ' + fmt(rel[k])).join(' · ') + '</p>';
  }
  if (other) h += `<p class="muted">Piscina ${poolName(pool === 'C' ? 'L' : 'C')}: melhor ${fmt(other.best)} (${dmy(other.bestAt.d)}).</p>`;
  h += tacBlock(e, pool);
  h += `</div><div class="card"><h3>Tempo feito</h3><div class="inp"><input id="tin" inputmode="decimal" oninput="tinPrev()" placeholder="ex.: 25931 = 2:59.31 · 2831 = 28.31" value="${done ? fmt(done.t) : ''}" autocomplete="off"><button class="big" onclick="saveTime()">Guardar</button></div><div id="tprev" class="muted" style="min-height:1.4em">Só números: os 2 últimos são as centésimas, os 2 antes os segundos, o resto os minutos. Também podes usar ponto ou vírgula.</div>`;
  if (done) {
    h += `<pre id="msg">${esc(msgText(e))}</pre><div class="btns"><button class="big wa" onclick="shareWA()">WhatsApp</button><button class="big" onclick="shareN()">Partilhar…</button><button class="sm" onclick="copyMsg()">Copiar</button><button class="sm" onclick="openExport('${e.lic}','${S.current}')">📋 Linha para o Excel</button><button class="sm danger" onclick="delTime()">Apagar</button></div>`;
  }
  return h + '</div>';
}
// ---------- Desclassificações ----------
const dsqOf = (lic, key) => (S.dsq || []).filter(x => x.l === lic && (!key || x.k === key)).sort((a, b) => b.d.localeCompare(a.d));
function dsqRows(list, noKey) {
  return list.map(x => { const w = Core.dsqWhy(x.why), m = S.meets[x.m];
    return `<div class="dq"><b>${noKey ? dmy(x.d) : esc(x.k)}</b> <span class="muted">${noKey ? '' : '· ' + dmy(x.d)} · piscina ${x.c === 'L' ? '50 m' : '25 m'}${m ? ' · ' + esc(m.name) : ''}</span><br>${w ? esc(w) : '<span class="muted">Motivo não disponível (só vem nos ficheiros LXF/LEF).</span>'}</div>`; }).join('');
}
function dsqCard(lic) {
  const B = Core.bests(S, lic), l = dsqOf(lic).filter(x => !B[x.k] || !B[x.k][x.c]); if (!l.length) return '';
  return `<div class="card"><h3>⚠️ Desclassificações sem tempo registado (${l.length})</h3>${dsqRows(l)}</div>`;
}
function histTable(list, dsq) {
  const L = list.slice().reverse(), D = (dsq || []).slice();
  const items = L.map((x, i) => ({ x, p: L[i + 1] })).concat(D.map(x => ({ x, dq: 1 }))).sort((a, b) => b.x.d.localeCompare(a.x.d) || (a.dq ? 1 : 0) - (b.dq ? 1 : 0));
  return `<div class="tw"><table>${items.map(({ x, p, dq }) => {
    const mt = S.meets[x.m], mn = esc(mt ? mt.name : '');
    if (dq) { const w = Core.dsqWhy(x.why); return `<tr class="dqr"><td>${dmy(x.d)}</td><td colspan="3"><b class="bad">⚠️ Desclassificado</b>${mn ? ` <span class="muted">· ${mn}</span>` : ''}<br>${w ? esc(w) : '<span class="muted">Motivo não disponível</span>'}</td></tr>`; }
    const d = p ? x.t - p.t : null;
    return `<tr><td>${dmy(x.d)}</td><td class="c">${fmt(x.t)}</td><td class="${d == null ? '' : d < 0 ? 'ok' : d > 0 ? 'bad' : ''}">${d == null ? '' : (d < 0 ? '▲ ' : d > 0 ? '▼ ' : '= ') + fmtSec(d)}</td><td class="s">${mn}</td></tr>`; }).join('')}</table></div>`;
}
function ensureAthlete(e) {
  if (!S.athletes[e.lic]) S.athletes[e.lic] = { lic: e.lic, name: Core.titleCase(e.name), club: e.club, sex: e.sex === 'Femin.' ? 'F' : 'M' };
}
function meetIdOfProgram(p) { return Core.slug(p.name + ' ' + (p.d1 || '')); }
async function appUpdate() {
  if (AND) return toast('Na app Android instala o novo APK para atualizar.');
  if (!navigator.onLine) return toast('Sem internet: liga-te e tenta outra vez.');
  busy(true, 'A atualizar…');
  try {
    clearTimeout(saveT); try { await IDB.set('state', S); } catch (e) { try { localStorage.setItem('bancada_state', JSON.stringify(S)); } catch (_) {} }
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    // força o browser a ir buscar de novo cada ficheiro (ignora a cache HTTP de ~10 min do GitHub Pages)
    await Promise.all(['./', './index.html', './style.css', './core.js', './excel.js', './app.js', './tour.js', './sw.js'].map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  } catch (e) {}
  location.href = location.pathname + '?u=' + Date.now();
}
async function appVer() {
  try {
    const k = (await caches.keys()).filter(x => x.startsWith('bancada-')).sort((a, b) => parseInt(a.slice(9)) - parseInt(b.slice(9))).pop(), el = $('#app-ver'); if (!el) return;
    const mine = k ? k.replace('bancada-', '') : ''; el.textContent = mine ? 'Instalada neste telemóvel: ' + mine : '';
    if (!mine || !navigator.onLine || AND) return;
    const t = await (await fetch('sw.js', { cache: 'no-store' })).text(), m = /bancada-(v\d+)/.exec(t); if (!m) return;
    el.innerHTML = 'Instalada neste telemóvel: <b>' + mine + '</b> · Última disponível: <b>' + m[1] + '</b> ' + (parseInt(m[1].slice(1)) > parseInt(mine.slice(1)) ? '— <b class="bad">há uma versão mais recente: toca em «Atualizar agora»</b>' : '<span class="ok">✓ estás na mais recente</span>');
  } catch (e) {}
}
function tinPrev() { const t = Core.parseTime($('#tin').value); $('#tprev').innerHTML = t ? '= <b>' + (t >= 6000 ? Math.floor(t / 6000) + ' min ' : '') + Math.floor(t % 6000 / 100) + ' seg e ' + (t % 100) + ' centésimas</b> (' + fmt(t) + ')' : ($('#tin').value ? 'Não percebi este tempo' : ''); }
function saveTime() {
  const e = curE(), v = Core.parseTime($('#tin').value);
  if (!v) return toast('Tempo inválido. Exemplos: 28.31 · 28,31 · 1:45.84');
  const p = prog(); ensureAthlete(e);
  S.meets[S.current] = Object.assign(S.meets[S.current] || {}, { name: p.name, city: p.city, place: p.place, d1: p.d1, d2: p.d2, course: p.pool });
  S.results = S.results.filter(r => !(r.l === e.lic && r.d === e.date && r.k === e.key && r.c === p.pool));
  S.results.push({ l: e.lic, d: e.date, k: e.key, c: p.pool, t: v, m: S.current, src: 'manual', cat: e.cat || null });
  save(); render(); toast('Guardado ✓');
}
function delTime() { const e = curE(); S.results = S.results.filter(r => !(r.l === e.lic && r.d === e.date && r.k === e.key && r.m === S.current)); save(); render(); }
function msgText(e) { const r = resultOf(e), tl = tacText(e, r.c); return Core.message(first(e.lic) === e.lic ? entryName(e).split(' ')[0] : first(e.lic), e.key, r.t, Core.history(S, e.lic, e.key, r.c).filter(x => !(x.m === S.current && x.d === e.date)), e.seed) + tl + '\n\n' + prog().name; }
function shareWA() { const e = curE(), t = msgText(e); if (AND) return AND.whatsapp(t); window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank'); }
function shareN() { const t = msgText(curE()); if (AND) return AND.share(t); if (navigator.share) navigator.share({ text: t }).catch(() => {}); else copyText(t); }
function copyMsg() { copyText(msgText(curE())); }
function copyText(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copiado'), () => toast('Não foi possível copiar')); }

// ---------- Convite para a família ----------
let INV = {};
const invKey = () => Core.slug(prog().city || prog().name);
function invAthletes() {
  const p = prog(), seen = {}; p.entries.forEach(e => { seen[e.lic] = e; });
  return Object.values(seen).sort((x, y) => (isFol(y.lic) - isFol(x.lic)) || entryName(x).localeCompare(entryName(y)));
}
function openInvite() {
  const p = prog(); if (!p) return toast('Carrega primeiro o programa da competição.');
  const L = invAthletes(); if (!L.length) return toast('Não há atletas do FC Porto neste programa.');
  INV = { lic: (L.find(e => isFol(e.lic)) || L[0]).lic };
  $('#modal').innerHTML = `<div class="card"><h2>Convite para a família</h2>
   <label>Atleta<select id="iv-ath" onchange="invGen()">${L.map(e => `<option value="${e.lic}" ${e.lic === INV.lic ? 'selected' : ''}>${esc(entryName(e))}</option>`).join('')}</select></label>
   <label>Local (piscina)<input id="iv-loc" value="${esc(Core.noUrl(p.venue || ((S.addrs || {})[invKey()] || {}).loc || p.city || ''))}" oninput="invGen()" placeholder="ex.: Piscinas do Fluvial, Porto" autocomplete="off"></label>
   <label>Morada<input id="iv-addr" value="${esc(Core.noUrl(p.address || ((S.addrs || {})[invKey()] || {}).addr || ''))}" oninput="invGen()" placeholder="ex.: Rua …, 4000-000 Porto" autocomplete="off"></label>
   <label>Link do Google Maps (opcional)<input id="iv-map" value="${esc(p.maps || Core.urlIn(p.address) || '')}" oninput="invGen()" placeholder="https://maps.app.goo.gl/…" autocomplete="off"></label>
   <label>Mensagem (podes editar)<textarea id="iv-txt" rows="14"></textarea></label>
   <div class="btns"><button class="big wa" onclick="invWA()">WhatsApp</button><button class="big" onclick="invShare()">Partilhar…</button><button class="sm" onclick="copyText($('#iv-txt').value)">Copiar</button><button class="sm" onclick="exClose()">Fechar</button></div></div>`;
  $('#modal').classList.add('on'); invGen();
}
function invGen() {
  const p = prog(), lic = $('#iv-ath').value, addr = $('#iv-addr').value.trim(), loc = $('#iv-loc').value.trim(), map = $('#iv-map').value.trim(), es = p.entries.filter(e => e.lic === lic), e0 = es[0];
  S.addrs = S.addrs || {}; S.addrs[invKey()] = { loc, addr }; save();
  $('#iv-txt').value = Core.invite({ nome: first(lic) === lic ? entryName(e0).split(' ')[0] : first(lic), fem: /^f/i.test(e0.sex || ''), meet: p.name, place: loc, addr, map, d1: p.d1, d2: p.d2,
    events: es.map(e => ({ date: e.time.slice(0, 10), time: e.time.slice(11, 16), key: e.key })) });
}
function invWA() { const t = $('#iv-txt').value; if (AND) return AND.whatsapp(t); window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank'); }
function invShare() { const t = $('#iv-txt').value; if (AND) return AND.share(t); if (navigator.share) navigator.share({ text: t }).catch(() => {}); else copyText(t); }

// ---------- Excel por atleta (partilhar / descarregar) ----------
let XL = { sel: [], model: null };
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const nComps = l => new Set(S.results.filter(r => r.l === l).map(r => r.m)).size;
function openXlsx() {
  if (AND) return toast('Esta opção precisa de internet: abre a app pelo endereço no Chrome.');
  XL.sel = []; XL.q = '';
  $('#modal').innerHTML = `<div class="card"><h2>📊 Excel dos atletas</h2>
   <p class="muted">Cria um ficheiro Excel com os separadores de cada atleta (Registo, Resumo e Bancada), já preenchido com os tempos que a app tem, e partilha-o por WhatsApp, e-mail, OneDrive, Google Drive…</p>
   <div id="xl-sel"></div><label>Procurar atleta<input id="xl-q" oninput="xlSug()" placeholder="escreve o nome…" autocomplete="off"></label><div id="xl-sug"></div>
   <p class="muted">O Excel calcula o resumo e o TAC ao abrir (em pré-visualizações do WhatsApp ou do Drive pode aparecer em branco: abre no Excel ou no Google Sheets). Desclassificações, estafetas e parciais não vêm da app: acrescenta-os no Excel.</p>
   <div class="btns"><button class="big wa" onclick="xlGo(true)">📤 Gerar e partilhar</button><button class="big" onclick="xlGo(false)">⬇ Descarregar</button><button class="sm" onclick="exClose()">Fechar</button></div></div>`;
  $('#modal').classList.add('on'); xlRender(); xlSug();
}
function xlRender() {
  $('#xl-sel').innerHTML = XL.sel.length ? XL.sel.map(l => `<div class="row" style="cursor:default"><div class="rb"><b>${esc(nm(l))}</b><br><span>${esc((S.athletes[l] || {}).club || '')} · ${nComps(l)} competições</span></div><button class="sm danger" onclick="XL.sel=XL.sel.filter(x=>x!=='${l}');xlRender()">✕</button></div>`).join('') : '<p class="muted">Escolhe abaixo os atletas que queres no Excel.</p>';
}
function xlSug() {
  const q = Core.norm($('#xl-q').value);
  const L = Object.values(S.athletes).filter(a => !XL.sel.includes(a.lic) && (q.length < 2 ? isFol(a.lic) : Core.norm(a.name + ' ' + (a.disp || '')).includes(q)) && nComps(a.lic)).sort((x, y) => (isFol(y.lic) - isFol(x.lic)) || nm(x.lic).localeCompare(nm(y.lic))).slice(0, q.length < 2 ? 12 : 8);
  $('#xl-sug').innerHTML = L.map(a => `<button class="sm" onclick="XL.sel.push('${a.lic}');$('#xl-q').value='';$('#xl-sug').innerHTML='';xlRender()">+ ${esc(nm(a.lic))} <span class="muted">${esc(a.club || '')}${a.birth ? ' · ' + a.birth.slice(0, 4) : ''}</span></button>`).join('') || '<p class="muted">Nenhum atleta com tempos encontrado.</p>';
}
async function xlGo(share) {
  if (!XL.sel.length) return toast('Escolhe pelo menos um atleta.');
  busy(true, 'A montar o Excel…'); await new Promise(r => setTimeout(r, 60));
  try {
    if (!XL.model) { const r = await fetch('dados/modelo/modelo_atleta.zip'); if (!r.ok) throw new Error('Não consegui obter o modelo do Excel. Precisas de internet.'); XL.model = await r.arrayBuffer(); }
    const out = await XlsxFam.build({ S, Core, JSZip, model: XL.model, lics: XL.sel, tac: TAC });
    const blob = await out.zip.generateAsync({ type: 'blob', mimeType: XLSX_MIME, compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const f1 = l => Core.slug(first(l)).replace(/-/g, '_').replace(/^./, c => c.toUpperCase());
    const name = 'Natacao_' + (XL.sel.length <= 2 ? XL.sel.map(f1).join('_') : XL.sel.length + '_atletas') + '.xlsx';
    busy(false);
    if (share) await shareXlsx(blob, name); else saveBlob(blob, name);
  } catch (e) { busy(false); toast(e.message || 'Erro ao criar o Excel'); }
}
function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); toast('Ficheiro «' + name + '» guardado nas transferências.'); }
async function shareXlsx(blob, name) {
  const file = new File([blob], name, { type: XLSX_MIME });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  saveBlob(blob, name); toast('Este navegador não partilha ficheiros: ficou nas transferências (abre-o e partilha a partir daí).');
}

// ---------- TAC: distância aos tempos de acesso (Zonal e Nacional) ----------
let TAC = null;
const tacCell = (x, withBest) => (x.best == null ? '<span class="muted">sem tempo</span>'
  : x.delta <= 0 ? `<b class="ok">✓ margem ${fmtSec(-x.delta)}</b>` : `<b style="color:#d97706">faltam ${fmtSec(x.delta)}</b>`)
  + `<br><span class="muted">TAC ${fmt(x.tac)}${withBest && x.best != null ? '<br>tem ' + fmt(x.best) : ''}</span>`;
const tacGroup = l => TAC && S.athletes[l] ? Core.tacGroupOf(TAC, S.athletes[l].birth) : null;
function tacTab(l) {
  const a = S.athletes[l];
  if (!TAC) return '<div class="card"><p class="muted">As tabelas de TAC ainda não carregaram. Abre a app com internet pelo menos uma vez.</p></div>';
  if (!a.sex) return '<div class="card"><p class="muted">Falta o sexo deste atleta para escolher a tabela de TAC.</p></div>';
  const grp = sub.tg || tacGroup(l) || 'Inf B', pool = sub.tp || 'C', sex = /^f/i.test(a.sex) ? 'F' : 'M';
  const keys = Object.keys(TAC.tac[pool][sex]).sort((x, y) => Core.evOrder(x) - Core.evOrder(y));
  const rows = keys.map(k => ({ k, ev: Core.tacEval(S, TAC, l, k, pool, grp) })).filter(r => r.ev.length);
  const cats = TAC.groups[grp].map(id => TAC.cats.find(c => c.id === id));
  return `<div class="card"><label>Escalão para o TAC<select onchange="sub.tg=this.value;render()">${Object.keys(TAC.groups).map(g => `<option ${g === grp ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
   <div class="chips"><button class="${pool === 'C' ? 'on' : ''}" onclick="sub.tp='C';render()">Piscina curta</button><button class="${pool === 'L' ? 'on' : ''}" onclick="sub.tp='L';render()">Piscina longa</button></div>
   ${tacGroup(l) && tacGroup(l) !== grp ? `<p class="muted">Pelo ano de nascimento seria «${esc(tacGroup(l))}».</p>` : ''}
   <div class="tw"><table class="tt"><tr><th>Prova</th><th>Melhor</th>${cats.map(c => `<th>${esc(c.short)}</th>`).join('')}</tr>
   ${rows.map(r => { const bs = [...new Set(r.ev.map(x => x.best))], same = bs.length === 1; return `<tr><td><b>${esc(r.k)}</b></td><td>${same && bs[0] != null ? '<b>' + fmt(bs[0]) + '</b>' : '<span class="muted">—</span>'}</td>${cats.map(c => { const x = r.ev.find(y => y.id === c.id); return `<td>${x ? tacCell(x, !same) : '<span class="muted">—</span>'}</td>`; }).join('')}</tr>`; }).join('') || '<tr><td class="muted">Sem TAC nesta piscina.</td></tr>'}</table></div>
   <p class="muted">Conta o melhor tempo individual na mesma piscina, obtido dentro da janela de cada campeonato:<br>${cats.map(c => `• <b>${esc(c.short)}</b> (${esc(c.comp)}): de ${dmy(c.from)} a ${dmy(c.to)}`).join('<br>')}</p>
   <p class="muted">Fonte: ${esc(TAC.source)}.</p></div>`;
}
function tacBlock(e, pool) {
  const grp = tacGroup(e.lic); if (!grp) return '';
  const ev = Core.tacEval(S, TAC, e.lic, e.key, pool, grp); if (!ev.length) return '';
  return `<p><b>🎯 TAC ${esc(grp)}</b> <span class="muted">(piscina ${poolName(pool)})</span><br>${ev.map(x => `<b>${esc(x.short)}:</b> ${x.best == null ? 'sem tempo válido · TAC ' + fmt(x.tac) : x.delta <= 0 ? '<span class="ok">✓ conseguido (margem ' + fmtSec(-x.delta) + ')</span> · TAC ' + fmt(x.tac) : 'faltam <b>' + fmtSec(x.delta) + '</b> · TAC ' + fmt(x.tac) + ' · melhor válido ' + fmt(x.best)}`).join('<br>')}</p>`;
}
// Quadro «Próxima prova»: tempo a bater (melhor pessoal na piscina) + TAC Zonal e Nacional
function heroTarget(e, pool) {
  const an = Core.analyse(Core.history(S, e.lic, e.key, pool).filter(r => !(r.m === S.current && r.d === e.date)));
  const best = an ? an.best : e.seed || null;
  let s = 'Tempo a bater <b>' + (best ? fmt(best) : '—') + '</b>' + (!an && e.seed ? ' <small>(inscrição)</small>' : '');
  const grp = tacGroup(e.lic), ev = grp ? Core.tacEval(S, TAC, e.lic, e.key, pool, grp) : [];
  const one = (kind, lbl) => { const xs = ev.filter(x => x.kind === kind); return xs.map(x => `TAC ${xs.length > 1 ? esc(x.short) : lbl} <b>${fmt(x.tac)}</b>${x.delta != null && x.delta <= 0 ? ' ✓' : ''}`); };
  const tl = [...one('Z', 'Zonal'), ...one('N', 'Nacional')];
  return s + (tl.length ? ' · ' + tl.join(' · ') : '');
}
function tacText(e, pool) {
  const grp = tacGroup(e.lic); if (!grp) return '';
  const ln = Core.tacLines(Core.tacEval(S, TAC, e.lic, e.key, pool, grp), grp);
  return ln.length ? '\n' + ln.join('\n') : '';
}
try { fetch('dados/tac/' + Core.season(new Date().toISOString().slice(0, 10)).replace('/', '-') + '.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { TAC = j; if (view === 'athp' || view === 'prova') render(); } }).catch(() => {}); } catch (e) {}

// ---------- Épocas anteriores (pacotes publicados no GitHub) ----------
let PG = [], PGNEW = 0, PGFRESH = 0; // programas publicados: lista, atualizados e ainda não importados
let PKNEW = 0; // épocas já importadas que mudaram no GitHub
async function packsCheck() {
  if (AND || !/^https?:/.test(location.protocol) || !navigator.onLine) return;
  try {
    const r = await fetch('dados/epocas/index.json', { cache: 'no-cache' }); if (!r.ok) return;
    const L = (await r.json()).epocas || [], n = L.filter(e => S.packs && S.packs[e.season] && S.packs[e.season].updated !== e.updated).length;
    try { const pr = await fetch('dados/programas/index.json', { cache: 'no-cache' }); if (pr.ok) { const P = (await pr.json()).programas || []; PG = P; const nn = P.filter(e => S.progPacks && S.progPacks[e.id] && S.progPacks[e.id].updated !== e.updated).length, nw = P.filter(e => !S.progPacks || !S.progPacks[e.id]).length; if (nn !== PGNEW || nw !== PGFRESH) { PGNEW = nn; PGFRESH = nw; if (view === 'data') render(); if (nn) toast(nn === 1 ? 'Há um programa atualizado: Dados → Programas de competições' : `Há ${nn} programas atualizados: Dados → Programas de competições`); } } } catch (e) {}
    document.querySelector('nav button[data-v=data]').classList.toggle('dot', n > 0 || PGNEW > 0);
    if (n !== PKNEW) { PKNEW = n; document.querySelector('nav button[data-v=data]').classList.toggle('dot', n > 0 || PGNEW > 0); if (view === 'data') render(); if (n) toast(n === 1 ? 'Há tempos novos de uma época: Dados → Tempos de épocas anteriores' : `Há tempos novos em ${n} épocas: Dados → Tempos de épocas anteriores`); }
  } catch (e) {}
}
const PACK_DIR = 'dados/epocas/';
let PK = [];
async function openPacks() {
  if (AND) return toast('Esta opção precisa de internet: abre a app pelo endereço no Chrome.');
  $('#modal').innerHTML = '<div class="card"><h2>📚 Tempos de épocas anteriores</h2><p class="muted">A carregar a lista…</p><div class="btns"><button class="sm" onclick="exClose()">Fechar</button></div></div>';
  $('#modal').classList.add('on');
  try { const r = await fetch(PACK_DIR + 'index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); PK = (await r.json()).epocas || []; packsRender(); }
  catch (e) { $('#modal').innerHTML = '<div class="card"><h2>📚 Tempos de épocas anteriores</h2><p class="bad">Não consegui obter a lista. Precisas de internet e de abrir a app pelo endereço do navegador.</p><div class="btns"><button class="sm" onclick="exClose()">Fechar</button></div></div>'; }
}
function packsRender() {
  S.packs = S.packs || {};
  const cur = Core.season(new Date().toISOString().slice(0, 10)), st = e => !S.packs[e.season] ? 'new' : S.packs[e.season].updated === e.updated ? 'ok' : 'upd';
  const pend = PK.filter(e => st(e) !== 'ok');
  $('#modal').innerHTML = `<div class="card"><h2>📚 Tempos de épocas anteriores</h2>
   <p class="muted">Resultados oficiais da ANNP já tratados, época a época. Os tempos juntam-se ao que já tens; nada é apagado nem duplicado.</p>
   ${PK.length ? PK.map(e => { const s = st(e); return `<div class="row" style="cursor:default"><div class="rb"><b>${esc(e.season)}</b>${e.season === cur ? ' <span class="muted">(em curso)</span>' : ''}<br><span>${e.results.toLocaleString('pt-PT')} tempos · ${e.athletes} atletas · ${e.meets} competições · ${Math.round(e.bytes / 1024)} KB</span></div>
     ${s === 'ok' ? '<div class="rr">✓</div>' : `<button class="sm" onclick="packImport('${e.season}')">${s === 'upd' ? 'Atualizar' : 'Importar'}</button>`}</div>`; }).join('') : '<p class="muted">Ainda não há épocas publicadas.</p>'}
   <div class="btns">${pend.length > 1 ? '<button class="big" onclick="packImport()">Importar todas</button>' : ''}<button class="sm" onclick="exClose()">Fechar</button></div></div>`;
}
async function packImport(season) {
  const L = season ? PK.filter(e => e.season === season) : PK.filter(e => !S.packs[e.season] || S.packs[e.season].updated !== e.updated);
  busy(true, 'A importar…'); let addR = 0, addA = 0, addD = 0;
  try {
    for (const e of L) {
      const r = await fetch(PACK_DIR + e.file, { cache: 'no-cache' }); if (!r.ok) throw new Error('Não consegui descarregar ' + e.season);
      const m = Core.mergePack(S, await r.json()); addR += m.addR; addA += m.addA; addD += m.addD; S.packs[e.season] = { updated: e.updated };
    }
    pruneMeets(); save(); busy(false); packsCheck(); packsRender(); render(); toast(`${addR.toLocaleString('pt-PT')} tempos novos, ${addD} desclassificações e ${addA} atletas novos ✓`);
  } catch (e) { busy(false); save(); packsRender(); toast(e.message || 'Erro ao importar'); }
}

// ---------- Programas de competições (pacotes publicados no GitHub) ----------
const PROG_DIR = 'dados/programas/';
async function openProgs() {
  if (AND) return toast('Esta opção precisa de internet: abre a app pelo endereço no Chrome.');
  $('#modal').innerHTML = '<div class="card"><h2>📅 Programas de competições</h2><p class="muted">A carregar a lista…</p><div class="btns"><button class="sm" onclick="exClose()">Fechar</button></div></div>';
  $('#modal').classList.add('on');
  try { const r = await fetch(PROG_DIR + 'index.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); PG = (await r.json()).programas || []; progsRender(); }
  catch (e) { $('#modal').innerHTML = '<div class="card"><h2>📅 Programas de competições</h2><p class="bad">Não consegui obter a lista. Precisas de internet e de abrir a app pelo endereço do navegador.</p><div class="btns"><button class="sm" onclick="exClose()">Fechar</button></div></div>'; }
}
function progsRender() {
  S.progPacks = S.progPacks || {};
  const st = e => !S.progPacks[e.id] ? 'new' : S.progPacks[e.id].updated === e.updated ? 'ok' : 'upd';
  $('#modal').innerHTML = `<div class="card"><h2>📅 Programas de competições</h2>
   <p class="muted">Programas oficiais já tratados (só as entradas do FC Porto). Ao importar, a competição fica ativa. O ajuste de horário que tiveres feito mantém-se.</p>
   ${PG.length ? PG.map(e => { const s = st(e); return `<div class="row" style="cursor:default"><div class="rb"><b>${esc(e.name)}</b><br><span>${esc(Core.dataExtenso(e.d1, e.d2))}${e.place ? ' · ' + esc(e.place) : ''} · ${e.entries} entradas · ${e.athletes} atletas${S.current === e.id ? ' · <b>ativa</b>' : ''}</span></div>
     ${s === 'ok' ? `<button class="sm" onclick="progImport('${e.id}')">Abrir</button>` : `<button class="sm" onclick="progImport('${e.id}')">${s === 'upd' ? 'Atualizar' : 'Importar'}</button>`}</div>`; }).join('') : '<p class="muted">Ainda não há programas publicados.</p>'}
   <div class="btns"><button class="sm" onclick="exClose()">Fechar</button></div></div>`;
}
function applyProgramPack(j, mark) {
  const id = j.id || Core.slug(j.name + ' ' + (j.d1 || '')), p = Core.openProgramPack(j), old = S.programs[id];
  resolveSynthetic(p.entries.map(e => ({ lic: e.lic, name: e.name, club: e.club })));
  S.programs[id] = Object.assign({}, p, old ? { pool: old.pool || p.pool, delta: old.delta } : {});
  if (mark !== false) { S.progPacks = S.progPacks || {}; S.progPacks[id] = { updated: j.updated }; }
  S.current = id; return { id, n: p.entries.length, fol: p.entries.filter(e => isFol(e.lic)).length };
}
async function progImport(id) {
  const e = PG.find(x => x.id === id); if (!e) return;
  busy(true, 'A importar…');
  try {
    const r = await fetch(PROG_DIR + e.file, { cache: 'no-cache' }); if (!r.ok) throw new Error('Não consegui descarregar o programa');
    const m = applyProgramPack(await r.json()); pruneMeets(); save(); busy(false); packsCheck(); exClose(); go('home');
    toast(`${m.n} entradas do FC Porto (${m.fol} dos seguidos) ✓`);
  } catch (x) { busy(false); toast(x.message || 'Erro ao importar'); }
}

// ---------- Atletas ----------
function athRows() {
  const q = Core.norm(sub.q || ''), f = sub.f || 'fol';
  const arr = Object.values(S.athletes).map(a => ({ a, n: S.results.filter(r => r.l === a.lic).length }));
  let L = arr.filter(x => f === 'all' || (f === 'fcp' && Core.isFCP(x.a.club)) || (f === 'fol' && isFol(x.a.lic)));
  if (q) L = arr.filter(x => Core.norm(x.a.name + ' ' + (x.a.disp || '') + ' ' + x.a.lic).includes(q));
  // seguidos primeiro, pela ordem que escolheste (os novos vão para o fim); os outros por ordem alfabética
  L.sort((x, y) => { const ix = S.follow.indexOf(x.a.lic), iy = S.follow.indexOf(y.a.lic); return ix >= 0 && iy >= 0 ? ix - iy : (iy >= 0) - (ix >= 0) || nm(x.a.lic).localeCompare(nm(y.a.lic)); });
  return L;
}
const canReorder = () => (sub.f || 'fol') === 'fol' && !sub.q;
function vAthletes() {
  const f = sub.f || 'fol';
  return `<div class="card"><h2>Atletas</h2><input id="q" placeholder="Procurar nome ou licença…" value="${esc(sub.q || '')}" oninput="sub.q=this.value;renderList()" autocomplete="off">
   <div class="chips"><button class="${f === 'fol' ? 'on' : ''}" onclick="sub.f='fol';render()">Seguidos</button><button class="${f === 'fcp' ? 'on' : ''}" onclick="sub.f='fcp';render()">FC Porto</button><button class="${f === 'all' ? 'on' : ''}" onclick="sub.f='all';render()">Todos</button></div>
   <div id="aord"></div></div>
   <div id="alist">${athList(athRows())}</div>`;
}
// Arrastar para mudar a ordem dos seguidos (rato ou dedo, pela pega ⠿)
let DRAG = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('.grip'); if (!g) return;
  const row = g.closest('.aw'), r = row.getBoundingClientRect();
  DRAG = { row, grab: e.clientY - r.top, y: e.clientY, id: e.pointerId, timer: setInterval(dragScroll, 30) };
  try { g.setPointerCapture(e.pointerId); } catch (_) {}
  row.classList.add('drag'); e.preventDefault();
});
document.addEventListener('pointermove', e => { if (!DRAG || e.pointerId !== DRAG.id) return; DRAG.y = e.clientY; dragUpdate(); e.preventDefault(); }, { passive: false });
function dragUpdate() {
  const { row, grab, y } = DRAG, list = row.parentElement;
  row.style.transform = 'none';
  for (let guard = 0; guard < 40; guard++) { // troca de lugar com os vizinhos quando o centro do cartão passa o centro deles
    const r = row.getBoundingClientRect(), c = y - grab + r.height / 2, prev = row.previousElementSibling, next = row.nextElementSibling;
    const pc = prev && prev.classList.contains('aw') ? prev.getBoundingClientRect() : null, nc = next && next.classList.contains('aw') ? next.getBoundingClientRect() : null;
    if (pc && c < pc.top + pc.height / 2) list.insertBefore(row, prev);
    else if (nc && c > nc.top + nc.height / 2) list.insertBefore(next, row);
    else break;
  }
  const r = row.getBoundingClientRect(); row.style.transform = `translateY(${y - grab - r.top}px)`;
}
function dragScroll() { if (!DRAG) return; const h = innerHeight; if (DRAG.y < 110) scrollBy(0, -12); else if (DRAG.y > h - 130) scrollBy(0, 12); else return; dragUpdate(); }
function dragEnd(e) {
  if (!DRAG || (e && e.pointerId !== DRAG.id)) return;
  clearInterval(DRAG.timer); const row = DRAG.row; row.classList.remove('drag'); row.style.transform = ''; DRAG = null;
  const order = [...document.querySelectorAll('#alist .aw')].map(x => x.dataset.l);
  if (order.length === S.follow.length && order.join() !== S.follow.join()) { S.follow = order; save(); }
}
document.addEventListener('pointerup', dragEnd); document.addEventListener('pointercancel', dragEnd);
function sortFolAZ() { S.follow.sort((x, y) => nm(x).localeCompare(nm(y))); save(); renderList(); toast('Seguidos por ordem alfabética'); }
function athList(L) {
  if (!L.length) return '<p class="muted">Sem atletas. Carrega o histórico ou os resultados de um torneio em «Dados».</p>';
  const mv = canReorder() && S.follow.length > 1;
  return L.slice(0, 120).map(x => (mv ? `<div class="aw" data-l="${x.a.lic}">` : '') + `<button class="ai" onclick="go('athp',{lic:'${x.a.lic}'})"><span><b>${isFol(x.a.lic) ? '★ ' : ''}${esc(nm(x.a.lic))}</b><br><small>${esc(x.a.club || '')}${yob(x.a.lic) ? ' · ' + yob(x.a.lic) : ''}${escOf(x.a.lic) ? ' · ' + escOf(x.a.lic) : ''}</small></span><small>${x.n} tempos</small></button>` + (mv ? `<div class="grip" data-l="${x.a.lic}" aria-label="Arrastar para mudar a ordem">⠿</div></div>` : '')).join('') + (L.length > 120 ? `<p class="muted c">A mostrar 120 de ${L.length}. Usa a pesquisa.</p>` : '');
}
function renderList() { // atualiza só a lista (mantém o foco na caixa de pesquisa)
  $('#alist').innerHTML = athList(athRows());
  const o = $('#aord'); if (o) o.innerHTML = canReorder() && S.follow.length > 1 ? '<p class="muted">Arrasta a pega ⠿ para mudar a ordem dos seguidos. Os novos vão para o fim.</p><button class="sm" onclick="sortFolAZ()">A–Z Ordenar por nome</button>' : '';
}
function vAthPage() {
  const l = sub.lic, a = S.athletes[l]; if (!a) return '<p>Atleta não encontrado.</p>';
  const tab = sub.tab || 'best', B = Core.bests(S, l), n = S.results.filter(r => r.l === l).length;
  let h = `<button class="back" onclick="go('ath')">← Atletas</button><div class="card"><h2>${esc(nm(l))}</h2><p class="muted">${esc(a.club || '')}${a.birth ? ' · nasc. ' + a.birth.slice(0, 4) : ''}${escOf(l) ? ' · ' + escOf(l) : ''} · lic. ${esc(l)} · ${n} tempos</p>
   <div class="btns"><button class="sm" onclick="toggleFollow('${l}')">${isFol(l) ? '★ A seguir' : '☆ Seguir'}</button><button class="sm" onclick="addCmp('${l}')">⚖️ Comparar</button></div></div>
   <div class="tabs"><button class="${tab === 'best' ? 'on' : ''}" onclick="sub.tab='best';render()">Melhores</button><button class="${tab === 'hist' ? 'on' : ''}" onclick="sub.tab='hist';render()">Histórico</button><button class="${tab === 'meets' ? 'on' : ''}" onclick="sub.tab='meets';render()">Competições</button><button class="${tab === 'tac' ? 'on' : ''}" onclick="sub.tab='tac';render()">TAC</button></div>`;
  if (tab === 'best') {
    const ks = Object.keys(B).sort((x, y) => Core.evOrder(x) - Core.evOrder(y));
    h += ks.length ? `<div class="card tw"><table><tr><th>Prova</th><th>Piscina curta</th><th>Piscina longa</th></tr>${ks.map(k => `<tr onclick="go('athp',{lic:'${l}',tab:'hist',key:'${k}',c:'${B[k].C ? 'C' : 'L'}'})"><td><b>${esc(k)}</b></td>${['C', 'L'].map(c => B[k][c] ? `<td><b>${fmt(B[k][c].t)}</b><br><span class="muted">${dmy(B[k][c].d)}</span></td>` : '<td class="muted">—</td>').join('')}</tr>`).join('')}</table><p class="muted">Toca numa prova para ver todos os tempos.</p></div>` : '<p class="muted">Ainda sem tempos. Carrega o histórico ou resultados em «Dados».</p>';
  } else if (tab === 'hist') {
    const ks = Object.keys(B).sort((x, y) => Core.evOrder(x) - Core.evOrder(y)); if (!ks.length) return h + '<p class="muted">Ainda sem tempos.</p>' + dsqCard(l);
    const key = sub.key && B[sub.key] ? sub.key : ks[0], c = sub.c && B[key][sub.c] ? sub.c : (B[key].C ? 'C' : 'L');
    const hist = Core.history(S, l, key, c), an = Core.analyse(hist);
    h += `<div class="card"><div class="inp"><select onchange="sub.key=this.value;sub.c=null;render()">${ks.map(k => `<option ${k === key ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><select onchange="sub.c=this.value;render()"><option value="C" ${c === 'C' ? 'selected' : ''}>Curta</option><option value="L" ${c === 'L' ? 'selected' : ''}>Longa</option></select></div>`;
    h += an ? `<div class="stats"><div><small>Melhor</small><b>${fmt(an.best)}</b><i>${dmy(an.bestAt.d)}</i></div><div><small>Último</small><b>${fmt(an.last.t)}</b><i>${dmy(an.last.d)}</i></div><div><small>Média</small><b>${fmt(an.avg)}</b><i>${an.n} provas</i></div></div>` + lineChart([{ name: nm(l), pts: hist.map(r => ({ d: r.d, t: r.t })) }]) + histTable(hist, dsqOf(l, key).filter(x => x.c === c)) : '<p class="muted">Sem tempos nesta prova/piscina.</p>';
    h += '</div>' + dsqCard(l);
  } else if (tab === 'tac') {
    h += tacTab(l);
  } else {
    const ms = {}; S.results.filter(r => r.l === l).forEach(r => { (ms[r.m] = ms[r.m] || []).push(r); });
    const ids = Object.keys(ms).sort((x, y) => ((S.meets[y] || {}).d1 || '').localeCompare((S.meets[x] || {}).d1 || ''));
    h += ids.length ? ids.map(id => { const m = S.meets[id] || {}; return `<div class="card"><b>${esc(m.name || id)}</b><br><span class="muted">${dmy(m.d1)}${m.d2 && m.d2 !== m.d1 ? ' – ' + dmy(m.d2) : ''} · ${esc(m.city || '')} · ${ms[id].length} tempos</span><br>` + ms[id].sort((x, y) => Core.evOrder(x.k) - Core.evOrder(y.k)).map(r => `${esc(r.k)} <b>${fmt(r.t)}</b>`).join(' · ') + `<br><button class="sm" onclick="openExport('${l}','${id}')">📋 Linha para o Excel</button></div>`; }).join('') : '<p class="muted">Sem competições.</p>';
  }
  return h;
}

// ---------- Comparar ----------
function addCmp(l) { sub = sub.cmp ? sub : {}; S.cmp = S.cmp || []; if (!S.cmp.includes(l) && S.cmp.length < 4) S.cmp.push(l); else if (S.cmp.length >= 4) toast('No máximo 4 atletas.'); save(); go('cmp'); }
function rmCmp(l) { S.cmp = (S.cmp || []).filter(x => x !== l); save(); render(); }
function vCompare() {
  const C = S.cmp || [], q = Core.norm(sub.q || '');
  let h = `<div class="card"><h2>Comparar atletas</h2><div>${C.map(l => `<span class="pill">${esc(nm(l))}<button onclick="rmCmp('${l}')">×</button></span>`).join('') || '<span class="muted">Escolhe 2 a 4 atletas.</span>'}</div>`;
  if (C.length < 4) {
    h += `<input id="q" placeholder="Adicionar atleta (nome)…" value="${esc(sub.q || '')}" oninput="sub.q=this.value;renderCmpList()" autocomplete="off"><div id="clist">${cmpList(q)}</div>`;
  }
  h += '</div>';
  if (C.length < 2) return h + '<p class="muted">Dica: os teus atletas seguidos aparecem logo na lista. Para comparar com amigos de outros clubes, carrega os resultados do torneio em «Dados».</p>';
  const keys = [...new Set(C.flatMap(l => Object.keys(Core.bests(S, l))))].sort((x, y) => Core.evOrder(x) - Core.evOrder(y));
  const key = sub.key && keys.includes(sub.key) ? sub.key : (keys.find(k => C.every(l => Core.bests(S, l)[k])) || keys[0]), c = sub.c || 'C';
  h += `<div class="card"><div class="inp"><select onchange="sub.key=this.value;render()">${keys.map(k => `<option ${k === key ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><select onchange="sub.c=this.value;render()"><option value="C" ${c === 'C' ? 'selected' : ''}>Curta</option><option value="L" ${c === 'L' ? 'selected' : ''}>Longa</option></select></div>`;
  const ser = C.map((l, i) => ({ name: nm(l), color: COLORS[i], l, hist: Core.history(S, l, key, c) }));
  const bestAll = Math.min(...ser.map(s => s.hist.length ? Math.min(...s.hist.map(r => r.t)) : Infinity));
  h += `<div class="tw"><table><tr><th>Atleta</th><th>Melhor</th><th>Último</th><th>Nº</th><th>vs melhor</th></tr>${ser.map(s => { const an = Core.analyse(s.hist); return `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${s.color}"></i> <b>${esc(first(s.l))}</b> <span class="muted">${yob(s.l)}</span></td>${an ? `<td class="c ${an.best === bestAll ? 'win' : ''}">${fmt(an.best)}</td><td>${fmt(an.last.t)}</td><td>${an.n}</td><td>${an.best === bestAll ? '—' : '+' + fmtSec(an.best - bestAll)}</td>` : '<td colspan="4" class="muted">sem tempos</td>'}</tr>`; }).join('')}</table></div>`;
  h += lineChart(ser.filter(s => s.hist.length).map(s => ({ name: s.name, color: s.color, pts: s.hist.map(r => ({ d: r.d, t: r.t })) }))) + '</div>';
  // matriz de melhores tempos
  const ks = keys.filter(k => C.some(l => Core.bests(S, l)[k] && Core.bests(S, l)[k][c]));
  h += `<div class="card tw"><h3>Todos os melhores tempos (piscina ${poolName(c)})</h3><table><tr><th>Prova</th>${C.map(l => `<th>${esc(first(l))}</th>`).join('')}</tr>${ks.map(k => { const ts = C.map(l => { const b = Core.bests(S, l)[k]; return b && b[c] ? b[c].t : null; }); const m = Math.min(...ts.filter(Boolean)); return `<tr><td><b>${esc(k)}</b></td>${ts.map(t => `<td class="${t === m && ts.filter(Boolean).length > 1 ? 'win' : ''}">${t ? fmt(t) : '<span class="muted">—</span>'}</td>`).join('')}</tr>`; }).join('')}</table></div>`;
  return h;
}
function cmpList(q) {
  const C = S.cmp || [];
  const L = Object.values(S.athletes).filter(a => !C.includes(a.lic) && (q ? Core.norm(a.name + ' ' + (a.disp || '')).includes(q) : isFol(a.lic))).sort((x, y) => nm(x.lic).localeCompare(nm(y.lic))).slice(0, 12);
  return L.map(a => `<button class="ai" onclick="addCmp('${a.lic}')"><span><b>${esc(nm(a.lic))}</b><br><small>${esc(a.club || '')} ${yob(a.lic)}</small></span><small>＋</small></button>`).join('') || '<p class="muted">Escreve um nome para procurar.</p>';
}
function renderCmpList() { $('#clist').innerHTML = cmpList(Core.norm(sub.q || '')); }

// ---------- Certificado ----------
function vCert() {
  const ids = Object.keys(S.meets).filter(id => S.results.some(r => r.m === id && isFol(r.l))).sort((a, b) => (S.meets[b].d1 || '').localeCompare(S.meets[a].d1 || ''));
  if (!ids.length) return '<div class="card"><h2>Certificado</h2><p>Ainda não há tempos de atletas seguidos. Lança os tempos na competição (ou carrega os resultados) e volta aqui.</p></div>';
  const mid = sub.m && ids.includes(sub.m) ? sub.m : (ids.includes(S.current) ? S.current : ids[0]);
  const ppl = [...new Set(S.results.filter(r => r.m === mid && isFol(r.l)).map(r => r.l))];
  const lic = sub.lic && ppl.includes(sub.lic) ? sub.lic : ppl[0];
  return `<div class="card"><h2>Certificado</h2>
   <label>Competição<select onchange="sub.m=this.value;sub.lic=null;render()">${ids.map(i => `<option value="${esc(i)}" ${i === mid ? 'selected' : ''}>${esc(S.meets[i].name)} (${dmy(S.meets[i].d1)})</option>`).join('')}</select></label>
   <label>Atleta<select onchange="sub.lic=this.value;render()">${ppl.map(l => `<option value="${l}" ${l === lic ? 'selected' : ''}>${esc(nm(l))}</option>`).join('')}</select></label>
   <button class="big" onclick="printCert()">🖨️ Guardar PDF / Imprimir (A4)</button><p class="muted">No ecrã de impressão escolhe «Guardar como PDF».</p></div>${certHTML(lic, mid)}`;
}
const dataExtenso = Core.dataExtenso;
function printCert() { if (AND) AND.print(); else window.print(); }
function certHTML(lic, mid) {
  const m = S.meets[mid], mine = S.results.filter(r => r.l === lic && r.m === mid).sort((a, b) => a.d.localeCompare(b.d) || Core.evOrder(a.k) - Core.evOrder(b.k));
  let pbs = 0, best = null, faster = 0, novos = 0;
  const rows = mine.map(r => {
    const prev = S.results.filter(x => x.l === lic && x.k === r.k && x.c === r.c && x.d < r.d).map(x => x.t); let tag = '', diff = '';
    if (prev.length) { const b = Math.min(...prev); if (r.t < b) { pbs++; tag = '🏅 Recorde pessoal'; diff = '−' + fmtSec(b - r.t); if (!best || b - r.t > best.d) best = { d: b - r.t, k: r.k }; } else if (r.t === b) tag = 'Igualou o melhor'; else diff = '+' + fmtSec(r.t - b) + ' do melhor'; }
    else { tag = '⭐ Nova referência'; novos++; }
    return `<tr><td>${esc(r.k)}</td><td class="c">${fmt(r.t)}</td><td>${tag}</td><td>${diff}</td></tr>`;
  }).join('');
  const f = first(lic);
  const txt = (pbs === 0 && novos === mine.length) ? `${f}, estreaste-te ${mine.length === 1 ? 'numa prova' : 'em ' + mine.length + ' provas'} com os tempos de hoje a servirem de referência. É a partir daqui que se medem as grandes evoluções — e ninguém começa a melhorar sem dar o primeiro passo. Parabéns pela coragem!`
    : pbs >= 1 ? `${f}, nesta competição superaste-te em ${pbs === 1 ? 'uma prova' : pbs + ' provas'}${best ? ` — a maior melhoria foi nos ${best.k}, com ${fmtSec(best.d)} a menos` : ''}. Isto é fruto de treino, dedicação e coragem para voltar a entrar na água. Estamos muito orgulhosos de ti!`
      : `${f}, nadaste ${mine.length === 1 ? 'uma prova' : mine.length + ' provas'} com garra, a representar o FC Porto. Nem todos os dias são de recordes, mas cada prova ensina-nos algo e aproxima-nos do próximo grande tempo. Continua assim!`;
  return `<div id="cert"><div class="ct"><div class="cl">FUTEBOL CLUBE DO PORTO · NATAÇÃO</div><h1>Certificado de Participação</h1><p class="cs">atribuído a</p><h2>${esc(nm(lic))}</h2>
   <p>pela participação na competição<br><b>${esc(m.name)}</b><br>${esc(m.city || m.place || '')}<br><b>${esc(dataExtenso(m.d1 || (mine[0] && mine[0].d), m.d2 || m.d1 || (mine[mine.length - 1] && mine[mine.length - 1].d)))}</b></p>
   <table><tr><th>Prova</th><th>Tempo</th><th>Análise</th><th></th></tr>${rows}</table>
   <div class="stat"><div><b>${mine.length}</b><span>provas nadadas</span></div><div><b>${pbs}</b><span>recordes pessoais</span></div><div><b>${novos}</b><span>novas referências</span></div></div>
   <p class="mot">${esc(txt)}</p><div class="sg"><span>A família</span></div></div></div>`;
}

// ---------- Dados ----------
function vData() {
  const ms = Object.entries(S.meets).sort((a, b) => (b[1].d1 || '').localeCompare(a[1].d1 || ''));
  const p = prog();
  return `<div class="card"><h2>Carregar dados</h2>
   <button class="big" onclick="$('#f-prog').click()">📄 Programa da competição (PDF)</button>
   <button class="big" onclick="$('#f-res').click()">📊 Resultados (LXF, LEF ou PDF)</button>
   <button class="big" onclick="$('#f-json').click()">👪 Histórico / cópia de segurança (PDF, ZIP ou JSON)</button>
   <button class="big wa" onclick="openProgs()">📅 Programas de competições${PGNEW ? ' · 🔔 ' + PGNEW + (PGNEW === 1 ? ' atualização' : ' atualizações') : PGFRESH ? ' · ' + PGFRESH + (PGFRESH === 1 ? ' novo' : ' novos') : ''}</button>
   <button class="big wa" onclick="openPacks()">📚 Tempos de épocas anteriores${PKNEW ? ' · 🔔 ' + PKNEW + (PKNEW === 1 ? ' atualização' : ' atualizações') : ''}</button>
   <p class="muted">Programa: para o dia da prova. Resultados: ficheiro LXF (o mais completo) ou PDF de resultados; traz todos os nadadores. Podes escolher vários ficheiros de uma vez.</p></div>
   ${p ? `<div class="card"><h3>Competição ativa</h3><b>${esc(p.name)}</b><label>Piscina<select onchange="prog().pool=this.value;save();render()"><option value="C" ${p.pool !== 'L' ? 'selected' : ''}>Curta (25 m)</option><option value="L" ${p.pool === 'L' ? 'selected' : ''}>Longa (50 m)</option></select></label>
   <label>Ir para a câmara de chamada (minutos antes)<input type="number" min="0" max="60" value="${S.callMin}" onchange="S.callMin=+this.value||0;save()"></label></div>` : ''}
   <div class="card"><h3>Cópia de segurança</h3><p class="muted">Guarda os dados deste telemóvel ou passa-os para outro. O <b>PDF</b> passa em telemóveis com restrições da empresa (os dados vão anexados dentro dele). Para carregar, usa «Histórico / cópia de segurança»: aceita PDF, ZIP ou JSON.</p><button class="sm" onclick="exportJ('pdf')">⬇ Exportar tudo (PDF)</button><button class="sm" onclick="exportJ()">⬇ ZIP</button><button class="sm" onclick="exportJ(true)">⬇ JSON</button><button class="sm" onclick="openXlsx()">📊 Excel dos atletas</button></div>
   <div class="card"><h3>Aspeto</h3><div class="chips">${[['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, n]) => `<button class="${(S.theme || 'system') === k ? 'on' : ''}" onclick="setTheme('${k}')">${n}</button>`).join('')}</div><p class="muted">«Sistema» segue a definição do telemóvel.</p></div>
   <div class="card"><h3>Ajuda</h3><button class="sm" onclick="tourStart()">❓ Ver o tour da app</button></div>
   <div class="card"><h3>Atualizar a app</h3><p class="muted">Se uma novidade não aparece, força a app a ir buscar a versão mais recente (precisa de internet). Os teus dados <b>não</b> são apagados.</p><button class="sm" onclick="appUpdate()">🔄 Atualizar agora</button> <span id="app-ver" class="muted"></span></div>
   <div class="card"><h3>Em memória</h3><p class="muted">${Object.keys(S.athletes).length} atletas · ${S.results.length} tempos · ${ms.length} competições</p>
   ${ms.slice(0, 15).map(([id, m]) => `<div>${esc(m.name)} <span class="muted">· ${dmy(m.d1)} · ${S.results.filter(r => r.m === id).length} tempos</span></div>`).join('')}
   <button class="sm danger" id="wipe" onclick="wipe()">Apagar todos os dados</button></div>`;
}
let wipeArmed = false;
function wipe() { const b = $('#wipe'); if (!wipeArmed) { wipeArmed = true; b.textContent = 'Toca outra vez para confirmar'; setTimeout(() => { wipeArmed = false; if ($('#wipe')) $('#wipe').textContent = 'Apagar todos os dados'; }, 4000); return; } S = Core.newState(); save(); wipeArmed = false; toast('Dados apagados'); go('home'); }
// Cópia de segurança: por defeito um ZIP com o JSON lá dentro (alguns telemóveis com restrições corporativas bloqueiam .json)
async function exportJ(plain) {
  const t = JSON.stringify(S), d = new Date().toISOString().slice(0, 10);
  if (plain === 'pdf') { const blob = await backupPdf(), name = 'bancada_backup_' + d + '.pdf';
    if (AND && AND.shareFileB64) { const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); }); return AND.shareFileB64(name, b64, 'application/pdf'); }
    return dl(blob, name); }
  if (plain) { if (AND) return AND.shareFile('bancada_backup.json', t); return dl(new Blob([t], { type: 'application/json' }), 'bancada_backup_' + d + '.json'); }
  const z = new JSZip(); z.file('bancada_backup.json', t);
  const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/zip' }), name = 'bancada_backup_' + d + '.zip';
  if (AND && AND.shareFileB64) { const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); }); return AND.shareFileB64(name, b64, 'application/zip'); }
  dl(blob, name);
}
// ---- Cópia de segurança em PDF: página de resumo + o JSON (comprimido) anexado dentro do PDF ----
// (para telemóveis com restrições da empresa que bloqueiam .json e .zip)
async function deflate(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(cs).arrayBuffer());
}
async function inflate(u8) {
  const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}
const latin1 = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a[i] = c < 256 ? c : 63; } return a; };
async function backupPdf() {
  const raw = new TextEncoder().encode(JSON.stringify(S)), z = await deflate(raw), data = z || raw;
  const d = new Date(), stamp = d.toLocaleDateString('pt-PT') + ' ' + d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const pe = s => s.replace(/[\\()]/g, m => '\\' + m);
  const lines = [['F2', 20, 'Bancada Natação FCP'], ['F2', 14, 'Cópia de segurança dos dados'], ['F1', 11, ''], ['F1', 11, 'Criada em: ' + stamp],
    ['F1', 11, Object.keys(S.athletes).length + ' atletas · ' + S.results.length + ' tempos · ' + Object.keys(S.meets).length + ' competições'],
    ['F1', 11, 'Atletas seguidos: ' + (S.follow || []).map(l => nm(l)).join(', ').slice(0, 300)], ['F1', 11, ''],
    ['F1', 11, 'Os dados estão anexados dentro deste PDF (bancada_backup.json).'], ['F1', 11, 'Para os carregar: na app, Dados > Histórico / cópia de segurança,'], ['F1', 11, 'e escolhe este ficheiro PDF. Não precisas de o abrir.']];
  let y = 790, content = 'BT\n';
  for (const [f, sz, t] of lines) { content += `/${f} ${sz} Tf 1 0 0 1 56 ${y} Tm (${pe(t)}) Tj\n`; y -= sz + 10; }
  content += 'ET\n';
  const objs = [], add = o => objs.push(o);
  add('<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(bancada_backup.json) 7 0 R] >> >> /PageMode /UseAttachments >>');
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  add({ dict: `<< /Length ${content.length} >>`, bytes: latin1(content) });
  add('<< /Type /Filespec /F (bancada_backup.json) /UF (bancada_backup.json) /Desc (BANCADA-BACKUP) /EF << /F 8 0 R >> >>');
  add({ dict: `<< /Type /EmbeddedFile /Subtype /application#2Fjson /BancadaBackup true ${z ? '/Filter /FlateDecode ' : ''}/Params << /Size ${raw.length} >> /Length ${data.length} >>`, bytes: data });
  const parts = [latin1('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')], offs = []; let pos = parts[0].length;
  const push = u => { parts.push(u); pos += u.length; };
  objs.forEach((o, i) => {
    offs.push(pos);
    if (typeof o === 'string') push(latin1(`${i + 1} 0 obj\n${o}\nendobj\n`));
    else { push(latin1(`${i + 1} 0 obj\n${o.dict}\nstream\n`)); push(o.bytes); push(latin1('\nendstream\nendobj\n')); }
  });
  const xref = pos;
  push(latin1(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return new Blob(parts, { type: 'application/pdf' });
}
// lê o JSON anexado por backupPdf()
async function jsonFromPdf(u8) {
  const txt = new TextDecoder('latin1').decode(u8), i = txt.indexOf('/BancadaBackup true');
  if (i < 0) throw new Error('este PDF não é uma cópia de segurança da Bancada');
  const dictEnd = txt.indexOf('stream', i), len = +(/\/Length (\d+)/.exec(txt.slice(i, dictEnd)) || [])[1], flate = /\/FlateDecode/.test(txt.slice(i, dictEnd));
  let st = dictEnd + 6; if (txt[st] === '\r') st++; if (txt[st] === '\n') st++;
  let data = u8.slice(st, st + len);
  if (flate) data = await inflate(data);
  return new TextDecoder().decode(data);
}
function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }

// ---------- Importação ----------
let pdfjsP;
function loadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve();
  return pdfjsP || (pdfjsP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'lib/pdf.min.js';
    s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.js', location.href).href; res(); };
    s.onerror = () => { pdfjsP = null; rej(new Error('Não consegui carregar o leitor de PDF.')); };
    document.head.appendChild(s);
  }));
}
async function pdfLines(file) {
  await loadPdfjs();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, lines = [], maps = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), tc = await page.getTextContent();
    try { (await page.getAnnotations()).forEach(an => { if (an.url && /maps|goo\.gl/i.test(an.url) && !maps.includes(an.url)) maps.push(an.url); }); } catch (_) {}
    const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    let row = null; const rows = [];
    for (const it of its) { if (row && Math.abs(it.y - row.y) <= 2.5) row.items.push(it); else { row = { y: it.y, items: [it] }; rows.push(row); } }
    for (const r of rows) { r.items.sort((a, b) => a.x - b.x); let s = '', end = null; for (const it of r.items) { s += (end !== null && it.x - end > 1 ? ' ' : '') + it.s; end = it.x + it.w; } lines.push(s.replace(/\s+/g, ' ').trim()); }
    lines.push('');
    if (p % 10 === 0) { $('#busytxt').textContent = `A ler o PDF… página ${p} de ${pdf.numPages}`; await new Promise(r => setTimeout(r)); }
  }
  lines.maps = maps; return lines;
}
// atletas com id provisório ("x-nome") ganham o número de licença real quando aparecem num ficheiro
function resolveSynthetic(list) {
  for (const a of Object.values(S.athletes)) {
    if (!a.lic.startsWith('x-')) continue;
    const hit = list.find(b => Core.isFCP(b.club) && S.athletes[b.lic] !== a && a.tok && a.tok.every(t => Core.norm(b.name).split(' ').includes(t)));
    if (!hit) continue;
    delete S.athletes[a.lic]; const old = a.lic; a.lic = hit.lic;
    S.athletes[hit.lic] = Object.assign({}, S.athletes[hit.lic] || {}, a, { birth: hit.birth || a.birth, sex: hit.sex || a.sex });
    S.results.forEach(r => { if (r.l === old) r.l = hit.lic; }); (S.dsq || []).forEach(r => { if (r.l === old) r.l = hit.lic; }); S.follow = S.follow.map(l => l === old ? hit.lic : l);
  }
}
async function importProgram(file) {
  busy(true, 'A ler o programa…');
  try {
    const L = await pdfLines(file), r = Core.parseProgram(L), vn = Core.parseVenue(L);
    if (!r.entries.length) throw new Error('Não encontrei séries neste PDF. É o PDF «Programa/Startlist»?');
    const fcp = r.entries.filter(e => Core.isFCP(e.club)); resolveSynthetic(fcp.map(e => ({ lic: e.lic, name: e.name, club: e.club })));
    const id = Core.slug(r.name + ' ' + (r.d1 || '')), old = S.programs[id];
    S.programs[id] = { name: r.name, place: r.place, city: r.city, d1: r.d1, d2: r.d2, pool: old ? old.pool : 'C', entries: fcp, series: r.series, total: r.entries.length, venue: vn.venue, address: vn.address, maps: (L.maps && L.maps[0]) || vn.maps };
    S.current = id; save(); busy(false); go('home');
    toast(`${fcp.length} entradas do FC Porto (${fcp.filter(e => isFol(e.lic)).length} dos seguidos) ✓`);
  } catch (e) { busy(false); toast(e.message || 'Erro a ler o PDF'); }
}
async function importResults(files) {
  const out = [];
  for (const f of files) {
    busy(true, 'A ler ' + f.name + '…');
    try {
      let imp;
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') imp = Core.parseResultsPdf(await pdfLines(f)), imp.src = 'pdf';
      else imp = await Core.readLenexFile(f, JSZip, DOMParser), imp.src = 'lxf';
      if (!imp.results.length) throw new Error('Sem resultados em ' + f.name);
      resolveSynthetic(imp.athletes);
      const r = Core.mergeImport(S, imp, imp.src); out.push(`${r.addR} novos tempos (${imp.athletes.length} atletas)${r.addD ? ' e ' + r.addD + ' desclassificações' : ''}`);
    } catch (e) { out.push(e.message); }
  }
  pruneMeets(); save(); busy(false); render(); toast(out.join(' · '));
}
async function importJson(file) {
  try {
    let txt;
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) txt = await jsonFromPdf(new Uint8Array(await file.arrayBuffer())); // %PDF
    else if (head[0] === 0x50 && head[1] === 0x4b) { // ZIP: lê o primeiro .json lá dentro
      const z = await JSZip.loadAsync(await file.arrayBuffer());
      const f = Object.values(z.files).find(x => !x.dir && /\.json$/i.test(x.name) && !/^__MACOSX\//.test(x.name));
      if (!f) throw new Error('o ZIP não tem nenhum ficheiro JSON');
      txt = await f.async('string');
    } else txt = await file.text();
    const j = JSON.parse(txt);
    if (j.kind === 'programa' && j.entries && j.athletes) { const m = applyProgramPack(j, false); pruneMeets(); save(); render(); toast(`Programa carregado: ${m.n} entradas do FC Porto (${m.fol} dos seguidos) ✓`); return; }
    if (j.kind === 'historico' || (j.athletes && Array.isArray(j.results))) {  // histórico (lista) ou cópia de segurança exportada (objeto)
      const ath = {}; (Array.isArray(j.athletes) ? j.athletes : Object.values(j.athletes)).forEach(a => ath[a.lic] = a);
      const known = new Set(S.results.map(Core.resKeyOf)); let add = 0, addD = 0;
      Object.values(ath).forEach(a => { S.athletes[a.lic] = Object.assign({}, S.athletes[a.lic] || {}, a); });
      for (const r of (j.results || [])) { const k = Core.resKeyOf(r); if (!known.has(k)) { S.results.push(r); known.add(k); add++; } }
      S.dsq = S.dsq || []; { const dk = x => `${x.l}|${x.d}|${x.k}|${x.c}`, kn = new Set(S.dsq.map(dk)); for (const x of (j.dsq || [])) { if (!kn.has(dk(x))) { S.dsq.push(x); kn.add(dk(x)); addD++; } else { const o = S.dsq.find(y => dk(y) === dk(x)); if (o && !o.why && x.why) { o.why = x.why; addD++; } } } }
      Object.assign(S.meets, j.meets || {});
      (j.follow || []).forEach(l => { if (!S.follow.includes(l)) S.follow.push(l); });
      if (j.programs) Object.assign(S.programs, j.programs); if (j.current && !S.current && S.programs[j.current]) S.current = j.current;
      if (j.packs) S.packs = Object.assign({}, j.packs, S.packs || {});
      if (j.addrs) S.addrs = Object.assign({}, j.addrs, S.addrs || {});
      toast(`${add} tempos${addD ? ' e ' + addD + ' desclassificações' : ''} acrescentados ✓`);
    } else throw new Error('formato');
    pruneMeets(); save(); render();
  } catch (e) { toast(e instanceof SyntaxError ? 'Ficheiro inválido: não é uma cópia de segurança (PDF, ZIP ou JSON)' : e.message === 'formato' ? 'Ficheiro não reconhecido: não é um histórico nem uma cópia de segurança da Bancada' : 'Erro ao importar: ' + e.message); }
}
$('#f-prog').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importProgram(f); };
$('#f-res').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importResults(f); };
$('#f-json').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importJson(f); };

// ---------- Exportar linha para o Excel ----------
let EX = null;
function openExport(lic, mid) {
  const row = Core.excelRow(S, lic, mid); EX = { lic, mid, row };
  const f = (id, label, v) => `<label>${label}<input id="ex-${id}" value="${esc(v)}"></label>`;
  $('#modal').innerHTML = `<div class="card"><h2>Linha para o Excel</h2><p class="muted">${esc(nm(lic))} · folha «${esc(first(lic))}». Confirma os campos e copia: cola na primeira linha livre da folha (Ctrl+Shift+V para colar só valores).</p>
   ${f('comp', 'Competição', row.comp)}<div class="inp">${f('d1', 'Data início (aaaa-mm-dd)', row.d1)}${f('d2', 'Data fim', row.d2)}</div>
   <div class="inp">${f('pool', 'Piscina', row.pool)}${f('epoca', 'Época', row.epoca)}</div><div class="inp">${f('clube', 'Clube', row.clube)}${f('esc', 'Escalão', row.escalao)}</div>${f('notes', 'Notas', row.notes)}
   <p><b>Provas:</b> ${Object.keys(row.cells).sort((a, b) => Core.evOrder(a) - Core.evOrder(b)).map(k => esc(k) + ' <b>' + row.cells[k] + '</b>').join(' · ') || '—'}</p>
   ${row.ignored.length ? `<p class="bad">Atenção: ${esc(row.ignored.join(', '))} não existe(m) como coluna no Excel e não vão na linha.</p>` : ''}
   <div class="btns"><button class="big" onclick="exCopy()">📋 Copiar linha</button><button class="big" onclick="exXlsx()">⬇ Ficheiro .xlsx</button><button class="sm" onclick="exClose()">Fechar</button></div></div>`;
  $('#modal').classList.add('on');
}
function exClose() { $('#modal').classList.remove('on'); }
function exRow() {
  const r = Object.assign({}, EX.row, { comp: $('#ex-comp').value, d1: $('#ex-d1').value, d2: $('#ex-d2').value, pool: $('#ex-pool').value, epoca: $('#ex-epoca').value, clube: $('#ex-clube').value, escalao: $('#ex-esc').value, notes: $('#ex-notes').value });
  return r;
}
function exCopy() { const r = exRow(), c = Core.rowCells(r); c[0] = dmy(r.d1); c[1] = dmy(r.d2); copyText(c.join('\t')); }
async function exXlsx() {
  const r = exRow(), cells = Core.rowCells(r), col = i => { let s = '', n = i; do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; };
  const serial = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const mk = (vals, rowNo) => `<row r="${rowNo}">` + vals.map((v, i) => { const ref = col(i) + rowNo; if (v === '' || v == null) return ''; if (rowNo === 2 && i < 2) return `<c r="${ref}" s="1"><v>${serial(v)}</v></c>`; return `<c r="${ref}" t="inlineStr"><is><t>${x(v)}</t></is></c>`; }).join('') + '</row>';
  const sheetName = first(EX.lic).replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || 'Folha';
  const z = new JSZip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  z.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>');
  z.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${mk(Core.EXCEL_HEADERS, 1)}${mk(cells, 2)}</sheetData></worksheet>`);
  const blob = await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const name = `Linha_${sheetName}_${r.d1}.xlsx`;
  if (AND && AND.shareFileB64) { const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); }); return AND.shareFileB64(name, b64, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); toast('Ficheiro gerado. Copia a linha 2 para o Excel da família.');
}

// ---------- Relógio e arranque ----------
function tick() { const now = Date.now(); document.querySelectorAll('.cd[data-t]').forEach(el => { if (!el.dataset.done) el.textContent = Core.countdown(+el.dataset.t - now); }); }
setInterval(tick, 1000);
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.v));
try { if (!AND && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
loadState().then(() => { applyTheme(); render(); packsCheck(); if (window.tourAuto || typeof tourAuto === 'function') tourAuto(); });
