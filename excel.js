'use strict';
// ===== Excel por atleta =====
// Monta um .xlsx a partir do modelo (dados/modelo/modelo_atleta.zip): por atleta, as folhas
// «Nome», «Resumo Nome» e «Bancada Nome» (com fórmulas, formatação, listas e comentários do modelo)
// e preenche o registo com uma linha por competição. O Excel calcula tudo ao abrir.
const XlsxFam = (() => {
  const X = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const serial = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  const colName = i => { let s = '', n = i; do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; };
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  // nome curto e único para os separadores (máx. 20 letras: «Bancada » + nome cabe nos 31 do Excel)
  function sheetName(full, used) {
    let n = String(full || 'Atleta').replace(/[\\/?*\[\]:']/g, '').replace(/\s+/g, ' ').trim();
    if (n.length > 20) { const w = n.split(' '); n = w[0] + ' ' + w[w.length - 1]; }
    n = n.slice(0, 20).trim() || 'Atleta';
    let k = 1, base = n; while (used.has(n.toLowerCase())) { k++; n = base.slice(0, 18) + ' ' + k; }
    used.add(n.toLowerCase()); return n;
  }

  // escreve as linhas de dados (A..AK) no registo
  function fillRows(xml, rows) {
    const reps = [];
    rows.forEach((cells, i) => {
      const r = 12 + i, i0 = xml.indexOf(`<row r="${r}">`); if (i0 < 0) return;
      const i1 = xml.indexOf('</row>', i0); let row = xml.slice(i0, i1);
      cells.forEach((v, c) => {
        if (v === '' || v == null) return;
        const ref = colName(c) + r;
        row = row.replace(new RegExp(`<c r="${ref}" s="(\\d+)" t="n"></c>`), (m, s) =>
          c < 2 ? `<c r="${ref}" s="${s}"><v>${serial(v)}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t>${X(v)}</t></is></c>`);
      });
      reps.push([i0, i1, row]);
    });
    let out = '', pos = 0; for (const [a, b, s] of reps) { out += xml.slice(pos, a) + s; pos = b; } return out + xml.slice(pos);
  }

  // dados de um atleta → linhas do registo (uma por competição, por ordem cronológica)
  function athleteRows(S, Core, lic) {
    const ids = [...new Set(S.results.filter(r => r.l === lic).map(r => r.m))].filter(id => S.meets[id]);
    ids.sort((a, b) => (S.meets[a].d1 || '').localeCompare(S.meets[b].d1 || ''));
    return ids.map(id => Core.rowCells(Core.excelRow(S, lic, id))).slice(0, 150);
  }

  // folha «Desclassificações» (todos os atletas escolhidos): atleta, data, prova, piscina, competição, motivo
  function dsqSheet(S, Core, lics, styles) {
    const rows = []; lics.forEach(l => (S.dsq || []).filter(x => x.l === l).sort((a, b) => a.d.localeCompare(b.d)).forEach(x => rows.push([String((S.athletes[l] || {}).disp || (S.athletes[l] || {}).name || l), x.d, x.k, x.c === 'L' ? '50 m (longa)' : '25 m (curta)', (S.meets[x.m] || {}).name || '', Core.dsqWhy(x.why) || 'Motivo não disponível'])));
    if (!rows.length) return null;
    const nf = +/<fonts count="(\d+)"/.exec(styles)[1], nx = +/<cellXfs count="(\d+)"/.exec(styles)[1];
    styles = styles.replace(/<fonts count="\d+"/, `<fonts count="${nf + 1}"`).replace('</fonts>', '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>')
      .replace(/<cellXfs count="\d+"/, `<cellXfs count="${nx + 3}"`).replace('</cellXfs>', `<xf numFmtId="0" fontId="${nf}" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>`);
    const H = nx, D = nx + 1, W = nx + 2, str = (ref, v, st) => `<c r="${ref}" s="${st}" t="inlineStr"><is><t>${X(v)}</t></is></c>`;
    let sd = `<row r="1">${['Atleta', 'Data', 'Prova', 'Piscina', 'Competição', 'Motivo'].map((h, i) => str(colName(i) + 1, h, H)).join('')}</row>`;
    rows.forEach((r, i) => { const n = i + 2; sd += `<row r="${n}">${str('A' + n, r[0], W)}<c r="B${n}" s="${D}"><v>${serial(r[1])}</v></c>${str('C' + n, r[2], W)}${str('D' + n, r[3], W)}${str('E' + n, r[4], W)}${str('F' + n, r[5], W)}</row>`; });
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="22" customWidth="1"/><col min="2" max="2" width="12" customWidth="1"/><col min="3" max="3" width="20" customWidth="1"/><col min="4" max="4" width="14" customWidth="1"/><col min="5" max="5" width="36" customWidth="1"/><col min="6" max="6" width="80" customWidth="1"/></cols><sheetData>${sd}</sheetData></worksheet>`;
    return { xml, styles };
  }

  // opts: {S, Core, JSZip, model (ArrayBuffer), lics, tac (opcional, para escolher a categoria do TAC)}
  async function build(o) {
    const { S, Core, JSZip, lics } = o, M = await JSZip.loadAsync(o.model), get = n => M.file(n).async('string');
    const [styles, theme, instr, tacX, mainF, mainM, resumo, bancada, comF, comM, vmlF, vmlM] = await Promise.all(
      ['styles.xml', 'theme1.xml', 'instrucoes.xml', 'tac.xml', 'mainF.xml', 'mainM.xml', 'resumo.xml', 'bancada.xml', 'commentF.xml', 'commentM.xml', 'vmlF.vml', 'vmlM.vml'].map(get));
    const z = new JSZip(), sheets = [], names = [], used = new Set(['instruções', 'tac 2026-27', 'desclassificações']);
    const firstOf = l => String((S.athletes[l] || {}).disp || (S.athletes[l] || {}).name || l).split(' ')[0].toLowerCase(), cnt = {};
    lics.forEach(l => { cnt[firstOf(l)] = (cnt[firstOf(l)] || 0) + 1; });
    sheets.push({ name: 'Instruções', xml: instr });
    for (const lic of lics) {
      const a = S.athletes[lic] || { name: lic }, nm = sheetName(cnt[firstOf(lic)] === 1 ? String(a.disp || a.name || lic).split(' ')[0] : (a.disp || a.name), used), fem = /^f/i.test(a.sex || '');
      let main = fillRows(fem ? mainF : mainM, athleteRows(S, Core, lic));
      if (o.tac) { // categoria do TAC pelo ano de nascimento (a primeira do grupo, normalmente o Zonal)
        const g = Core.tacGroupOf(o.tac, a.birth), cat = g && o.tac.cats.find(c => c.id === o.tac.groups[g][0]);
        if (cat) main = main.replace(/(<c r="L2" [^>]*><is><t>)[^<]*(<\/t>)/, (m, p, q) => p + X(cat.id + ' — ' + cat.comp) + q);
      }
      const sub = s => s.split('{{N}}').join(X(nm));
      sheets.push({ name: nm, xml: sub(main), kind: 'main', fem, nm });
      sheets.push({ name: 'Resumo ' + nm, xml: sub(resumo), kind: 'resumo', nm });
      sheets.push({ name: 'Bancada ' + nm, xml: sub(bancada), kind: 'bancada', nm });
      names.push(nm);
    }
    const ds = dsqSheet(S, Core, lics, styles); let stylesOut = styles;
    if (ds) { sheets.push({ name: 'Desclassificações', xml: ds.xml }); stylesOut = ds.styles; }
    sheets.push({ name: 'TAC 2026-27', xml: tacX });

    // pacote
    let ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>';
    let wbSheets = '', wbRels = '', dn = '', k = 0;
    sheets.forEach((s, i) => {
      const n = i + 1; z.file(`xl/worksheets/sheet${n}.xml`, s.xml);
      ct += `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
      wbSheets += `<sheet xmlns:r="${REL}" name="${X(s.name)}" sheetId="${n}" state="visible" r:id="rId${n}"/>`;
      wbRels += `<Relationship Type="${REL}/worksheet" Target="/xl/worksheets/sheet${n}.xml" Id="rId${n}"/>`;
      const q = `'${s.name.replace(/'/g, "''")}'`;
      if (s.kind === 'main') {
        k++; z.file(`xl/comments/comment${k}.xml`, s.fem ? comF : comM); z.file(`xl/drawings/commentsDrawing${k}.vml`, s.fem ? vmlF : vmlM);
        z.file(`xl/worksheets/_rels/sheet${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Type="${REL}/comments" Target="/xl/comments/comment${k}.xml" Id="comments"/><Relationship Type="${REL}/vmlDrawing" Target="/xl/drawings/commentsDrawing${k}.vml" Id="anysvml"/></Relationships>`);
        ct += `<Override PartName="/xl/comments/comment${k}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>`;
        dn += `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${X(q)}!$A$11:$AK$161</definedName><definedName name="_xlnm.Print_Titles" localSheetId="${i}">${X(q)}!$6:$11</definedName>`;
      } else if (s.kind === 'resumo') dn += `<definedName name="_xlnm.Print_Area" localSheetId="${i}">${X(q)}!$A$1:$S$73</definedName>`;
      else if (s.kind === 'bancada') dn += `<definedName name="_xlnm.Print_Area" localSheetId="${i}">${X(q)}!$A$1:$K$37</definedName>`;
    });
    const n = sheets.length;
    wbRels += `<Relationship Type="${REL}/styles" Target="/xl/styles.xml" Id="rId${n + 1}"/><Relationship Type="${REL}/theme" Target="/xl/theme/theme1.xml" Id="rId${n + 2}"/>`;
    z.file('[Content_Types].xml', ct + '</Types>');
    z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Type="${REL}/officeDocument" Target="/xl/workbook.xml" Id="rId1"/><Relationship Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="/docProps/core.xml" Id="rId2"/><Relationship Type="${REL}/extended-properties" Target="/docProps/app.xml" Id="rId3"/></Relationships>`);
    z.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Bancada Natação FCP</Application></Properties>');
    z.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Bancada Natação FCP</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`);
    z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="${REL}"><workbookPr/><bookViews><workbookView activeTab="1" firstSheet="0" tabRatio="800"/></bookViews><sheets>${wbSheets}</sheets><definedNames>${dn}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels}</Relationships>`);
    z.file('xl/styles.xml', stylesOut); z.file('xl/theme/theme1.xml', theme);
    return { zip: z, names, sheets: sheets.map(s => s.name) };
  }
  return { build, sheetName, athleteRows };
})();
if (typeof module !== 'undefined') module.exports = XlsxFam;
