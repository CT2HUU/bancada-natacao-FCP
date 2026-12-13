// ===== NÚCLEO (sem DOM): tempos, importadores, base de dados, estatísticas, linha Excel =====
const Core = (() => {
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const titleCase = s => (s || '').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

  // ---------- Tempos ----------
  function parseTime(v) {
    if (v == null) return null;
    let s = String(v).trim().replace(/[,;]/g, '.').replace(/\s/g, '');
    if (!s) return null;
    // só dígitos (teclado numérico, como no cronómetro): 2593 → 25.93 · 25931 → 2:59.31 · 112584 → 11:25.84
    if (/^\d{3,6}$/.test(s)) s = (s.length > 4 ? s.slice(0, -4) + ':' : '') + s.slice(-4, -2) + '.' + s.slice(-2);
    if ((s.match(/\./g) || []).length === 2) s = s.replace('.', ':');
    const m = /^(?:(\d{1,2}):)?(\d{1,2})\.(\d{1,2})$/.exec(s);
    if (!m) return null;
    const mm = +(m[1] || 0), ss = +m[2];
    if (ss > 59 && m[1]) return null;
    const t = (mm * 60 + ss) * 100 + +m[3].padEnd(2, '0');
    return t > 0 ? t : null;
  }
  function fmt(cs) {
    if (cs == null) return '—';
    const neg = cs < 0; cs = Math.abs(Math.round(cs));
    const m = Math.floor(cs / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100;
    return (neg ? '-' : '') + (m ? `${m}:${pad(s)}.${pad(c)}` : `${s}.${pad(c)}`);
  }
  const fmtSec = cs => (Math.abs(cs) / 100).toFixed(2).replace('.', ',') + ' s';
  function countdown(ms) {
    if (ms <= 0) { const a = Math.abs(ms), mi = Math.floor(a / 60000); return 'iniciou há ' + (mi >= 60 ? `${Math.floor(mi / 60)}h${pad(mi % 60)}min` : `${mi}min`); }
    const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), mi = Math.floor((t % 3600) / 60), s = t % 60;
    if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    if (h >= 1) return `${h}h${pad(mi)}min`;
    if (mi >= 1) return `${mi}min ${pad(s)}s`;
    return `${s}s`;
  }
  const lenexTime = s => { const m = /^(\d+):(\d\d):(\d\d)\.(\d\d)/.exec(s || ''); return m ? ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 100 + +m[4] : null; };

  // ---------- Provas ----------
  const STROKE = { livres: 'livres', crol: 'livres', free: 'livres', costas: 'costas', back: 'costas', 'bruços': 'bruços', brucos: 'bruços', breast: 'bruços', mariposa: 'mariposa', fly: 'mariposa', estilos: 'estilos', misto: 'estilos', medley: 'estilos' };
  const evKey = (dist, stroke) => `${dist} ${STROKE[norm(stroke)] || norm(stroke)}`;
  // linha "Prova N  Masc., 25m Costas  [categoria]" ou combinada "Prova N Femin., 25 Costas + 25 Bruços ..." → {no, sex, key, cat}
  const reEvStd = /^\s*Prova\s+(\d+)\s*,?\s*(Masc\.|Femin\.|Misto)\s*,?\s+(\d+)\s*m\s+(\S+)\s*(.*)$/i;
  const reEvCombo = /^\s*Prova\s+(\d+)\s*,?\s*(Masc\.|Femin\.|Misto)\s*,?\s+(\d+)\s*m?\s+(\S+)\s*\+\s*(\d+)\s*m?\s+(\S+)\s*(.*)$/i;
  function parseEvLine(l) {
    let m = reEvCombo.exec(l);
    if (m) return { no: +m[1], sex: m[2], key: `${m[3]}+${m[5]} ${STROKE[norm(m[4])] || norm(m[4])}-${STROKE[norm(m[6])] || norm(m[6])}`, cat: (m[7] || '').trim() };
    m = reEvStd.exec(l);
    return m ? { no: +m[1], sex: m[2], key: evKey(m[3], m[4]), cat: (m[5] || '').trim() } : null;
  }
  const EXCEL_EVENTS = ['25 livres', '50 livres', '100 livres', '200 livres', '400 livres', '800 livres', '1500 livres', '25 costas', '50 costas', '100 costas', '200 costas', '25 bruços', '50 bruços', '100 bruços', '200 bruços', '25 mariposa', '50 mariposa', '100 mariposa', '200 mariposa', '100 estilos', '200 estilos', '400 estilos'];
  const evOrder = k => { const i = EXCEL_EVENTS.indexOf(k); return i < 0 ? 99 : i; };
  const isFCP = club => { const c = norm(club); return c === 'porto' || c === 'fc porto' || c === 'fcp' || c === 'futebol clube do porto'; };
  const slug = s => norm(s).replace(/ /g, '-');

  // ---------- Parser do programa (PDF Splash "Startlist") ----------
  function parseProgram(lines) {
    lines = lines.map(l => l.replace(/ /g, ' ').replace(/\s+$/, ''));
    const head = parseHeader(lines);
    const entries = [], events = {}, series = [];
    let cur = null, heat = null, m;
    const reEv = /^\s*Prova\s+(\d+)\s*,?\s*(Masc\.|Femin\.|Misto)\s*,?\s+(\d+)\s*m\s+(\S+)\s*(.*)$/i;
    const reDate = /^\s*(\d\d)\/(\d\d)\/(\d{4})\s*-\s*(\d{1,2}):(\d\d)/;
    const reHeat = /^\s*S[ée]rie\s+(\d+)\s+de\s+(\d+)\s*,\s*(\d\d):(\d\d)/i;
    const reEnt = /^\s*(\d)\s+(.+?)\s+(\d{4,7})\s+(\d{2})\s+(.+?)\s+(NT|(?:\d+:)?\d{1,2}\.\d{2})\b/;
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      if (/^Prova\s+\d+/i.test(l)) {
        m = parseEvLine(l);
        // estafetas ("Prova 7 Femin., 4 x 100m Estilos"): só contam para a lista de séries, não para entradas individuais
        if (!m && (m = /^\s*Prova\s+(\d+)\s*,?\s*(Masc\.|Femin\.|Misto)\s*,?\s+(\d)\s*x\s*(\d+)\s*m\s+(\S+)\s*(.*)$/i.exec(l))) m = { no: +m[1], sex: m[2], key: `${m[3]}x${m[4]} ${STROKE[norm(m[5])] || norm(m[5])}`, cat: (m[6] || '').trim(), relay: true };
        if (m) {
          const no = m.no;
          if (!cur || cur.no !== no) cur = events[no] || (events[no] = { no, sex: m.sex, key: m.key, cat: m.cat, relay: !!m.relay, date: cur && cur.date });
          else if (m.cat && !cur.cat) cur.cat = m.cat;
        } else cur = null;
        heat = null; continue;
      }
      if (!cur) continue;
      if ((m = reDate.exec(l))) { cur.date = `${m[3]}-${m[2]}-${m[1]}`; continue; }
      if ((m = reHeat.exec(l))) {
        heat = { n: +m[1], of: +m[2], hh: m[3], mm: m[4] };
        // todas as séries do programa (de todos os clubes) — usadas para acertar o desvio de horário
        if (cur.date && !series.some(x => x.ev === cur.no && x.heat === heat.n)) series.push({ ev: cur.no, key: cur.key, sex: cur.sex, cat: cur.cat, date: cur.date, heat: heat.n, heats: heat.of, time: `${cur.date}T${heat.hh}:${heat.mm}:00` });
        continue;
      }
      if (heat && !cur.relay && (m = reEnt.exec(l))) {
        entries.push({
          ev: cur.no, key: cur.key, sex: cur.sex, cat: cur.cat, date: cur.date,
          heat: heat.n, heats: heat.of, time: `${cur.date}T${heat.hh}:${heat.mm}:00`, lane: +m[1],
          name: m[2].trim(), lic: m[3], yob: m[4], club: m[5].trim(), seed: m[6] === 'NT' ? null : parseTime(m[6])
        });
      }
    }
    const dates = entries.map(e => e.date).filter(Boolean).sort();
    return { name: head.name, place: head.place, city: head.city, d1: dates[0], d2: dates[dates.length - 1], entries, series };
  }
  // Lista das séries previstas (ordenadas por hora). Programas antigos sem «series»: deduz das entradas guardadas.
  function seriesOf(p) {
    let L = p && p.series && p.series.length ? p.series : null;
    if (!L) { const m = new Map(); ((p && p.entries) || []).forEach(e => { const k = e.ev + '/' + e.heat; if (!m.has(k)) m.set(k, { ev: e.ev, key: e.key, sex: e.sex, cat: e.cat, date: e.date, heat: e.heat, heats: e.heats, time: e.time }); }); L = [...m.values()]; }
    return L.slice().sort((a, b) => a.time.localeCompare(b.time) || a.ev - b.ev || a.heat - b.heat);
  }
  // Lenex: provas combinadas vêm com stroke="UNKNOWN" — usar o nome ("25m Mariposa + 25m Costas") para obter "25+25 mariposa-costas"
  function lenexKey(sw) {
    const st = (sw.getAttribute('stroke') || '').toUpperCase(), nm = sw.getAttribute('name') || '';
    if (st === 'UNKNOWN' || !st) {
      const m = /(\d+)\s*(?:m\b)?\s*([A-Za-zÀ-ú]+)\s*(?:\+|\/|&|\be\b)\s*(\d+)\s*(?:m\b)?\s*([A-Za-zÀ-ú]+)/i.exec(nm);
      if (m && STROKE[norm(m[2])] && STROKE[norm(m[4])]) return `${m[1]}+${m[3]} ${STROKE[norm(m[2])]}-${STROKE[norm(m[4])]}`;
    }
    return evKey(sw.getAttribute('distance'), sw.getAttribute('stroke'));
  }
  function parseHeader(lines) {
    let name = '', place = '';
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*(ASSOCIA|FEDERA)/i.test(lines[i])) {
        const nx = lines.slice(i + 1).map(x => x.trim()).filter(Boolean);
        name = nx[0] || ''; place = nx[1] || ''; break;
      }
    }
    return { name: name || 'Competição', place, city: (place.split(',')[0] || '').trim() };
  }

  // ---------- Parser de resultados em PDF (Splash "ResultList / Resultados completos") ----------
  function parseResultsPdf(lines) {
    lines = lines.map(l => l.replace(/ /g, ' ').replace(/\s+$/, ''));
    const head = parseHeader(lines);
    const reEv = /^\s*Prova\s+(\d+)\s*,?\s*(Masc\.|Femin\.|Misto)\s*,?\s+(\d+)\s*m\s+(\S+)\s*(.*)$/i;
    const reDate = /^\s*(\d\d)\/(\d\d)\/(\d{4})\s*-\s*(\d{1,2}):(\d\d)/;
    const reRec = /^\s*Record[ea]s?\s+\S+\s+(25|50)\s*m/i;
    // [lugar.] Nome[, APELIDO] [M|F] licença [ano] clube tempo [pontos]  (o sexo e o ano de nascimento aparecem em alguns modelos)
    const reRes = /^\s*(?:(\d+)\.\s+)?([A-Za-zÀ-ú][^\d]*?)(?:\s+([MF]))?\s+(?:-?\d\.\d\d\s+)?(\d{4,7})\s+(?:(\d{2}|\d{4})\s+)?(.+?)\s+((?:\d+:)?\d{1,2}\.\d{2})(?:\s+(\d+))?\s*$/;
    const reDsq = /^DSQ\s+[A-Za-zÀ-ú][^\d]*?(?:\s+[MF])?\s+(\d{4,7})\b/;
    const results = [], athletes = {}, dsq = [], dsqSeen = new Set();
    let cur = null, cat = '', m; const evs = {}, byKey = {};
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      if (/^Prova\s+\d+/i.test(l)) {
        m = parseEvLine(l);
        if (m) {
          const no = m.no;
          if (!cur || cur.no !== no) cur = evs[no] || (evs[no] = { no, sex: m.sex, key: m.key, cat: m.cat, date: null, course: null });
          if (!cat || m.cat) cat = m.cat || cat;
        } else cur = null;
        continue;
      }
      if (!cur) continue;
      if ((m = reDate.exec(l))) { cur.date = `${m[3]}-${m[2]}-${m[1]}`; continue; }
      if ((m = reRec.exec(l))) { if (!cur.course) cur.course = m[1] === '25' ? 'C' : 'L'; continue; }
      if (/^EXH\b/.test(l)) continue; // fora de concurso: não conta
      if ((m = reDsq.exec(l))) { const k = m[1] + '|' + cur.date + '|' + cur.key; if (cur.date && !dsqSeen.has(k)) { dsqSeen.add(k); dsq.push({ l: m[1], d: cur.date, k: cur.key, c: cur.course, why: '' }); } continue; }
      if ((m = reRes.exec(l))) {
        const t = parseTime(m[7]); if (!t || !cur.date) continue;
        const lic = m[4], yob = m[5] ? (m[5].length === 2 ? 2000 + +m[5] : +m[5]) : null;
        athletes[lic] = Object.assign(athletes[lic] || {}, { lic, name: titleCase(m[2].replace(/,/g, '').replace(/\s+/g, ' ').trim()), club: m[6].trim(), sex: m[3] || (cur.sex === 'Femin.' ? 'F' : cur.sex === 'Masc.' ? 'M' : athletes[lic] && athletes[lic].sex) });
        if (yob) athletes[lic].birth = String(yob);
        const g = !/\s[A-D]$/.test(cat); // lista geral (ex.: "Infantis") vs escalão (ex.: "Infantis B")
        const key = `${lic}|${cur.date}|${cur.key}`;
        let r = byKey[key];
        if (!r) { r = byKey[key] = { l: lic, d: cur.date, k: cur.key, c: cur.course, t, p: null, pg: null, pt: m[8] ? +m[8] : null, cat: null }; results.push(r); }
        if (m[1]) { if (g) r.pg = +m[1]; else { r.p = +m[1]; r.cat = cat; } } else if (!g && !r.cat) r.cat = cat;
        continue;
      }
      if (/^[A-Za-zÀ-ú ]{4,30}( [A-D])?$/.test(l) && !/^(Lugar|Pontos|Prova|Recorde)/i.test(l)) cat = l; // linha de escalão (ex.: "Infantis B")
    }
    const dates = results.map(r => r.d).sort();
    const course = (results.find(r => r.c) || {}).c || null;
    results.forEach(r => { r.c = r.c || course; }); dsq.forEach(x => { x.c = x.c || course; });
    return { name: head.name, place: head.place, city: head.city, d1: dates[0], d2: dates[dates.length - 1], course, athletes: Object.values(athletes), results, dsq };
  }

  // ---------- Parser Lenex (.lef / .lxf já descomprimido) ----------
  function parseLenex(xml, DOMParserCtor) {
    const doc = new DOMParserCtor().parseFromString(xml, 'text/xml');
    const all = (el, tag) => Array.from(el.getElementsByTagName(tag));
    const meetEl = all(doc, 'MEET')[0]; if (!meetEl) throw new Error('Ficheiro Lenex sem competição.');
    const course = meetEl.getAttribute('course') === 'LCM' ? 'L' : 'C';
    const events = {}; const dates = [];
    for (const se of all(meetEl, 'SESSION')) {
      const d = se.getAttribute('date'); if (d) dates.push(d);
      for (const ev of all(se, 'EVENT')) {
        const sw = all(ev, 'SWIMSTYLE')[0]; if (!sw) continue;
        events[ev.getAttribute('eventid')] = { relay: +(sw.getAttribute('relaycount') || 1), key: lenexKey(sw), date: d, sex: ev.getAttribute('gender') };
      }
    }
    dates.sort();
    const athletes = [], results = [], dsq = [];
    for (const cl of all(doc, 'CLUB')) {
      const club = cl.getAttribute('shortname') || cl.getAttribute('name');
      for (const a of all(cl, 'ATHLETE')) {
        const lic = a.getAttribute('license'); if (!lic) continue;
        athletes.push({ lic, name: titleCase((a.getAttribute('firstname') + ' ' + a.getAttribute('lastname')).trim()), birth: a.getAttribute('birthdate') || null, sex: a.getAttribute('gender'), club: clubFix(cl, club), swr: a.getAttribute('swrid') || null });
        for (const r of all(a, 'RESULT')) {
          const ev = events[r.getAttribute('eventid')];
          if (r.getAttribute('status')) { if (r.getAttribute('status') === 'DSQ' && ev && ev.relay <= 1) dsq.push({ l: lic, d: ev.date, k: ev.key, c: course, why: (r.getAttribute('comment') || '').replace(/\s+/g, ' ').trim() }); continue; }
          if (!ev || ev.relay > 1) continue;
          const t = lenexTime(r.getAttribute('swimtime')); if (!t) continue;
          results.push({ l: lic, d: ev.date, k: ev.key, c: course, t, p: null, pt: r.getAttribute('points') ? +r.getAttribute('points') : null });
        }
      }
    }
    return { name: meetEl.getAttribute('name'), place: meetEl.getAttribute('city') || '', city: meetEl.getAttribute('city') || '', d1: dates[0], d2: dates[dates.length - 1], course, athletes, results, dsq };
  }
  const clubFix = (cl, short) => (cl.getAttribute('code') === 'FCP' || /futebol clube do porto/i.test(cl.getAttribute('name') || '')) ? 'Porto' : short;

  async function readLenexFile(file, JSZipCtor, DOMParserCtor) {
    const buf = await file.arrayBuffer();
    const u = new Uint8Array(buf);
    let xml;
    if (u[0] === 0x50 && u[1] === 0x4b) { // zip (.lxf)
      const z = await JSZipCtor.loadAsync(buf);
      const f = Object.values(z.files).find(x => /\.(lef|xml)$/i.test(x.name));
      if (!f) throw new Error('O .lxf não contém ficheiro de resultados.');
      xml = await f.async('string');
    } else xml = new TextDecoder('utf-8').decode(u);
    return parseLenex(xml, DOMParserCtor);
  }

  // ---------- Base de dados (estado) ----------
  const resKeyOf = r => `${r.l}|${r.d}|${r.k}|${r.c}`;
  function newState() { return { v: 2, athletes: {}, results: [], meets: {}, follow: [], programs: {}, current: null, callMin: 10, dsq: [] }; }

  // junta um conjunto importado (athletes+results) ao estado; devolve contagens
  function mergeImport(S, imp, source) {
    const meetId = slug(imp.name + ' ' + (imp.d1 || ''));
    let addA = 0, addR = 0, upd = 0, addD = 0;
    const known = new Set(S.results.map(resKeyOf)), idx = new Map(S.results.map((r, i) => [resKeyOf(r), i]));
    const last = {}; for (const r of S.results) if (!last[r.l] || r.d > last[r.l]) last[r.l] = r.d; // data do último tempo conhecido de cada atleta
    for (const a of imp.athletes) {
      const ex = S.athletes[a.lic];
      if (!ex) { S.athletes[a.lic] = Object.assign({}, a, { clubAt: imp.d1 || '' }); addA++; }
      else Object.keys(a).forEach(k => {
        if (!a[k]) return;
        if (!ex[k]) { ex[k] = a[k]; if (k === 'club') ex.clubAt = imp.d1 || ''; }
        else if (k === 'club') { if ((imp.d1 || '') >= (ex.clubAt || last[a.lic] || '')) { ex.club = a.club; ex.clubAt = imp.d1 || ''; } } // ficheiro mais antigo não troca o clube atual
        else if (k === 'swr') ex.swr = a.swr;
        else if (k === 'birth' && String(a.birth).length >= String(ex.birth).length) ex.birth = a.birth; // data completa vence só o ano
      });
    }
    for (const r of imp.results) {
      const n = Object.assign({ m: meetId, src: source }, r);
      const k = resKeyOf(n);
      if (known.has(k)) {
        const i = idx.get(k), old = S.results[i];
        if (old.src === 'manual' || old.src === 'seed' || old.t !== n.t) { S.results[i] = Object.assign({}, { p: old.p, pg: old.pg, cat: old.cat }, n, { p: n.p || old.p, pg: n.pg || old.pg, cat: n.cat || old.cat }); upd++; }
        else { for (const f of ['p', 'pg', 'pt', 'cat']) if (n[f] && !old[f]) old[f] = n[f]; }
      } else { S.results.push(n); known.add(k); idx.set(k, S.results.length - 1); addR++; }
    }
    S.dsq = S.dsq || [];
    const dk = x => `${x.l}|${x.d}|${x.k}|${x.c}`, dIdx = new Map(S.dsq.map((x, i) => [dk(x), i]));
    for (const x of (imp.dsq || [])) {
      const n = Object.assign({ m: meetId }, x), k = dk(n);
      if (dIdx.has(k)) { const o = S.dsq[dIdx.get(k)]; if (!o.why && n.why) { o.why = n.why; upd++; } }
      else { S.dsq.push(n); dIdx.set(k, S.dsq.length - 1); addD++; }
    }
    S.meets[meetId] = Object.assign(S.meets[meetId] || {}, { name: imp.name, city: imp.city, place: imp.place, d1: imp.d1, d2: imp.d2, course: imp.course || (S.meets[meetId] || {}).course });
    return { meetId, addA, addR, upd, addD };
  }

  // resultados de um atleta numa prova/piscina, por data
  function history(S, lic, key, course, before) {
    return S.results.filter(r => r.l === lic && r.k === key && (!course || r.c === course) && (!before || r.d < before)).sort((a, b) => a.d.localeCompare(b.d) || a.t - b.t);
  }
  function bests(S, lic) { // {key: {C:res, L:res}}
    const out = {};
    for (const r of S.results) if (r.l === lic) {
      const o = out[r.k] || (out[r.k] = {});
      if (!o[r.c || 'C'] || r.t < o[r.c || 'C'].t) o[r.c || 'C'] = r;
    }
    return out;
  }
  function analyse(list) {
    if (!list.length) return null;
    const cs = list.map(x => x.t), best = Math.min(...cs), avg = Math.round(cs.reduce((a, b) => a + b, 0) / cs.length);
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, last3 = cs.slice(-3), prev3 = cs.slice(-6, -3);
    const bi = cs.lastIndexOf(best);
    return { n: list.length, best, bestAt: list[bi], avg, first: list[0], last: list[list.length - 1], sinceFirst: list[0].t - list[list.length - 1].t, trend: prev3.length ? Math.round(mean(prev3) - mean(last3)) : null };
  }
  function message(first, evName, t, hist, seed) {
    const a = analyse(hist);
    let s = `🏊 ${first} · ${evName}: *${fmt(t)}*`;
    if (!a) return s + '\nPrimeiro registo nesta prova – já temos referência para as próximas! 💪';
    if (t < a.best) s += `\n🏅 RECORDE PESSOAL! Melhorou ${fmtSec(a.best - t)} (anterior ${fmt(a.best)}).`;
    else if (t === a.best) s += `\n✅ Igualou o melhor tempo (${fmt(a.best)}).`;
    else s += `\n📈 A ${fmtSec(t - a.best)} do melhor tempo (${fmt(a.best)}).`;
    const l = a.last;
    if (t !== a.best) s += t < l.t ? `\nMelhorou ${fmtSec(l.t - t)} face ao último tempo (${fmt(l.t)}).` : t > l.t ? `\nFace ao último tempo (${fmt(l.t)}): +${fmtSec(t - l.t)}.` : '\nIgual ao último tempo.';
    if (seed) s += `\nInscrição: ${fmt(seed)} (${t < seed ? 'melhorou ' + fmtSec(seed - t) : t === seed ? 'igual' : '+' + fmtSec(t - seed)}).`;
    return s;
  }

  // ---------- Linha para o Excel da família ----------
  const season = d => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`; };
  // Escalão pela idade «da época» (ano em que a época começa − ano de nascimento): confere com o TAC 2026-27 e com os grupos etários dos LEF.
  const CATS = { 8: 'Cadetes D', 9: 'Cadetes C', 10: 'Cadetes B', 11: 'Cadetes A', 12: 'Infantis B', 13: 'Infantis A', 14: 'Juvenis B', 15: 'Juvenis A', 16: 'Juniores', 17: 'Juniores' };
  const seasonStart = d => +season(d).slice(0, 4);
  function escalao(birth, date) {
    if (!birth) return '';
    const age = seasonStart(date) - +String(birth).slice(0, 4);
    return age >= 18 ? 'Seniores' : CATS[age] || '';
  }
  function excelRow(S, lic, meetId) {
    const a = S.athletes[lic], mt = S.meets[meetId];
    const rs = S.results.filter(r => r.l === lic && r.m === meetId);
    const d1 = mt.d1 || rs.map(r => r.d).sort()[0], d2 = mt.d2 || rs.map(r => r.d).sort().pop();
    const course = (rs[0] && rs[0].c) || mt.course || 'C';
    const age = a.birth ? seasonStart(d1) - +a.birth.slice(0, 4) : null;
    const catR = rs.find(r => r.cat); // escalão lido do PDF
    const pbs = [], places = [];
    const cells = {}; 
    for (const r of rs.filter(r => r.c === course).sort((x, y) => x.d.localeCompare(y.d))) {
      cells[r.k] = fmt(r.t);
      const prev = S.results.filter(x => x.l === lic && x.k === r.k && x.c === r.c && x.d < r.d).map(x => x.t);
      if (prev.length && r.t < Math.min(...prev)) pbs.push(r.k);
      if (r.pg || r.p) places.push(`${r.k}: ` + [r.pg ? `${r.pg}.º geral` : '', r.p ? `${r.p}.º ${r.cat || 'escalão'}` : ''].filter(Boolean).join(' / '));
    }
    const notes = [pbs.length ? 'Recordes pessoais: ' + pbs.join(', ') : '', places.length ? 'Lugares: ' + places.join(' · ') : ''].filter(Boolean).join(' — ');
    const extra = Object.keys(cells).filter(k => EXCEL_EVENTS.indexOf(k) < 0);
    return {
      d1, d2, comp: mt.name + (mt.city ? ' — ' + mt.city : ''), pool: course === 'C' ? 'Curta' : 'Longa', tipo: 'Individual', epoca: season(d1),
      clube: isFCP(a.club) ? 'FCP' : (a.club || ''), escalao: (catR && catR.cat) || (age != null && (age >= 18 ? 'Seniores' : CATS[age])) || '',
      cells, notes, ignored: extra
    };
  }
  const EXCEL_HEADERS = ['Data início', 'Data fim', 'Competição', 'Piscina', 'Tipo', 'Época', 'Clube', 'Escalão'].concat(['25 livres', '50 livres', '100 livres', '200 livres', '400 livres', '800 livres', '1500 livres', '25 costas', '50 costas', '100 costas', '200 costas', '25 bruços', '50 bruços', '100 bruços', '200 bruços', '25 mariposa', '50 mariposa', '100 mariposa', '200 mariposa', '100 estilos', '200 estilos', '400 estilos', '25 mariposa + 25 costas', '25 bruços + 25 livres', '25 costas + 25 bruços', 'Outra prova 1', 'Outra prova 2', 'Outra prova 3', 'Notas']);
  // as colunas do Excel têm 3 provas combinadas (31-33) entre os estilos e "Outra prova": rowToArray preenche-as em branco
  function rowCells(row) { // 37 células A..AK
    const arr = [row.d1, row.d2, row.comp, row.pool, row.tipo, row.epoca, row.clube, row.escalao];
    EXCEL_EVENTS.forEach(k => arr.push(row.cells[k] || ''));
    for (let i = 0; i < 6; i++) arr.push('');      // 3 provas combinadas + 3 "Outra prova"
    arr.push(row.notes);
    return arr;
  }
  const dmy = d => d ? d.split('-').reverse().join('/') : '';


  // ---------- TAC (tempos de admissão) – distância aos Campeonatos Zonais e Nacionais ----------
  // tac = conteúdo de dados/tac/<época>.json. Mesma regra do Excel: melhor tempo (individual) na piscina certa,
  // com data dentro da janela de cada campeonato, comparado com o TAC dessa prova.
  function tacGroupOf(tac, birth) {
    const y = birth ? +String(birth).slice(0, 4) : 0;
    if (!y) return null;
    return tac.byBirth[y] || (y <= tac.olderThan ? tac.olderGroup : null);
  }
  function tacEval(S, tac, lic, key, pool, group) {
    const a = S.athletes[lic], sex = a && /^f/i.test(a.sex || '') ? 'F' : a && /^m/i.test(a.sex || '') ? 'M' : null;
    if (!tac || !sex || !group || !tac.groups[group]) return [];
    const table = ((tac.tac[pool] || {})[sex] || {})[key];
    if (!table) return [];
    return tac.groups[group].map(id => {
      const cat = tac.cats.find(x => x.id === id), target = table[id];
      if (!cat || !target) return null;
      const s0 = tac.season ? tac.season.slice(0, 4) + '-09-01' : '', from = cat.from > s0 ? cat.from : s0; // só contam tempos da época presente
      const valid = S.results.filter(r => r.l === lic && r.k === key && (r.c || 'C') === pool && r.d >= from && r.d <= cat.to);
      const best = valid.length ? Math.min(...valid.map(r => r.t)) : null;
      return { id, short: cat.short, kind: cat.kind, comp: cat.comp, from: cat.from, to: cat.to, tac: target, best, delta: best == null ? null : best - target };
    }).filter(Boolean);
  }
  // linhas de texto para a mensagem de WhatsApp
  function tacLines(ev, group) {
    return ev.filter(x => x.delta != null).map(x => x.delta <= 0
      ? `✅ TAC ${x.short} (${group}): conseguido, com margem de ${fmtSec(-x.delta)} (TAC ${fmt(x.tac)}).`
      : `🎯 TAC ${x.short} (${group}): faltam ${fmtSec(x.delta)} (TAC ${fmt(x.tac)}, melhor válido ${fmt(x.best)}).`);
  }
  // ---------- Pacotes por época (dados/epocas/*.json) ----------
  // Formato compacto: tabelas de clubes/provas/escalões/competições e linhas em arrays.
  // athletes: [lic, nome, anoNasc, sexo, clube#]  results: [atleta#, data, prova#, piscina, cs, competição#, lugar, lugarGeral, pontos, escalão#]
  const isOfficial = r => r.src !== 'manual' && r.src !== 'seed';
  function buildPacks(S, updated) {
    const by = {};
    S.results.filter(isOfficial).forEach(r => { (by[season(r.d)] = by[season(r.d)] || []).push(r); });
    const dby = {}; (S.dsq || []).forEach(x => { (dby[season(x.d)] = dby[season(x.d)] || []).push(x); });
    const out = {};
    Object.keys(by).sort().forEach(sea => {
      const rs = by[sea].slice().sort((a, b) => a.d.localeCompare(b.d) || a.m.localeCompare(b.m) || a.l.localeCompare(b.l) || a.k.localeCompare(b.k) || a.c.localeCompare(b.c));
      const tab = () => { const l = [], m = new Map(); return { l, id: v => { if (v == null || v === '') return null; if (!m.has(v)) { m.set(v, l.length); l.push(v); } return m.get(v); } }; };
      const clubs = tab(), keys = tab(), cats = tab(), meets = tab(), aths = tab();
      const athRows = [];
      const rows = rs.map(r => {
        const ai = aths.id(r.l);
        if (ai === athRows.length) { const a = S.athletes[r.l] || { name: r.l }; athRows.push([r.l, a.name, a.birth ? +a.birth.slice(0, 4) : null, a.sex || null, clubs.id(a.club)]); }
        const row = [ai, r.d, keys.id(r.k), r.c, r.t, meets.id(r.m), r.p || null, r.pg || null, r.pt || null, cats.id(r.cat)];
        while (row.length > 6 && row[row.length - 1] == null) row.pop();
        return row;
      });
      const whys = tab(), dsqRows = (dby[sea] || []).slice().sort((a, b) => a.d.localeCompare(b.d) || a.m.localeCompare(b.m) || a.l.localeCompare(b.l) || a.k.localeCompare(b.k) || (a.c || '').localeCompare(b.c || ''))
        .map(x => { const row = [x.l, x.d, keys.id(x.k), x.c, meets.id(x.m), whys.id(dsqWhy(x.why) || null)]; if (row[5] == null) row.pop(); return row; });
      out[sea] = { v: 1, kind: 'epoca', season: sea, updated,
        clubs: clubs.l, keys: keys.l, cats: cats.l,
        meets: meets.l.map(id => { const m = S.meets[id] || {}; return { id, n: m.name || id, c: m.city || m.place || '', d1: m.d1 || '', d2: m.d2 || m.d1 || '', p: m.course || 'C' }; }),
        athletes: athRows, results: rows, dsq: dsqRows, whys: whys.l };
    });
    return out;
  }
  // junta um pacote ao estado local: o que já existe no telemóvel não é alterado (só se completa)
  function mergePack(S, p) {
    let addA = 0, addR = 0, addD = 0;
    p.meets.forEach(m => { S.meets[m.id] = Object.assign({ name: m.n, city: m.c, place: m.c, d1: m.d1, d2: m.d2, course: m.p }, S.meets[m.id] || {}); });
    const lic = p.athletes.map(([l, name, by, sex, ci]) => {
      const ex = S.athletes[l];
      if (!ex) { S.athletes[l] = { lic: l, name, birth: by ? String(by) : '', sex: sex || '', club: ci == null ? '' : p.clubs[ci] }; addA++; }
      else { if (!ex.birth && by) ex.birth = String(by); if (!ex.sex && sex) ex.sex = sex; if (!ex.club && ci != null) ex.club = p.clubs[ci]; }
      return l;
    });
    // limpeza: provas combinadas antigas guardadas como "50 unknown" (agora o pacote traz a prova certa)
    const ids = new Set(p.meets.map(m => m.id));
    if (!p.keys.some(k => / unknown$/.test(k))) {
      S.results = S.results.filter(r => !(ids.has(r.m) && / unknown$/.test(r.k || '') && r.src !== 'manual'));
      S.dsq = (S.dsq || []).filter(x => !(ids.has(x.m) && / unknown$/.test(x.k || '')));
    }
    const known = new Map(S.results.map((r, i) => [resKeyOf(r), i]));
    for (const r of p.results) {
      const n = { l: lic[r[0]], d: r[1], k: p.keys[r[2]], c: r[3], t: r[4], m: p.meets[r[5]].id, src: 'pack', p: r[6] || null, pg: r[7] || null, pt: r[8] || null, cat: r[9] == null ? null : p.cats[r[9]] };
      const k = resKeyOf(n);
      if (known.has(k)) {
        const old = S.results[known.get(k)];
        if (old.src === 'manual' || old.src === 'seed') S.results[known.get(k)] = Object.assign({}, { p: old.p, pg: old.pg, cat: old.cat }, n, { p: n.p || old.p, pg: n.pg || old.pg, cat: n.cat || old.cat });
        else for (const f of ['p', 'pg', 'pt', 'cat']) if (n[f] && !old[f]) old[f] = n[f];
      } else { S.results.push(n); known.set(k, S.results.length - 1); addR++; }
    }
    S.dsq = S.dsq || [];
    const dk = x => `${x.l}|${x.d}|${x.k}|${x.c}`, dIdx = new Map(S.dsq.map((x, i) => [dk(x), i]));
    for (const r of (p.dsq || [])) {
      const n = { l: r[0], d: r[1], k: p.keys[r[2]], c: r[3], m: p.meets[r[4]].id, why: r[5] == null ? '' : p.whys[r[5]] }, k = dk(n);
      if (dIdx.has(k)) { const o = S.dsq[dIdx.get(k)]; if (!o.why && n.why) o.why = n.why; }
      else { S.dsq.push(n); dIdx.set(k, S.dsq.length - 1); addD++; }
    }
    // desclassificações repetidas sem piscina (versões antigas do pacote): fica a que tem piscina
    const withC = new Set(S.dsq.filter(x => x.c).map(x => `${x.l}|${x.d}|${x.k}`));
    S.dsq = S.dsq.filter(x => x.c || !withC.has(`${x.l}|${x.d}|${x.k}`));
    return { addA, addR, addD };
  }
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const diaSemana = d => DIAS[new Date(Date.UTC(...d.split('-').map((n, i) => i === 1 ? n - 1 : +n))).getUTCDay()];
  function dataExtenso(d1, d2) {
    if (!d1) return '';
    const a = d1.split('-').map(Number), b = (d2 || d1).split('-').map(Number);
    if (d1 === (d2 || d1)) return `${a[2]} de ${MESES[a[1] - 1]} de ${a[0]}`;
    if (a[0] === b[0] && a[1] === b[1]) return `${a[2]} e ${b[2]} de ${MESES[a[1] - 1]} de ${a[0]}`;
    if (a[0] === b[0]) return `${a[2]} de ${MESES[a[1] - 1]} a ${b[2]} de ${MESES[b[1] - 1]} de ${a[0]}`;
    return `${a[2]} de ${MESES[a[1] - 1]} de ${a[0]} a ${b[2]} de ${MESES[b[1] - 1]} de ${b[0]}`;
  }
  // Secção «Localização:» do programa: nome da piscina, morada e link do Google Maps (impresso)
  function parseVenue(lines) {
    const i = lines.findIndex(l => /^Localiza[cç][aã]o:?$/i.test(l.trim()));
    if (i < 0) return { venue: '', address: '', maps: '' };
    const blk = []; for (let j = i + 1; j < lines.length && blk.length < 4; j++) { const l = lines[j].trim(); if (!l) { if (blk.length) break; else continue; } blk.push(l); }
    const url = blk.find(l => /^https?:\/\//i.test(l)) || '', txt = blk.filter(l => !/^https?:\/\//i.test(l));
    return { venue: txt[0] || '', address: txt[1] || '', maps: url };
  }
  // ---- Programas de competições publicados (dados/programas/*.json) ----
  // Formato compacto: tabelas de chaves/escalões/clubes/atletas + linhas [ev, atleta, prova, sexo, escalão, data, 'HH:MM', série, séries, pista, seed]
  function buildProgramPack(id, p, updated) {
    const tab = () => { const l = [], m = new Map(); return { l, id: v => { if (v == null || v === '') return null; if (!m.has(v)) { m.set(v, l.length); l.push(v); } return m.get(v); } }; };
    const keys = tab(), cats = tab(), clubs = tab(), aths = tab(), athRows = [];
    const rows = p.entries.map(e => {
      const ai = aths.id(e.lic); if (ai === athRows.length) athRows.push([e.lic, e.name, e.yob || null, clubs.id(e.club)]);
      return [e.ev, ai, keys.id(e.key), e.sex || null, cats.id(e.cat), e.date, e.time.slice(11, 16), e.heat, e.heats, e.lane, e.seed == null ? null : e.seed];
    });
    const ser = (p.series || []).map(x => [x.ev, keys.id(x.key), x.sex || null, cats.id(x.cat), x.date, x.time.slice(11, 16), x.heat, x.heats]);
    const o = { v: 1, kind: 'programa', id, name: p.name, place: p.place || '', city: p.city || '', d1: p.d1, d2: p.d2, pool: p.pool || 'C', venue: p.venue || '', address: p.address || '', maps: p.maps || '', total: p.total || rows.length, updated,
      keys: keys.l, cats: cats.l, clubs: clubs.l, athletes: athRows, entries: rows };
    if (ser.length) o.series = ser;
    return o;
  }
  function openProgramPack(j) {
    const entries = j.entries.map(r => { const a = j.athletes[r[1]];
      return { ev: r[0], key: j.keys[r[2]], sex: r[3], cat: r[4] == null ? undefined : j.cats[r[4]], date: r[5], heat: r[7], heats: r[8], time: `${r[5]}T${r[6]}:00`, lane: r[9], name: a[1], lic: a[0], yob: a[2], club: a[3] == null ? '' : j.clubs[a[3]], seed: r[10] }; });
    const series = (j.series || []).map(r => ({ ev: r[0], key: j.keys[r[1]], sex: r[2], cat: r[3] == null ? undefined : j.cats[r[3]], date: r[4], time: `${r[4]}T${r[5]}:00`, heat: r[6], heats: r[7] }));
    return { name: j.name, place: j.place, city: j.city, d1: j.d1, d2: j.d2, pool: j.pool || 'C', entries, series, total: j.total, venue: j.venue, address: j.address, maps: j.maps };
  }
  // Texto de convite para a família. o = {nome, fem, meet, place, addr, events:[{date:'aaaa-mm-dd', time:'HH:MM', key}]}
  const URLRE = /\S*(https?:\/\/|goo\.gl|maps\.app|google\.[a-z.]+\/maps)\S*/gi;
  const noUrl = t => String(t || '').replace(URLRE, '').replace(/[\s·,;:\-–>]+$/, '').replace(/\s{2,}/g, ' ').trim();
  const urlIn = t => (String(t || '').match(URLRE) || [])[0] || '';
  // motivo da desclassificação em texto curto: tira o código inicial («6.2 - ») e a referência final («- SW 6.2»)
  const dsqWhy = w => String(w || '').replace(/^\s*[\d.]+\s*[-–]\s*/, '').replace(/[\s.\-–]*SW\s*[\d.]+(?:\s*\/\s*SW\s*[\d.]+)*(?:,.*)?$/i, '').replace(/\s*\.\.\.\s*/g, ' ').replace(/^O\(A\) nadador\(a\)/i, 'Nadador(a)').replace(/\s{2,}/g, ' ').trim();
  function invite(o) {
    o = Object.assign({}, o, { map: o.map || urlIn(o.addr) || urlIn(o.place), addr: noUrl(o.addr), place: noUrl(o.place) });
    const ev = (o.events || []).slice().sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
    const days = [...new Set(ev.map(e => e.date))], multi = days.length > 1;
    const art = o.fem ? 'A' : 'O';
    let t = `🏊 ${art} ${o.nome} vai competir!\n\n🏆 ${o.meet}\n`;
    if (o.place) t += `📍 ${o.place}\n`;
    if (o.addr) t += `🧭 ${o.addr}\n`;
    if (o.map) t += `🗺️ ${o.map}\n`;
    t += `📅 ${days.length ? (multi ? days.map(d => `${diaSemana(d)}, ${dataExtenso(d)}`).join(' e ') : `${diaSemana(days[0])}, ${dataExtenso(days[0])}`) : dataExtenso(o.d1, o.d2)}\n`;
    if (ev.length) {
      t += '\n⏱️ Provas previstas:\n';
      days.forEach(d => {
        if (multi) t += `${diaSemana(d)}:\n`;
        ev.filter(e => e.date === d).forEach(e => { t += `• ${e.key} — ${e.time}\n`; });
      });
    }
    t += `\nVenham apoiá-${o.fem ? 'la' : 'lo'}! 💙\nCheguem mais cedo, porque por vezes os horários antecipam.\nConfirmem a presença, por favor.`;
    return t;
  }

  return { escalao, pad, norm, titleCase, parseTime, fmt, fmtSec, countdown, evKey, evOrder, EXCEL_EVENTS, EXCEL_HEADERS, isFCP, slug, parseProgram, seriesOf, parseResultsPdf, parseLenex, readLenexFile, newState, mergeImport, history, bests, analyse, message, excelRow, rowCells, season, dmy, resKeyOf, dataExtenso, diaSemana, invite, dsqWhy, buildProgramPack, openProgramPack, noUrl, urlIn, parseVenue, buildPacks, mergePack, tacGroupOf, tacEval, tacLines };
})();
if (typeof module !== 'undefined') module.exports = Core;
