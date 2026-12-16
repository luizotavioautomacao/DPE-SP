/*
 * Jogo da Memória — módulo independente do leitor.
 *
 *   Memoria.montar(elemento, pares, { id, titulos })   — cada jogo sorteia 3 pares (tabuleiro 3 x 2)
 *     pares   : [{ a: 'texto da carta A', b: 'texto da carta B' }, ...]  (um par = carta A + carta B)
 *     id      : chave para guardar o melhor resultado no navegador (localStorage)
 *     titulos : rótulos das duas metades, ex.: ['Número', 'Onde']
 *
 *     questoes: { 'texto da carta A': [questões] } (opcional) — 3 s depois de fechar o tabuleiro, as questões dos pares aparecem uma
 *               por vez no alto do jogo (a nova entra embaixo),
 *               com o markup e o comportamento comuns de assets/questao.js (marcar, F, Conferir — como nas Histórias)
 *
 *   Memoria.paresDaTabela(markdown, tituloDaSecao)
 *     lê a primeira tabela de 2+ colunas depois do título (## ...) e devolve os pares (coluna 1 × coluna 2).
 *
 *   Memoria.questoesDoMarkdown(markdown)
 *     lê o trecho entre <!-- memoria-questoes --> e <!-- /memoria-questoes -->: um ou mais blocos "### <carta A>" por par,
 *     o enunciado, as alternativas "- A) …" e a linha "> ✅ **C** — comentário".
 *
 * O CSS vem embutido e usa as variáveis de cor da página (--surface, --accent…), com valores de reserva.
 */
