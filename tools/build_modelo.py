#!/usr/bin/env python3
"""Gera dados/modelo/modelo_atleta.zip a partir de um Excel da família (já preenchido).
Mantém as folhas-modelo (registo F e M, resumo, bancada, TAC, instruções) com fórmulas, formatação,
listas e comentários; limpa os dados do atleta e troca o nome por {{N}}.
Uso: python3 tools/build_modelo.py Natacao_Familia.xlsx"""
import re, sys, zipfile
from lxml import etree
src = sys.argv[1] if len(sys.argv) > 1 else 'Natacao_Familia.xlsx'
z = zipfile.ZipFile(src); rd = lambda n: z.read(n).decode('utf8')
TOKEN = '{{N}}'
def rename(x, name):
    esc = ''.join(f'&#{ord(c)};' if ord(c) > 127 else c for c in name)
    return x.replace(name, TOKEN).replace(esc, TOKEN)
def clear_data(x):                    # linhas 12-161, colunas A..AK
    def col(s):
        n = 0
        for ch in s: n = n * 26 + ord(ch) - 64
        return n
    def f(m):
        c, r = m.group(2), int(m.group(3))
        if 12 <= r <= 161 and col(c) <= 37: return f'<c r="{c}{r}" s="{m.group(4)}" t="n"></c>'
        return m.group(0)
    return re.sub(r'(<c r="(([A-Z]+)(\d+))" )?s="(\d+)"', lambda m: m.group(0), x) if False else \
           re.sub(r'<c r="([A-Z]+)(\d+)" s="(\d+)"(?: t="\w+")?>(?:<is>.*?</is>|<v>.*?</v>)?</c>', lambda m: (f'<c r="{m.group(1)}{m.group(2)}" s="{m.group(3)}" t="n"></c>' if 12 <= int(m.group(2)) <= 161 and col(m.group(1)) <= 37 else m.group(0)), x, flags=re.S)
def strip_cache(x):                   # tira valores guardados das fórmulas (o Excel recalcula ao abrir)
    return re.sub(r'<c ([^>]*?)(?: t="(?:str|n|b|e)")?>(<f[^>]*>.*?</f>)(?:<v>.*?</v>|<v/>)?</c>', r'<c \1>\2</c>', x, flags=re.S)
def clean(x):
    x = re.sub(r'<row r="(\d+)"[^>]*?>', lambda m: m.group(0) if int(m.group(1)) < 12 or int(m.group(1)) > 161 else f'<row r="{m.group(1)}">', x) if '<autoFilter' in x else x
    return x.replace(' tabSelected="1"', '')

parts = {
 'mainF': clean(strip_cache(clear_data(rename(rd('xl/worksheets/sheet2.xml'), 'Vitória')))),
 'mainM': clean(strip_cache(clear_data(rename(rd('xl/worksheets/sheet10.xml'), 'Rodrigo')))),
 'resumo': clean(strip_cache(rename(rd('xl/worksheets/sheet3.xml'), 'Vitória'))),
 'bancada': clean(strip_cache(rename(rd('xl/worksheets/sheet4.xml'), 'Vitória'))),
 'tac': clean(rd('xl/worksheets/sheet13.xml')),
}
# instruções: texto genérico (sem nomes da família)
root = etree.fromstring(rd('xl/worksheets/sheet1.xml').encode('utf8'))
ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
for t in root.iter('{%s}t' % ns['m']):
    s = t.text or ''
    if s.startswith('Tutorial passo a passo'): t.text = 'Ficheiro gerado pela app «Bancada Natação FCP», com os tempos já preenchidos. Continua a preencher uma linha por competição no separador do atleta.'
    elif s.startswith('Cada atleta tem 3 separadores'): t.text = 'Cada atleta tem 3 separadores: o REGISTO (onde escreves), o RESUMO (calculado sozinho) e a BANCADA (folha A4 para imprimir).'
parts['instrucoes'] = etree.tostring(root, encoding='unicode')
parts['instrucoes'] = clean(parts['instrucoes'])
out = zipfile.ZipFile('dados/modelo/modelo_atleta.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9)
for k, v in parts.items(): out.writestr(k + '.xml', v)
out.writestr('styles.xml', z.read('xl/styles.xml')); out.writestr('theme1.xml', z.read('xl/theme/theme1.xml'))
out.writestr('commentF.xml', z.read('xl/comments/comment1.xml')); out.writestr('vmlF.vml', z.read('xl/drawings/commentsDrawing1.vml'))
out.writestr('commentM.xml', z.read('xl/comments/comment3.xml')); out.writestr('vmlM.vml', z.read('xl/drawings/commentsDrawing3.vml'))
out.close()
print({k: len(v) for k, v in parts.items()})
