# Bancada Natação FCP 🏊

App web (PWA) para **pais de nadadores**: histórico de tempos sempre à mão, comparação entre atletas, apoio no dia da prova, convite para a família, linha pronta para o Excel e certificado A4.

- 🔒 Os dados ficam **só no telemóvel de cada utilizador** (IndexedDB). Este repositório contém apenas o código, nenhum dado de atletas.
- 📥 Importa: programa da competição (PDF Splash Meet Manager), resultados (LXF, LEF ou PDF) e histórico/cópia de segurança (PDF com os dados anexados, ZIP ou JSON).
- 📱 Funciona em Android e iPhone, e também offline depois da primeira abertura.

## Instalar

Abre o endereço da app no navegador do telemóvel e adiciona-a ao ecrã inicial:

- **Android (Chrome):** menu ⋮ → «Instalar app» ou «Adicionar ao ecrã principal».
- **iPhone (Safari):** botão Partilhar → «Adicionar ao ecrã principal».

## Tour da app

Na primeira utilização a app abre um **tour guiado de 11 passos**. Para o rever: botão **?** no canto superior direito, ou **Dados → Ajuda → Ver o tour da app**. Em resumo:

![Bem-vindo](docs/tour/01.png)

### Passo a passo

1. **Carregar os dados.** Em **Dados** carregas tudo o que a app usa: o **histórico** (ficheiro PDF, ZIP ou JSON, só uma vez), os **resultados** de torneios (LXF ou PDF; entram todos os nadadores), os **tempos de épocas anteriores** (um toque, ver abaixo) e o **programa** da competição (PDF) para o dia da prova. Podes escolher vários ficheiros de uma vez.

   ![Carregar os dados](docs/tour/02.png)

2. **Atletas e histórico.** Procura qualquer nadador. A ficha mostra os **melhores tempos**, o **histórico** de cada prova com a evolução e as **competições**. O separador **🎯 TAC** mostra quanto falta para os tempos de acesso dos Campeonatos Zonais e Nacionais. Toca em ☆ para **seguir** os atletas que te interessam: passam a aparecer em primeiro lugar.

   ![Atletas e histórico](docs/tour/03.png)

3. **Comparar.** Junta até 4 atletas e vê o **gráfico** da evolução e a **tabela de melhores tempos** lado a lado. Funciona sem estares numa competição.

   ![Comparar](docs/tour/04.png)

4. **Dia da prova.** Carrega o **programa (PDF)**. O Início passa a mostrar a **contagem decrescente** para a próxima prova, com a série, a pista e a hora a que deves ir para a **câmara de chamada**.

   ![Dia da prova](docs/tour/05.png)

5. **Lançar o tempo.** Toca na prova e escreve o tempo assim que a vês terminar (`1:45.84` ou `28,31`). A app compara com o histórico e prepara a mensagem para **WhatsApp**, **Partilhar** ou **Copiar**. Se viste a prova, **não precisas de carregar resultados**; só os usas nas provas que não viste.

   ![Lançar o tempo](docs/tour/06.png)

6. **Linha para o Excel.** Com o tempo lançado, **📋 Linha para o Excel** monta a linha da competição com as colunas certas. Podes **copiar a linha** ou gerar um **.xlsx**, e colas na folha do atleta no teu ficheiro.

   ![Linha para o Excel](docs/tour/07.png)

7. **Certificado.** Escolhe a competição e o atleta e a app cria um **certificado de participação em A4**, com a data da competição, os tempos e os recordes pessoais. «Guardar como PDF» e está pronto a imprimir.

   ![Certificado](docs/tour/08.png)

8. **Convite para a família.** No Início, **✉️ Convite família** escreve a mensagem com a piscina, a morada, o link do Google Maps (lidos do programa), o dia e as **provas e horas** do atleta, com «cheguem mais cedo» e «confirmem a presença». Editas o texto e envias por WhatsApp.

   ![Convite para a família](docs/tour/09.png)

9. **Cópia de segurança.** Tudo fica guardado no aparelho. Em **Dados → Exportar tudo** fazes uma cópia, que também serve para passar os dados a outro telemóvel.
   Em **Dados → 📊 Excel dos atletas** escolhes um ou mais atletas e a app gera um ficheiro Excel com os separadores *Instruções*, *Atleta*, *Resumo* e *Bancada* (mais a folha *TAC*), com fórmulas, listas e formatação, já preenchido com os tempos. Podes partilhá-lo por WhatsApp, e-mail, OneDrive ou Google Drive. O Excel calcula ao abrir (as pré-visualizações podem aparecer em branco).

   ![Cópia de segurança](docs/tour/10.png)

