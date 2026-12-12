'use strict';
// ===== Tour guiado da Bancada =====
const TOUR = [
  { t: 'Bem-vindo à Bancada 🏊', x: 'App para pais de nadadores: tem o <b>histórico de tempos</b> sempre à mão, deixa <b>comparar</b> atletas, ajuda no <b>dia da prova</b> e prepara o que precisas de enviar à família ou colar no Excel.<br><br><b>Os dados ficam só neste telemóvel.</b> Demora 1 minuto a ver.' },
  { t: '1 · Carregar os dados', v: 'data', n: 'data', x: 'Em <b>Dados</b> carregas tudo o que a app usa:<br>• <b>Histórico</b> da família (ficheiro PDF, ZIP ou JSON, só uma vez)<br>• <b>Resultados</b> de torneios (LXF ou PDF) — entram todos os nadadores<br>• <b>📚 Épocas anteriores</b>: um toque importa os tempos oficiais de cada época<br>• <b>Programa</b> da competição (PDF) para o dia da prova<br>Podes escolher vários ficheiros de uma vez.' },
  { t: '2 · Atletas e histórico', v: 'ath', n: 'ath', x: 'Procura qualquer nadador. A ficha mostra os <b>melhores tempos</b>, o <b>histórico</b> de cada prova com a evolução e as <b>competições</b>. O separador <b>🎯 TAC</b> mostra quanto falta para os tempos de acesso dos <b>Campeonatos Zonais e Nacionais</b>. Toca em ☆ para <b>seguir</b> os teus filhos: passam a aparecer em primeiro lugar.' },
  { t: '3 · Comparar', v: 'cmp', n: 'cmp', x: 'Junta até 4 atletas (os teus filhos e os amigos) e vê o <b>gráfico</b> da evolução e a <b>tabela de melhores tempos</b> lado a lado. Funciona mesmo sem estares numa competição.' },
  { t: '4 · Dia da prova', v: 'home', n: 'home', x: 'Carrega o <b>programa (PDF)</b> e o Início passa a mostrar a <b>contagem decrescente</b> para a próxima prova, com a série, a pista e a hora a que deves ir para a <b>câmara de chamada</b>.' },
  { t: '5 · Lançar o tempo', x: 'Toca na prova e escreve o tempo assim que a vês terminar (<b>1:45.84</b> ou <b>28,31</b>). A app compara com o histórico e prepara a mensagem: <b>WhatsApp</b>, <b>Partilhar</b> ou <b>Copiar</b>.<br><br>Se viste a prova, <b>não precisas de carregar resultados</b>. Só os usas nas provas que não viste.' },
  { t: '6 · Linha para o Excel', x: 'Com o tempo lançado, o botão <b>📋 Linha para o Excel</b> monta a linha da competição, com as colunas certas. <b>Copiar linha</b> ou <b>.xlsx</b>, e colas na folha do atleta no ficheiro da família.' },
  { t: '7 · Certificado', v: 'cert', n: 'cert', x: 'Escolhe a competição e o atleta e a app cria um <b>certificado de participação em A4</b>, com a data da competição, os tempos e os recordes pessoais. «Guardar como PDF» e está pronto a imprimir.' },
  { t: '8 · Convite para a família', v: 'home', n: 'home', x: 'No Início, <b>✉️ Convite família</b> escreve a mensagem com a piscina, a morada, o link do Google Maps, o dia e as <b>provas e horas</b> do atleta, com o pedido «cheguem mais cedo» e «confirmem a presença». Podes editar o texto e enviar por WhatsApp.' },
  { t: '9 · Cópia de segurança', v: 'data', n: 'data', x: 'Tudo fica guardado neste aparelho. Em <b>Dados → Exportar tudo</b> fazes uma cópia, que também serve para passar os dados a outro telemóvel. Com <b>📊 Excel dos atletas</b> geras um Excel completo (Registo, Resumo e Bancada) de um ou mais atletas e partilhas por WhatsApp, OneDrive ou Google Drive.<br><br>Dica: no menu do navegador escolhe <b>«Adicionar ao ecrã inicial»</b> e a app abre como uma app normal.' },
  { t: 'Pronto! 🎉', x: 'Podes rever este tour quando quiseres, no botão <b>?</b> do canto superior direito.<br><br>Bons tempos para a bancada! 💙' }
];
let TI = 0;
function tourEl() {
  let o = document.getElementById('tour');
  if (!o) { o = document.createElement('div'); o.id = 'tour'; o.innerHTML = '<div id="tspot"></div><div id="tcard" role="dialog" aria-live="polite"></div>'; document.body.appendChild(o); }
  return o;
}
function tourStart() { TI = 0; tourEl().classList.add('on'); tourShow(); }
function tourEnd() { const o = document.getElementById('tour'); if (o) o.classList.remove('on'); S.tourDone = true; save(); go('home'); }
function tourGo(d) { TI = Math.max(0, Math.min(TOUR.length - 1, TI + d)); tourShow(); }
function tourShow() {
  const s = TOUR[TI], sp = document.getElementById('tspot'), card = document.getElementById('tcard'), last = TI === TOUR.length - 1;
  if (s.v) go(s.v); else if (typeof exClose === 'function') exClose();
  window.scrollTo(0, 0);
  const tg = s.n ? document.querySelector(`nav button[data-v="${s.n}"]`) : null;
  if (tg) { const r = tg.getBoundingClientRect(); Object.assign(sp.style, { display: 'block', left: r.left + 4 + 'px', top: r.top + 2 + 'px', width: r.width - 8 + 'px', height: r.height - 4 + 'px' }); } else sp.style.display = 'none';
  card.className = tg ? 'low' : 'mid';
  card.innerHTML = `<div class="tdots">${TOUR.map((_, i) => `<i class="${i === TI ? 'on' : ''}"></i>`).join('')}</div><h3>${s.t}</h3><p>${s.x}</p>
   <div class="tbtn">${last ? '' : '<button class="sm" onclick="tourEnd()">Saltar</button>'}<span style="flex:1"></span>${TI ? '<button class="sm" onclick="tourGo(-1)">◀ Anterior</button>' : ''}<button class="big" onclick="${last ? 'tourEnd()' : 'tourGo(1)'}">${last ? 'Começar' : 'Seguinte ▶'}</button></div>`;
}
window.addEventListener('resize', () => { if (document.getElementById('tour') && document.getElementById('tour').classList.contains('on')) tourShow(); });
function tourAuto() { if (!S.tourDone) tourStart(); }
