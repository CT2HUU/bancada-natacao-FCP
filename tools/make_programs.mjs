#!/usr/bin/env node
// Converte o PDF do programa de uma competição (séries/pistas) num pacote em dados/programas/ e atualiza o index.json.
// Uso:  cd tools && node make_programs.mjs [--pool=C|L] programa1.pdf [programa2.pdf …]
// Fica só com as entradas do FC Porto (como a app). Os pacotes são lidos em Dados → Programas de competições.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), dir = path.join(root, 'dados', 'programas');
const require = createRequire(import.meta.url);
const Core = require(path.join(root, 'core.js'));
const today = new Date().toISOString().slice(0, 16);

async function pdfLines(file) {
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)) }).promise, lines = [], maps = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), tc = await page.getTextContent();
    try { (await page.getAnnotations()).forEach(an => { if (an.url && /maps|goo\.gl/i.test(an.url) && !maps.includes(an.url)) maps.push(an.url); }); } catch (_) {}
    const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    let row = null; const rows = [];
    for (const it of its) { if (row && Math.abs(it.y - row.y) <= 2.5) row.items.push(it); else { row = { y: it.y, items: [it] }; rows.push(row); } }
    for (const r of rows) { r.items.sort((a, b) => a.x - b.x); let s = '', end = null; for (const it of r.items) { s += (end !== null && it.x - end > 1 ? ' ' : '') + it.s; end = it.x + it.w; } lines.push(s.replace(/\s+/g, ' ').trim()); }
    lines.push('');
  }
  lines.maps = maps; return lines;
}

fs.mkdirSync(dir, { recursive: true });
const args = process.argv.slice(2), POOL = ((args.find(a => /^--pool=[CL]$/.test(a)) || '').slice(-1)) || 'C';
for (const f of args.filter(a => !a.startsWith('--'))) {
  const L = await pdfLines(f), r = Core.parseProgram(L), vn = Core.parseVenue(L);
  if (!r.entries.length) { console.log(`${path.basename(f)}: sem séries (é o PDF «Programa»?)`); continue; }
  const fcp = r.entries.filter(e => Core.isFCP(e.club)), id = Core.slug(r.name + ' ' + (r.d1 || ''));
  const prog = { name: r.name, place: r.place, city: r.city, d1: r.d1, d2: r.d2, pool: POOL, entries: fcp, series: r.series, total: r.entries.length, venue: vn.venue, address: vn.address, maps: (L.maps && L.maps[0]) || vn.maps };
  const file = path.join(dir, id + '.json');
  // link do Maps corrigido à mão (mapsFix): não deixar que o PDF o reponha
  if (fs.existsSync(file)) { const o = JSON.parse(fs.readFileSync(file, 'utf8')); if (o.mapsFix) { prog.maps = o.maps; prog.address = o.address; } }
  let pack = Core.buildProgramPack(id, prog, today);
  if (prog.maps && fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).mapsFix) pack = { ...pack, mapsFix: true };
  if (fs.existsSync(file)) { const o = JSON.parse(fs.readFileSync(file, 'utf8')); if (JSON.stringify({ ...o, updated: '' }) === JSON.stringify({ ...pack, updated: '' })) pack.updated = o.updated; }
  const { athletes, entries, series, ...head } = pack;
  fs.writeFileSync(file, JSON.stringify(head).slice(0, -1) + ',"athletes":[\n' + athletes.map(x => JSON.stringify(x)).join(',\n') + '\n],"entries":[\n' + entries.map(x => JSON.stringify(x)).join(',\n') + '\n]' + (series ? ',"series":[\n' + series.map(x => JSON.stringify(x)).join(',\n') + '\n]' : '') + '}\n');
  console.log(`${id}.json: ${r.name} (${r.d1} → ${r.d2}) · ${fcp.length} entradas do FC Porto de ${r.entries.length} · ${athletes.length} atletas · ${(series || []).length} séries · piscina ${POOL}${prog.venue ? ' · ' + prog.venue : ''}${prog.maps ? ' · mapa ✓' : ''}`);
}
const index = fs.readdirSync(dir).filter(f => f !== 'index.json' && f.endsWith('.json')).map(f => { const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), b = fs.statSync(path.join(dir, f)).size;
  return { id: p.id, file: f, name: p.name, place: p.city || p.place, d1: p.d1, d2: p.d2, pool: p.pool, entries: p.entries.length, athletes: p.athletes.length, total: p.total, bytes: b, updated: p.updated }; });
index.sort((a, b) => (b.d1 || '').localeCompare(a.d1 || ''));
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ v: 1, programas: index }, null, 1) + '\n');