## 🎯 Distância aos TAC (Zonal e Nacional)

Na ficha de cada atleta, o separador **TAC** compara os tempos com os tempos de admissão da FPN (época 2026/2027) e diz **quanto falta** (ou a margem que já há) para cada campeonato: Zonal, Nacional, etc.

- O escalão sugerido vem do ano de nascimento (Infantis B 2014, Infantis A 2013, Juvenis B 2012, Juvenis A 2011, Juniores 2009-2010, Seniores até 2008). Podes mudá-lo.
- Conta o **melhor tempo individual, na mesma piscina**, obtido **dentro da janela de datas** de cada campeonato (por exemplo, o Zonal de Infantis aceita tempos de 01/01/2026 a 16/02/2027).
- No dia da prova, o **Resumo** da prova mostra o TAC dessa prova e a mensagem de **WhatsApp** inclui quanto falta, ou que o TAC foi conseguido.
- As tabelas estão em [`dados/tac/2026-2027.json`](dados/tac/2026-2027.json) (fonte: Regulamento das Competições Nacionais 2026-2027 da FPN, Anexo a). Para a época seguinte basta acrescentar o ficheiro da nova época.

## Tempos de épocas anteriores

Em **Dados → 📚 Tempos de épocas anteriores** aparece a lista de épocas já publicadas (2025/2026, 2026/2027, …). Tocas em **Importar** (ou **Importar todas**) e os resultados oficiais da ANNP dessa época juntam-se ao teu histórico: o que já tens não é apagado nem duplicado. Quando uma época é atualizada, aparece o botão **Atualizar**. Precisa de internet só nesse momento.

Os pacotes estão em [`dados/epocas/`](dados/epocas/) (cerca de 20 a 40 KB cada, comprimidos). Têm só o necessário: nome, ano de nascimento, clube, licença e os tempos das provas, a partir dos resultados oficiais publicados em [provas.annp.pt](https://provas.annp.pt).

### Acrescentar mais épocas (quem mantém o repositório)

```bash
cd tools && npm install
node make_packs.mjs ficheiro1.lef ficheiro2.lxf resultados.pdf   # aceita LEF, LXF e PDF de resultados
```

As provas combinadas dos escalões mais novos (por exemplo, 25 Costas + 25 Bruços) ficam como «25+25 costas-bruços» e aparecem no fim da lista de provas. Se o PDF não indicar a piscina, usa `--course=C` (curta) ou `--course=L` (longa).

O conversor junta os ficheiros novos aos pacotes que já existem, separa por época (de setembro a agosto), reescreve `dados/epocas/*.json` e atualiza o `index.json`. Depois é só fazer commit e push.

## Formatos aceites

| Ficheiro | Para quê |
|---|---|
| Programa (PDF do Splash Meet Manager) | Dia da prova: séries, pistas, horas; local, morada e link do Maps |
| Resultados `.lxf` / `.lef` (Lenex) | Histórico completo de uma competição, todos os nadadores |
| Resultados PDF (completos ou por prova) | Alternativa ao LXF |
| Excel `.xlsx` (gerado a partir de `dados/modelo/modelo_atleta.zip` com `tools/build_modelo.py`) | Excel por atleta para partilhar |
| Histórico `.json` | Cópia de segurança e histórico inicial |

## Para programadores

HTML/JS simples, sem build. `core.js` (leitura de ficheiros e lógica), `app.js` (interface), `tour.js` (tour guiado), `sw.js` (offline), `lib/` (pdf.js e JSZip), `dados/epocas/` (pacotes por época), `dados/tac/` (tempos de admissão) e `tools/` (conversor de resultados em pacotes). Para testar localmente: `python3 -m http.server` na pasta e abrir `http://localhost:8000`.


## Programas de competições (dados/programas/)

Além dos tempos por época, os **programas** (séries e pistas) podem ser publicados já tratados:

```
cd tools && node make_programs.mjs [--pool=C|L] programa.pdf
```

Cria `dados/programas/<competição>.json` (só as entradas do FC Porto, em formato compacto) e atualiza o `index.json`. Na app: **Dados → 📅 Programas de competições** (importar/abrir; aviso 🔔 quando um programa já importado muda). O mesmo ficheiro `.json` também pode ser carregado diretamente em *Dados → histórico/cópia de segurança (PDF com os dados anexados, ZIP ou JSON)*.
