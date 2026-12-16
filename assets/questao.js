/*
 * Questão — markup e gabarito comuns a todas as questões do site (Histórias, Simulados, Provas e Jogo da Memória).
 * O visual vem do CSS de questões do index.html (.q, .q-id, .opts, .opt, .letter, .why…).
 *
 *   Questao.html({ id, tag, stem, dica, options, aux, refs, leis, riscar })
 *     stem, dica, aux, leis e options[].html já em HTML; riscar = mostra o botão F de cada alternativa.
 *
 *   Questao.porque({ ok, mine, letter, why, anulada })
 *     → { cls, html } da faixa de gabarito: "Correta." / "Errada. Resposta: X." / "Não respondida. Resposta: X.".
 *
 *   Questao.corrige(elQuestao, mine, { letter, why })
 *     corrige a questão: marca correct/wrong, trava as alternativas e o F, mostra why e aux. Devolve true se acertou.
 *
 *   Questao.ativa(elQuestao, { letter, why, aoConferir(ok) })
 *     questão avulsa com o mesmo comportamento das Histórias: clicar marca (clicar de novo desmarca, outra troca),
 *     F risca e bloqueia a alternativa, e o botão Conferir (habilitado com uma alternativa marcada) corrige.
 */
(function () {
  function html({ id, tag = '', stem = '', dica = '', options = [], aux = '', refs = '', leis = '', riscar = true }) {
    return `<div class="q" id="q-${id}" data-id="${id}">
      ${tag ? `<span class="q-tag">${tag}</span>` : ''}
      <div class="q-stem">${/^\s*<p>/.test(stem) ? stem.replace(/^\s*<p>/, `<p><span class="q-id">${id}</span>`) : `<p><span class="q-id">${id}</span></p>${stem}`}</div>
      ${dica ? `<button type="button" class="estudar" aria-expanded="false" title="Mostra a informação de lei que a questão pressupõe">📖 Estudar</button><div class="dica" hidden>${dica}</div>` : ''}
      <div class="opts" role="radiogroup" aria-label="Alternativas da questão ${id}">
        ${options.map(o => `<div class="opt-row"><button type="button" class="opt" role="radio" data-l="${o.letter}"><span class="letter">${o.letter}</span><span class="opt-txt">${o.html}</span></button>${riscar ? `<button type="button" class="riscar" data-l="${o.letter}" aria-pressed="false" title="Marcar a alternativa ${o.letter} como falsa (risca e bloqueia). Clique de novo para desfazer">F</button>` : ''}</div>`).join('')}
      </div>
      <div class="why" hidden></div>
      ${aux ? `<div class="aux" hidden><b>📚 Para complementar:</b> ${aux}</div>` : ''}
      ${refs ? `<div class="q-refs">${refs}</div>` : ''}
      ${leis}
    </div>`;
  }

  function porque({ ok, mine, letter, why = '', anulada = false }) {
    if (anulada) return { cls: 'why ok', html: `<b class="tag">Questão anulada.</b> ${why}` };
    return {
      cls: 'why ' + (ok ? 'ok' : mine ? 'bad' : 'skip'),
      html: `<b class="tag">${ok ? 'Correta.' : mine ? `Errada. Resposta: ${letter}.` : `Não respondida. Resposta: ${letter}.`}</b> ${why}`
    };
  }

  function corrige(el, mine, { letter, why }) {
    const ok = mine === letter;
    el.querySelectorAll('.opt').forEach(b => {
      b.disabled = true; b.setAttribute('aria-checked', b.dataset.l === mine);
      b.className = 'opt' + (b.dataset.l === letter ? ' correct' : b.dataset.l === mine ? ' wrong' : '');
    });
    const w = el.querySelector('.why'), p = porque({ ok, mine, letter, why });
    w.className = p.cls; w.innerHTML = p.html; w.hidden = false;
    el.querySelectorAll('.riscar').forEach(f => { f.disabled = true; });
    const aux = el.querySelector('.aux'); if (aux) aux.hidden = false;
    return ok;
  }

  function ativa(el, { letter, why, aoConferir }) {
    let mine = null, feita = false; const riscadas = new Set();
    el.querySelector('.opts').insertAdjacentHTML('afterend', '<div class="q-acoes"><button type="button" class="btn primary q-conferir" disabled>Conferir</button></div>');
    const btn = el.querySelector('.q-conferir');
    const pinta = () => {
      el.querySelectorAll('.opt').forEach(b => {
        const l = b.dataset.l, r = riscadas.has(l);
        b.disabled = r; b.setAttribute('aria-checked', l === mine);
        b.className = 'opt' + (l === mine ? ' selected' : '') + (r ? ' riscada' : '');
        const f = b.nextElementSibling;
        if (f?.classList.contains('riscar')) { f.classList.toggle('on', r); f.setAttribute('aria-pressed', r); f.hidden = l === mine; }
      });
      btn.disabled = !mine;
    };
    el.addEventListener('click', e => {
      if (feita) return;
      const f = e.target.closest('.riscar');
      if (f) { const l = f.dataset.l; riscadas.has(l) ? riscadas.delete(l) : riscadas.add(l); if (mine === l) mine = null; pinta(); return; }
      if (e.target.closest('.q-conferir')) {
        if (!mine) return; feita = true; btn.closest('.q-acoes').remove();
        const ok = corrige(el, mine, { letter, why }); el.querySelectorAll('.opt').forEach(b => b.classList.toggle('riscada', riscadas.has(b.dataset.l)));
        aoConferir?.(ok); return;
      }
      const b = e.target.closest('.opt'); if (!b || b.disabled) return;
      mine = mine === b.dataset.l ? null : b.dataset.l; pinta();
    });
    pinta();
  }

  window.Questao = { html, porque, corrige, ativa };
})();
