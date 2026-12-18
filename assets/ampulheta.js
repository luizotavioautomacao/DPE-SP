// Plugin Ampulheta: cronômetro flutuante com start/pause, igual em front-end/ e DPE-SP/ (ao mudar, copie para os dois).
//   const amp = Ampulheta.criar({ chave: 'tjsp:prova', depois: botao });  // entra à direita do botão; o tempo fica salvo em <chave>:tempo
//   amp.start(); amp.pause(); amp.zerar(); amp.ms(); amp.rodando(); amp.trava(true); Ampulheta.formata(ms), Ampulheta.media(ms)
// A areia escoa em um ciclo; ao fim de cada ciclo a ampulheta dá meio giro e a areia volta para cima.
window.Ampulheta = (() => {
  // ⏱️ Tempos (em milissegundos): troque aqui para testar
  const TEMPOS = {
    ciclo: 10_000,     // areia escoa e a ampulheta vira a cada ciclo
    animacaoGiro: 900, // duração do meio giro
    atualiza: 250,     // de quanto em quanto tempo a tela é atualizada
  };
  const CSS = `
.ampulheta { display: inline-flex; align-items: center; gap: 8px; flex: none; padding: 5px 12px 5px 9px; border-radius: 99px; cursor: pointer;
  border: 1px solid color-mix(in srgb, #c8912e 55%, var(--border)); background: linear-gradient(180deg, var(--surface), color-mix(in srgb, #e9b44c 16%, var(--surface)));
  color: inherit; box-shadow: var(--shadow), inset 0 1px 0 rgba(255,255,255,.35); font: 600 .95rem system-ui, sans-serif; transition: transform .12s, box-shadow .2s; }
.ampulheta:hover:not(:disabled) { transform: translateY(-1px); }
.ampulheta:disabled { cursor: default; filter: saturate(.55); }
.ampulheta .a-vidro { width: 24px; height: 34px; flex: none; }
.ampulheta time { font-variant-numeric: tabular-nums; min-width: 2.9em; text-align: center; }
.ampulheta .a-acao { width: 1em; font-size: .75rem; text-align: center; color: #b07a1e; }
.ampulheta .a-fio { opacity: 0; }
.ampulheta.rodando .a-fio { opacity: 1; animation: a-cai .5s linear infinite; }
@keyframes a-cai { to { stroke-dashoffset: -6; } }
@media (max-width: 520px) { /* tela estreita: o progresso fica numa linha e os botões na de baixo */
  .bar-inner:has(.ampulheta) { flex-wrap: wrap; justify-content: flex-end; row-gap: 8px; }
  .bar-inner:has(.ampulheta) .progress { flex-basis: 100%; } }
@media (max-width: 420px) { .ampulheta { gap: 5px; padding: 4px 8px 4px 6px; font-size: .85rem; } .ampulheta .a-vidro { width: 18px; height: 26px; } }
@media (prefers-reduced-motion: reduce) { .ampulheta .a-fio { animation: none !important; } }
@media print { .ampulheta { display: none !important; } }`;

  const SVG = `<svg class="a-vidro" viewBox="0 0 24 34" aria-hidden="true">
    <defs><linearGradient id="a-areia" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d27a"/><stop offset="1" stop-color="#c8862a"/></linearGradient>
      <linearGradient id="a-madeira" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9813f"/><stop offset="1" stop-color="#6e4420"/></linearGradient></defs>
    <path d="M5 5c0 7 5.5 8.5 5.5 12S5 22 5 29h14c0-7-5.5-8.5-5.5-12S19 12 19 5z" fill="rgba(150,200,230,.22)" stroke="#8aa9bd" stroke-width="1.2"/>
    <path class="a-cima" d="M7 8h10c-.6 3.5-5 5.5-5 8.5 0-3-4.4-5-5-8.5z" fill="url(#a-areia)"/>
    <path class="a-fio" d="M12 16.5V28" stroke="#d99b35" stroke-width="1.1" stroke-dasharray="2 1" fill="none"/>
    <path class="a-baixo" d="M6.2 28.5c.3-3.5 3.3-5.5 5.8-7 2.5 1.5 5.5 3.5 5.8 7z" fill="url(#a-areia)"/>
    <path d="M7.5 7.5c.3 2.5 1.5 4 2.8 5.5" stroke="#fff" stroke-opacity=".7" stroke-width="1" fill="none" stroke-linecap="round"/>
    <rect x="1.5" y="1.5" width="21" height="4" rx="1.5" fill="url(#a-madeira)"/><rect x="1.5" y="28.5" width="21" height="4" rx="1.5" fill="url(#a-madeira)"/>
  </svg>`;

  const formata = ms => {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, d = n => String(n).padStart(2, '0');
    return (h ? h + ':' : '') + d(m) + ':' + d(s % 60);
  };

  // média curta aparece em segundos com uma casa ("0,5 s"), senão em mm:ss
  const media = ms => ms < 60000 ? (ms / 1000).toFixed(1).replace('.', ',') + ' s' : formata(ms);

  function criar({ chave, depois } = {}) {
    if (!document.getElementById('ampulheta-css')) {
      const st = document.createElement('style'); st.id = 'ampulheta-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    document.querySelector('.ampulheta')?.remove();
    const K = chave + ':tempo';
    let acumulado = 0, desde = null, relogio = null, travada = false;
    try { acumulado = Number(localStorage.getItem(K)) || 0; } catch {}
    let ciclos = Math.floor(acumulado / TEMPOS.ciclo); // tempo já salvo não faz a ampulheta virar ao abrir

    const el = document.createElement('button');
    el.type = 'button'; el.className = 'ampulheta';
    el.innerHTML = `${SVG}<time>00:00</time><span class="a-acao" aria-hidden="true"></span>`;
    depois ? depois.after(el) : document.body.appendChild(el);
    const svg = el.querySelector('.a-vidro'), tempo = el.querySelector('time'), acao = el.querySelector('.a-acao');
    const cima = el.querySelector('.a-cima'), baixo = el.querySelector('.a-baixo');
    cima.style.transformOrigin = '12px 16.5px'; baixo.style.transformOrigin = '12px 28.5px';

    const ms = () => acumulado + (desde ? Date.now() - desde : 0);
    const salva = () => { try { ms() ? localStorage.setItem(K, String(Math.round(ms()))) : localStorage.removeItem(K); } catch {} };
    function pinta() {
      const t = ms(), f = (t % TEMPOS.ciclo) / TEMPOS.ciclo;
      tempo.textContent = formata(t);
      cima.style.transform = `scale(${1 - f})`; baixo.style.transform = `scale(${f})`;
      // meio giro ao virar o ciclo: o desenho já está com a areia em cima, então parte de -180° (areia embaixo) até 0°
      const n = Math.floor(t / TEMPOS.ciclo);
      if (n > ciclos && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        svg.animate([{ transform: 'rotate(-180deg)' }, { transform: 'rotate(0deg)' }], { duration: TEMPOS.animacaoGiro, easing: 'ease-in-out' });
      ciclos = n;
      const rotulo = desde ? 'Pausar o tempo' : t ? 'Continuar o tempo' : 'Start: começar o tempo';
      acao.textContent = desde ? '❚❚' : '▶';
      el.classList.toggle('rodando', !!desde);
      el.title = rotulo; el.setAttribute('aria-label', `${rotulo} (${formata(t)})`);
      el.disabled = travada;
    }
    function start() {
      if (desde || travada) return;
      desde = Date.now();
      relogio = setInterval(() => { pinta(); salva(); }, TEMPOS.atualiza);
      pinta();
    }
    function pause() {
      if (!desde) return;
      acumulado = ms(); desde = null; clearInterval(relogio);
      salva(); pinta();
    }
    function zerar() { pause(); acumulado = 0; salva(); pinta(); }
    function trava(v) { if (v) pause(); travada = v; pinta(); }
    el.onclick = () => (desde ? pause() : start());
    addEventListener('pagehide', pause); // tempo com a página fechada não conta
    pinta();
    return { start, pause, zerar, trava, ms, rodando: () => !!desde };
  }
  return { criar, formata, media };
})();