(function () {
  const CSS = `
.mem { margin: 16px 0 28px; }
.mem-barra { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; margin-bottom: 14px; font-size: .92rem; }
.mem-barra button { font: inherit; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border, #ddd);
  background: var(--surface, #fff); color: inherit; cursor: pointer; }
.mem-barra button:hover { border-color: var(--accent, #1f4e79); color: var(--accent, #1f4e79); }
.mem-placar { margin-left: auto; color: var(--muted, #777); }
.mem-dado { display: inline-block; font-size: 1.8rem; line-height: 1; }
.mem-dado.gira { animation: mem-gira .8s ease-in-out; }
.mem-dado.esperando { animation: mem-gira .8s linear infinite; }
.mem-barra button:disabled { opacity: .45; cursor: default; }
@keyframes mem-gira { to { transform: rotate(720deg); } }
.mem-grade { display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: 1fr; gap: 10px; }
.mem-prox { display: block; margin: 14px auto; }
.mem-carta { display: grid; min-width: 0; min-height: 130px; border: 0; padding: 0; background: none; cursor: pointer; perspective: 800px; font: inherit; color: inherit; }
.mem-face { grid-area: 1 / 1; min-width: 0; overflow-wrap: anywhere; display: flex; align-items: center; justify-content: center; text-align: center; padding: 10px;
  border-radius: 12px; border: 1px solid var(--border, #ddd); backface-visibility: hidden; transition: transform .35s ease; line-height: 1.3; }
.mem-verso { background: var(--accent, #1f4e79); color: #fff; font-size: 1.6rem; }
.mem-frente { background: var(--surface, #fff); transform: rotateY(180deg); font-size: .82rem; flex-direction: column; gap: 4px; }
.mem-frente small { font-size: .68rem; text-transform: uppercase; letter-spacing: .04em; color: var(--muted, #777); }
.mem-frente.num { font-size: 1.15rem; font-weight: 700; }
.mem-carta.virada .mem-verso { transform: rotateY(180deg); }
.mem-carta.virada .mem-frente { transform: rotateY(360deg); }
.mem-carta.par .mem-frente { border-color: var(--ok, #2e7d4f); background: var(--ok-soft, #e6f4ec); }
.mem-carta.erro .mem-frente { border-color: #c0392b; }
.mem-carta:focus-visible { outline: 2px solid var(--accent, #1f4e79); outline-offset: 2px; border-radius: 12px; }
.mem-fim { margin-top: 16px; padding: 14px 16px; border-radius: 10px; background: var(--ok-soft, #e6f4ec); border: 1px solid var(--ok, #2e7d4f); }
.mem-topo { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: flex-start; justify-content: space-between; margin-bottom: 14px; font-size: .9rem; }
.mem-lista { flex: 1 1 180px; }
.mem-gauge { display: inline-flex; gap: 8px; align-items: center; color: var(--muted, #777); }
.mem-gauge meter { width: 110px; height: 14px; }
.mem-questoes:not(:empty) { margin-bottom: 18px; }
.mem .mem-placar, .mem .mem-fim { display: none; } /* ocultos a pedido; o recorde continua sendo guardado */
@media (prefers-reduced-motion: reduce) { .mem-face { transition: none; } .mem-dado.gira, .mem-dado.esperando { animation: none; } }
`;
  let cssPosto = false;
  const poeCss = () => { if (cssPosto) return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssPosto = true; };
  const limpa = t => t.replace(/\*\*|__|`/g, '').replace(/<br\s*\/?>/gi, ' ').trim();
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const embaralha = v => { const a = v.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const guarda = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
                   set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  const negrito = t => esc(t).replace(/\u0001(.+?)\u0001/g, '<b>$1</b>');
  function paresDaTabela(md, titulo) {
    const linhas = md.split(/\r?\n/);
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    let i = titulo ? linhas.findIndex(l => /^#{1,6}\s/.test(l) && norm(l).includes(norm(titulo))) : 0;
    if (i < 0) return [];
    const pares = [];
    for (i++; i < linhas.length; i++) {
      const l = linhas[i].trim();
      if (/^#{1,6}\s/.test(l) && pares.length) break;
      if (!l.startsWith('|')) { if (pares.length) break; continue; }
      const cel = l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (cel.length < 2 || cel.every(c => /^:?-{2,}:?$/.test(c))) continue;
      pares.push({ a: limpa(cel[0]), b: limpa(cel[1]), bn: limpa(cel[1].replace(/\*\*/g, '\u0001')) }); // bn: carta B com o negrito marcado
    }
    return pares.slice(1); // a primeira linha é o cabeçalho
  }

  function questoesDoMarkdown(md) {
    const m = md.match(/<!--\s*memoria-questoes\s*-->([\s\S]*?)(?:<!--\s*\/memoria-questoes\s*-->|$)/);
    if (!m) return {};
    const out = {};
    for (const bloco of m[1].split(/^### /m).slice(1)) {
      const linhas = bloco.split(/\r?\n/), chave = limpa(linhas[0]);
      const alts = [], enun = []; let correta = '', comentario = '';
      for (const l of linhas.slice(1)) {
        const a = l.match(/^-\s*([A-E])\)\s*(.+)$/), g = l.match(/^>\s*✅\s*\*\*([A-E])\*\*\s*[—-]?\s*(.*)$/);
        if (a) alts.push({ l: a[1], t: a[2].trim() });
        else if (g) { correta = g[1]; comentario = g[2].trim(); }
        else if (l.trim() && !alts.length) enun.push(l.trim());
      }
      if (alts.length && correta) (out[chave] ||= []).push({ enunciado: enun.join(' '), alts, correta, comentario });
    }
    return out;
  }
  // Markdown em linha: usa o marked da página se houver; senão só **negrito**
  const inline = t => window.marked?.parseInline ? marked.parseInline(t) : esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  function montar(el, todos, op = {}) {
    poeCss();
    const titulos = op.titulos || ['A', 'B'];
    const chave = 'dpesp:memoria:' + (op.id || 'jogo');
    const questoes = op.questoes || {}, temQ = Object.keys(questoes).length > 0;
    const n = Math.min(3, todos.length);
    let cartas = [], abertas = [], jogadas = 0, achados = 0, inicio = 0, relogio = null, travado = false;
    let respondidas = 0, certas = 0, feitas = 0, terminou = null, fila = [], espera = null, volta = null, rodada = 0;

    el.classList.add('mem');
    el.innerHTML = `
      <div class="mem-questoes" aria-live="polite"></div>
      <div class="mem-topo">
        <details class="mem-lista"><summary>Ver todos os pares (${todos.length})</summary><ul>${todos.map(p => `<li><b>${esc(p.a)}</b> — ${p.bn ? negrito(p.bn) : esc(p.b)}</li>`).join('')}</ul></details>
        ${temQ ? '<div class="mem-gauge"><meter min="0"></meter><span></span></div>' : ''}
      </div>
      <div class="mem-barra">
        <span class="mem-dado" aria-hidden="true">🎲</span>
        <button type="button" data-acao="novo">Novo jogo</button>
        <span class="mem-placar" aria-live="polite"></span>
      </div>
      <div class="mem-grade" role="grid"></div>
      <div class="mem-fim" hidden></div>`;
    const grade = el.querySelector('.mem-grade'), placar = el.querySelector('.mem-placar'), fim = el.querySelector('.mem-fim'), blocoQ = el.querySelector('.mem-questoes'), dado = el.querySelector('.mem-dado'), botaoNovo = el.querySelector('[data-acao="novo"]');

    const chaveResolvidas = chave + ':resolvidas';
    // Medidor: questões já conferidas neste navegador (sem contar repetidas) sobre o total do jogo
    const idQ = (par, q) => par + '|' + q.enunciado;
    const todasQ = todos.flatMap(p => (questoes[p.a] || []).map(q => idQ(p.a, q)));
    const resolvidas = () => new Set(guarda.get(chaveResolvidas) || []);
    function medidor() {
      const g = el.querySelector('.mem-gauge'); if (!g) return;
      const feito = resolvidas(), k = todasQ.filter(i => feito.has(i)).length, m = g.querySelector('meter');
      m.max = todasQ.length; m.value = k;
      g.querySelector('span').textContent = `${k} de ${todasQ.length} questões resolvidas`;
      m.setAttribute('aria-label', g.querySelector('span').textContent);
    }
    medidor();

    const tempo = () => inicio ? Math.round((Date.now() - inicio) / 1000) : 0;
    const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const recorde = () => (guarda.get(chave) || {})[n];
    const pinta = () => {
      const r = recorde();
      placar.textContent = `Pares: ${achados}/${n} · Jogadas: ${jogadas}${temQ ? ` · Questões: ${certas}/${respondidas}` : ''} · Tempo: ${mmss(tempo())}${r ? ` · Melhor: ${r.jogadas} ${r.jogadas === 1 ? 'jogada' : 'jogadas'}` : ''}`;
    };

    function novo() {
      clearInterval(relogio); relogio = null; inicio = 0; jogadas = 0; achados = 0; abertas = []; travado = false; fim.hidden = true;
      respondidas = 0; certas = 0; feitas = 0; terminou = null; fila = []; blocoQ.innerHTML = '';
      clearTimeout(espera); clearTimeout(volta); travado = true; grade.innerHTML = '';
      dado.classList.remove('gira'); void dado.offsetWidth; dado.classList.add('gira'); pinta();
      const esta = ++rodada;
      setTimeout(() => { if (esta === rodada) sorteia(); }, 800);
    }

    function sorteia() {
      travado = false;
      const escolhidos = embaralha(todos).slice(0, n);
      cartas = embaralha(escolhidos.flatMap((p, k) => [{ par: k, lado: 0, txt: p.a }, { par: k, lado: 1, txt: p.b, rico: p.bn }]));
      grade.innerHTML = cartas.map((c, i) => `
        <button type="button" class="mem-carta" data-i="${i}" aria-label="Carta ${i + 1}, virada para baixo">
          <span class="mem-face mem-verso" aria-hidden="true">?</span>
          <span class="mem-face mem-frente${c.lado === 0 ? ' num' : ''}"><small>${esc(titulos[c.lado])}</small><span>${c.rico ? negrito(c.rico) : esc(c.txt)}</span></span>
        </button>`).join('');
      pinta();
    }

    function fechaErradas() {
      clearTimeout(volta);
      abertas.forEach(b => { b.classList.remove('virada', 'erro'); b.setAttribute('aria-label', 'Carta virada para baixo'); });
      abertas = [];
    }

    function vira(btn) {
      if (abertas.length === 2) { // havia um par errado à mostra: o clique fecha; em outra carta, já a abre
        const eraErrada = abertas.includes(btn);
        fechaErradas();
        if (eraErrada) return;
      }
      const i = +btn.dataset.i, c = cartas[i];
      if (travado || btn.classList.contains('virada')) return;
      if (!inicio) { inicio = Date.now(); relogio = setInterval(pinta, 1000); }
      btn.classList.add('virada'); btn.setAttribute('aria-label', `${titulos[c.lado]}: ${c.txt}`);
      abertas.push(btn);
      if (abertas.length < 2) return;
      jogadas++;
      const [x, y] = abertas.map(b => cartas[+b.dataset.i]);
      if (x.par === y.par && x.lado !== y.lado) {
        abertas.forEach(b => b.classList.add('par')); abertas = []; achados++;
        const chave = cartas.find(c => c.par === x.par && c.lado === 0).txt, qs = questoes[chave] || [];
        fila.push(...qs.map(q => ({ q, chave })));
        if (achados === n) termina();
      } else {
        // par errado: fica aberto até o próximo clique no tabuleiro ou por 60 s
        abertas.forEach(b => b.classList.add('erro'));
        volta = setTimeout(fechaErradas, 60000);
      }
      pinta();
    }

    // Questões dos pares: uma por vez, com layout e comportamento comuns (assets/questao.js). A nova entra embaixo da anterior.
    // Enquanto as questões não aparecem: dado girando e "Novo jogo" desativado
    function aguarda(sim) { botaoNovo.disabled = sim; dado.classList.remove('gira'); dado.classList.toggle('esperando', sim); }
    function pergunta() {
      aguarda(false);
      if (!window.Questao || !fila.length) return;
      const { q, chave } = fila.shift();
      const id = 'P' + (++feitas), caixa = document.createElement('div');
      caixa.innerHTML = Questao.html({
        id, tag: `Par: ${esc(chave)}`, stem: `<p>${inline(q.enunciado)}</p>`,
        options: q.alts.map(a => ({ letter: a.l, html: inline(a.t) }))
      });
      const qEl = caixa.firstElementChild;
      blocoQ.append(qEl);
      Questao.ativa(qEl, { letter: q.correta, why: inline(q.comentario), aoConferir: ok => {
        respondidas++; if (ok) certas++; pinta(); fimTexto();
        guarda.set(chaveResolvidas, [...resolvidas().add(idQ(chave, q))]); medidor();
        if (fila.length) qEl.insertAdjacentHTML('beforeend', '<button type="button" class="btn primary mem-prox">Próxima questão ▼</button>');
        qEl.querySelector('.mem-prox')?.addEventListener('click', e => { e.target.remove(); pergunta(); });
      } });
      qEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function termina() {
      clearInterval(relogio); relogio = null;
      const s = tempo(), r = recorde(), melhor = !r || jogadas < r.jogadas;
      if (melhor) { const g = guarda.get(chave) || {}; g[n] = { jogadas, tempo: s }; guarda.set(chave, g); }
      terminou = { s, r, melhor }; fimTexto(); pinta();
      if (fila.length) { aguarda(true); espera = setTimeout(pergunta, 3000); }
    }
    function fimTexto() {
      const { s, r, melhor } = terminou, pend = feitas - respondidas + fila.length;
      fim.hidden = false;
      fim.innerHTML = `🎉 <b>Completo!</b> ${n} ${n === 1 ? 'par' : 'pares'} em <b>${jogadas}</b> ${jogadas === 1 ? 'jogada' : 'jogadas'} e ${mmss(s)}${melhor ? ' — <b>novo recorde</b> nesta rodada.' : `. Melhor: ${r.jogadas} ${r.jogadas === 1 ? 'jogada' : 'jogadas'}.`} (O mínimo possível é ${n}.)${temQ ? ` Questões: <b>${certas}</b> de ${respondidas} certas${pend > 0 ? ` · faltam ${pend}` : ''}.` : ''}`;
    }

    grade.addEventListener('click', e => { const b = e.target.closest('.mem-carta'); if (b) vira(b); });
    el.querySelector('[data-acao="novo"]').addEventListener('click', novo);
    novo();
    return { novo };
  }

  window.Memoria = { montar, paresDaTabela, questoesDoMarkdown };
})();
