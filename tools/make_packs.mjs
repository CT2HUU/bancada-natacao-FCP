#!/usr/bin/env node
// Converte resultados oficiais (LEF, LXF ou PDF de resultados) em pacotes leves por época.
// Uso:  cd tools && npm install && node make_packs.mjs [--course=C|L] ficheiro1.lef ficheiro2.lxf resultados.pdf
// Junta os ficheiros novos aos pacotes que já existem em dados/epocas/ e atualiza o index.json.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), dir = path.join(root, 'dados', 'epocas');
const require = createRequire(import.meta.url);
const Core = require(path.join(root, 'core.js')), JSZip = require(path.join(root, 'lib', 'jszip.min.js'));
const { DOMParser } = require('@xmldom/xmldom');
const today = new Date().toISOString().slice(0, 16); // data e hora: assim a app deteta alterações no mesmo dia

async function pdfLines(file) {
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)) }).promise, lines = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const its = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    let row = null; const rows = [];
    for (const it of its) { if (row && Math.abs(it.y - row.y) <= 2.5) row.items.push(it); else { row = { y: it.y, items: [it] }; rows.push(row); } }
    for (const r of rows) { r.items.sort((a, b) => a.x - b.x); let s = '', end = null; for (const it of r.items) { s += (end !== null && it.x - end > 1 ? ' ' : '') + it.s; end = it.x + it.w; } lines.push(s.replace(/\s+/g, ' ').trim()); }
    lines.push('');
  }
  return lines;
}

// Erros conhecidos nos PDFs oficiais (corrigidos antes de ler). [expressão, substituição]
const CORRECOES = [[/(Joao Miguel, LOURENCO M )218124/g, '$1218325']]; // licença repetida (a de Rodrigo Dias Sousa) no encontro de 04/12/2022
const S = Core.newState();
fs.mkdirSync(dir, { recursive: true });
const old = {};
for (const f of fs.readdirSync(dir).filter(f => /^\d{4}-\d{4}\.json$/.test(f))) { const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); old[p.season] = p; Core.mergePack(S, p); }

const args = process.argv.slice(2), FORCE = (args.find(a => /^--course=[CL]$/.test(a)) || '').slice(-1) || null; // --course=C|L: para PDFs que não indicam a piscina
for (const f of args.filter(a => !a.startsWith('--'))) {
  const buf = fs.readFileSync(f), isPdf = /\.pdf$/i.test(f);
  const imp = isPdf ? Core.parseResultsPdf((await pdfLines(f)).map(l => CORRECOES.reduce((s, [re, to]) => s.replace(re, to), l))) : await Core.readLenexFile({ arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }, JSZip, DOMParser);
  if (FORCE) { imp.course = FORCE; imp.results.forEach(r => { r.c = r.c || FORCE; }); }
  const r = Core.mergeImport(S, imp, isPdf ? 'pdf' : 'lef');
  console.log(`${path.basename(f)}: ${imp.name} (${imp.d1}) → +${r.addR} tempos, ${r.upd} atualizados`);
}

// uniformiza clubes escritos de várias formas (acentos, maiúsculas): fica a variante com acentos
{ const canon = {}; const key = c => Core.norm(c).replace(/[^a-z0-9]/g, '');
  for (const a of Object.values(S.athletes)) if (a.club) { const k = key(a.club); if (!canon[k] || (/[^\x00-\x7f]/.test(a.club) && !/[^\x00-\x7f]/.test(canon[k]))) canon[k] = a.club; }
  for (const a of Object.values(S.athletes)) if (a.club) a.club = canon[key(a.club)]; }
const packs = Core.buildPacks(S, today), index = [];
for (const [sea, p] of Object.entries(packs)) {
  const file = sea.replace('/', '-') + '.json';
  if (old[sea]) { const a = JSON.stringify({ ...old[sea], updated: '' }), b = JSON.stringify({ ...p, updated: '' }); if (a === b) p.updated = old[sea].updated; }
  const { athletes, results, dsq, ...head } = p;
  const text = JSON.stringify(head).slice(0, -1) + ',"athletes":[\n' + athletes.map(x => JSON.stringify(x)).join(',\n') + '\n],"results":[\n' + results.map(x => JSON.stringify(x)).join(',\n') + '\n]' + (dsq.length ? ',"dsq":[\n' + dsq.map(x => JSON.stringify(x)).join(',\n') + '\n]' : '') + '}\n';
  fs.writeFileSync(path.join(dir, file), text);
  index.push({ season: sea, file, athletes: athletes.length, results: results.length, meets: p.meets.length, dsq: dsq.length, bytes: Buffer.byteLength(text), updated: p.updated });
  console.log(`${file}: ${athletes.length} atletas, ${results.length} tempos, ${p.meets.length} competições, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
}
index.sort((a, b) => b.season.localeCompare(a.season));
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ v: 1, epocas: index }, null, 1) + '\n');
