/**
 * Cada execução ganha a sua pasta em reports/:
 *   reports/<data>_<cargo>/relatorio.html   relatório
 *   reports/<data>_<cargo>/dados.json       vagas coletadas (para reprocessar)
 *   reports/<data>_<cargo>/prints/          prints da execução (e os que você quiser guardar)
 *   reports/ultimo-relatorio.html           cópia do relatório mais recente
 */
const fs = require('fs');
const path = require('path');
const { analisarVaga, resumir, tituloCombina, normalizar } = require('./analisador');

const RAIZ = path.resolve(__dirname, '..');
const PASTA_RELATORIOS = path.join(RAIZ, 'reports');

function carregarPerfil(perfil) {
  const perfis = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config', 'perfis.json'), 'utf-8'));
  if (!perfis[perfil]) {
    throw new Error(`Perfil "${perfil}" não existe em config/perfis.json. Perfis disponíveis: ${Object.keys(perfis).join(', ')}`);
  }
  return perfis[perfil];
}

function carimbo(data = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}_${p(data.getHours())}-${p(data.getMinutes())}-${p(data.getSeconds())}`;
}

const dataHora = (valor) => new Date(valor || Date.now()).toLocaleString('pt-BR');

function esc(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** cria reports/<data>_<cargo>/ com a subpasta prints/ */
function criarPastaExecucao(rotulo = 'busca') {
  const slug = normalizar(rotulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'busca';
  const pasta = path.join(PASTA_RELATORIOS, `${carimbo()}_${slug}`);
  fs.mkdirSync(path.join(pasta, 'prints'), { recursive: true });
  return pasta;
}

/** pasta de execução mais recente que tenha dados.json */
function pastaMaisRecente() {
  if (!fs.existsSync(PASTA_RELATORIOS)) return null;
  return (
    fs
      .readdirSync(PASTA_RELATORIOS, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(PASTA_RELATORIOS, d.name, 'dados.json')))
      .map((d) => path.join(PASTA_RELATORIOS, d.name))
      .sort()
      .pop() || null
  );
}

/** grava as vagas coletadas em <pasta>/dados.json (usado durante a coleta para não perder progresso) */
function salvarDadosBrutos({ meta, vagas }, pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, 'dados.json');
  fs.writeFileSync(destino, JSON.stringify({ meta, vagas }, null, 2), 'utf-8');
  return destino;
}

function gerarRelatorio({ meta, vagas }, { pasta, atualizarUltimo = true } = {}) {
  const { titulos, palavrasChave } = carregarPerfil(meta.perfil);
  // ao reprocessar dados antigos, aplica também o filtro de título atual
  const descartadas = [...(meta.descartadas || [])];
  const daArea = vagas.filter((v) => {
    if (tituloCombina(v.titulo, titulos)) return true;
    if (!descartadas.some((d) => d.id === v.id)) descartadas.push({ id: v.id, titulo: v.titulo, empresa: v.empresa, url: v.url });
    return false;
  });
  const analisadas = daArea.map((v) => ({ ...v, ...analisarVaga(v, palavrasChave) }));
  const resumo = resumir(analisadas, palavrasChave);

  const destino = pasta || criarPastaExecucao(meta.exemplo ? `${meta.cargo} exemplo` : meta.cargo);
  salvarDadosBrutos({ meta, vagas }, destino);
  const html = montarHtml({ meta, analisadas, resumo, descartadas });
  const arquivoHtml = path.join(destino, 'relatorio.html');
  fs.writeFileSync(arquivoHtml, html, 'utf-8');
  if (atualizarUltimo) fs.writeFileSync(path.join(PASTA_RELATORIOS, 'ultimo-relatorio.html'), html, 'utf-8');

  return { arquivoHtml, pasta: destino, totalVagas: resumo.totalVagas, resumo, descartadas };
}

function montarHtml({ meta, analisadas, resumo, descartadas = [] }) {
  const encontradasNoTotal = resumo.porCategoria.filter((c) => c.quantidade > 0);
  const top = encontradasNoTotal[0];
  const ordemSenioridade = ['Estágio', 'Júnior', 'Pleno', 'Sênior', 'Não informado'];

  const barras = resumo.porCategoria
    .map(
      (c) => `
      <button class="barra" data-categoria="${esc(c.categoria)}" ${c.quantidade ? '' : 'disabled'}
        aria-label="${esc(c.categoria)}: ${c.quantidade} de ${resumo.totalVagas} vagas (${c.percentual}%)">
        <span class="barra-nome">${esc(c.categoria)}</span>
        <span class="barra-trilho"><span class="barra-valor" style="width:${c.percentual}%"></span></span>
        <span class="barra-num">${c.quantidade} <small>(${c.percentual}%)</small></span>
        <span class="dica" role="tooltip">${esc(c.categoria)}<br><b>${c.quantidade}</b> de ${resumo.totalVagas} vagas pedem isso</span>
      </button>`
    )
    .join('');

  const senioridade = ordemSenioridade
    .filter((s) => resumo.senioridade[s])
    .map((s) => `<li><span>${esc(s)}</span><b>${resumo.senioridade[s]}</b></li>`)
    .join('');

  const cartoesVagas = analisadas
    .map((v) => {
      const categorias = v.palavrasEncontradas.map((p) => p.categoria);
      const tags = v.palavrasEncontradas
        .map((p) => `<span class="tag" title="Termos: ${esc(p.termos.join(', '))}">${esc(p.categoria)}</span>`)
        .join('');
      const trechos = v.palavrasEncontradas
        .map((p) => `<li><b>${esc(p.categoria)}:</b> ${esc(p.trecho)}</li>`)
        .join('');
      const anos = v.anosExperiencia.length
        ? `${v.anosExperiencia.join(' / ')} ano(s) de experiência`
        : 'Anos de experiência não informados';
      return `
      <article class="vaga card" data-categorias="${esc(JSON.stringify(categorias))}">
        <header>
          <div>
            <h3><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.titulo || 'Vaga sem título')}</a></h3>
            <p class="sub">${esc(v.empresa || 'Empresa não identificada')}${v.local ? ' · ' + esc(v.local) : ''}</p>
          </div>
          <div class="meta">
            <span class="pill">${esc(v.senioridade)}</span>
            <span class="pill">${esc(anos)}</span>
            <span class="pill forte">${categorias.length} palavra(s)-chave</span>
          </div>
        </header>
        <div class="tags">${tags || '<span class="vazio">Nenhuma palavra-chave da lista foi encontrada.</span>'}</div>
        ${
          trechos
            ? `<details><summary>O que a vaga está pedindo (trechos da descrição)</summary><ul class="trechos">${trechos}</ul></details>`
            : ''
        }
        <details class="descricao-completa"><summary>Descrição completa</summary><pre>${esc(v.descricao)}</pre></details>
      </article>`;
    })
    .join('');

  const linhasTabela = resumo.porCategoria
    .map((c) => `<tr><td>${esc(c.categoria)}</td><td>${c.quantidade}</td><td>${c.percentual}%</td></tr>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório de vagas – ${esc(meta.cargo)}</title>
<style>
  :root {
    color-scheme: light;
    --bg: #f6f7f9; --surface: #ffffff; --borda: #e3e5e8;
    --texto: #191919; --texto-2: #666666; --grade: #eceef1;
    --serie: #257de0; --serie-suave: #e8f1fc;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      color-scheme: dark;
      --bg: #111214; --surface: #191919; --borda: #2c2e33;
      --texto: #efefef; --texto-2: #9c9c9c; --grade: #26282c;
      --serie: #338ced; --serie-suave: #1b2a3d;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--texto); }
  main { max-width: 1100px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 26px; margin: 0 0 4px; }
  h2 { font-size: 18px; margin: 0 0 16px; }
  .sub, small { color: var(--texto-2); }
  .card { background: var(--surface); border: 1px solid var(--borda); border-radius: 12px; padding: 20px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 24px 0; }
  .kpi .rotulo { color: var(--texto-2); font-size: 13px; }
  .kpi .valor { font-size: 28px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .kpi .detalhe { font-size: 13px; color: var(--texto-2); }
  .grade-2 { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; align-items: start; }
  @media (max-width: 800px) { .grade-2 { grid-template-columns: 1fr; } }

  .barras { display: flex; flex-direction: column; gap: 2px; }
  .barra { position: relative; display: grid; grid-template-columns: minmax(140px, 220px) 1fr 84px; gap: 12px; align-items: center;
           width: 100%; padding: 6px 8px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .barra:hover:not(:disabled), .barra.ativa { background: var(--serie-suave); }
  .barra:disabled { cursor: default; opacity: .55; }
  .barra-nome { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .barra-trilho { height: 14px; background: linear-gradient(to right, var(--grade) 1px, transparent 1px) 0 0 / 25% 100%; border-left: 1px solid var(--texto-2); }
  .barra-valor { display: block; height: 100%; background: var(--serie); border-radius: 0 4px 4px 0; min-width: 0; }
  .barra-num { text-align: right; font-variant-numeric: tabular-nums; }
  .dica { display: none; position: absolute; left: 240px; top: -38px; z-index: 2; padding: 6px 10px; border-radius: 6px; font-size: 13px;
          background: var(--texto); color: var(--surface); pointer-events: none; white-space: nowrap; }
  .barra:hover .dica, .barra:focus-visible .dica { display: block; }

  .senioridade { list-style: none; margin: 0; padding: 0; }
  .senioridade li { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--borda); }
  .senioridade li:last-child { border-bottom: 0; }

  .filtro { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin: 32px 0 12px; }
  .filtro h2 { margin: 0; }
  select, .limpar { font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--borda); background: var(--surface); color: var(--texto); }
  .limpar { cursor: pointer; }
  .vagas { display: flex; flex-direction: column; gap: 12px; }
  .vaga header { display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
  .vaga h3 { margin: 0; font-size: 17px; }
  .vaga h3 a { color: inherit; }
  .vaga .sub { margin: 2px 0 0; }
  .meta { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-start; }
  .pill { font-size: 12px; padding: 3px 8px; border-radius: 999px; border: 1px solid var(--borda); color: var(--texto-2); }
  .pill.forte { color: var(--texto); }
  .tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
  .tag { font-size: 13px; padding: 3px 10px; border-radius: 999px; background: var(--serie-suave); border: 1px solid var(--serie); }
  .vazio { color: var(--texto-2); font-size: 13px; }
  details { margin-top: 8px; }
  summary { cursor: pointer; color: var(--texto-2); font-size: 14px; }
  .trechos { margin: 8px 0 0; padding-left: 20px; font-size: 14px; }
  .trechos li { margin-bottom: 4px; }
  pre { white-space: pre-wrap; font: 13px/1.5 inherit; font-family: inherit; color: var(--texto-2); max-height: 360px; overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--borda); }
  th:not(:first-child), td:not(:first-child) { text-align: right; }
  footer { margin-top: 40px; color: var(--texto-2); font-size: 13px; }

  /* versão PDF / impressão: tudo visível, sem controles interativos */
  @media print {
    :root { color-scheme: light; --bg: #fff; --surface: #fff; --borda: #d9dce1; --texto: #191919; --texto-2: #555;
            --grade: #eceef1; --serie: #257de0; --serie-suave: #e8f1fc; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-size: 12px; }
    main { max-width: none; padding: 0; }
    .filtro select, .filtro .limpar, #contagem, .dica, .descricao-completa, .grade-2 > .card > details,
    .barra-sub { display: none !important; }
    .barra { cursor: default; padding: 3px 8px; }
    .card, .vaga, .kpi { break-inside: avoid; }
    .grade-2 { grid-template-columns: 2fr 1fr; }
    details > summary { list-style: none; font-weight: 600; color: var(--texto); }
    details > summary::-webkit-details-marker { display: none; }
    a { color: inherit; text-decoration: none; }
  }
</style>
</head>
<body>
<main>
  <h1>Vagas de “${esc(meta.cargo)}”</h1>
  <p class="sub">LinkedIn · ${esc(meta.localizacao || 'qualquer local')} · perfil de palavras-chave <b>${esc(meta.perfil)}</b> · ${
    meta.exemplo ? '<b>dados fictícios de exemplo</b>' : `vagas coletadas em ${esc(dataHora(meta.coletadoEm))}`
  } · relatório gerado em ${esc(dataHora(new Date()))}</p>

  <section class="kpis">
    <div class="card kpi"><div class="rotulo">Vagas analisadas</div><div class="valor">${resumo.totalVagas}</div></div>
    <div class="card kpi"><div class="rotulo">Mais pedida</div><div class="valor" style="font-size:20px">${esc(top ? top.categoria : '—')}</div>
      <div class="detalhe">${top ? `${top.quantidade} vagas (${top.percentual}%)` : ''}</div></div>
    <div class="card kpi"><div class="rotulo">Média de experiência pedida</div>
      <div class="valor">${resumo.mediaAnosExperiencia != null ? resumo.mediaAnosExperiencia.toFixed(1).replace('.', ',') + ' anos' : '—'}</div>
      <div class="detalhe">em ${resumo.vagasComAnosInformados} vaga(s) que informam</div></div>
    <div class="card kpi"><div class="rotulo">Sem nenhuma palavra-chave</div><div class="valor">${resumo.vagasSemPalavraChave}</div></div>
  </section>

  <section class="grade-2">
    <div class="card">
      <h2>Quantas vagas pedem cada competência</h2>
      <p class="sub barra-sub" style="margin-top:-10px">Clique numa barra para ver só as vagas que pedem aquilo.</p>
      <div class="barras">${barras}</div>
      <details><summary>Ver como tabela</summary>
        <table><thead><tr><th>Competência</th><th>Vagas</th><th>%</th></tr></thead><tbody>${linhasTabela}</tbody></table>
      </details>
    </div>
    <div class="card">
      <h2>Senioridade</h2>
      <ul class="senioridade">${senioridade || '<li>Sem dados</li>'}</ul>
    </div>
  </section>

  <section>
    <div class="filtro">
      <h2>Vagas</h2>
      <select id="filtro" aria-label="Filtrar vagas por competência">
        <option value="">Todas as competências</option>
        ${encontradasNoTotal.map((c) => `<option value="${esc(c.categoria)}">${esc(c.categoria)} (${c.quantidade})</option>`).join('')}
      </select>
      <button class="limpar" id="limpar" type="button">Limpar filtro</button>
      <span class="sub" id="contagem"></span>
    </div>
    <div class="vagas">${cartoesVagas}</div>
  </section>

  ${
    descartadas.length
      ? `<section class="card" style="margin-top:24px">
    <details><summary>${descartadas.length} vaga(s) ignorada(s) porque o título não é da área do perfil “${esc(meta.perfil)}”</summary>
      <ul class="trechos">${descartadas
        .map((d) => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.titulo || d.id)}</a>${d.empresa ? ' · ' + esc(d.empresa) : ''}</li>`)
        .join('')}</ul>
      <p class="sub">Os títulos aceitos ficam em <code>config/perfis.json</code> → <code>${esc(meta.perfil)}.titulos</code>.</p>
    </details>
  </section>`
      : ''
  }

  <footer>Gerado automaticamente pela automação Cypress “Analyze Job Openings”.</footer>
</main>
<script>
  const filtro = document.getElementById('filtro');
  const vagas = [...document.querySelectorAll('.vaga')];
  const barras = [...document.querySelectorAll('.barra')];
  function aplicar(categoria) {
    filtro.value = categoria;
    let visiveis = 0;
    for (const v of vagas) {
      const ok = !categoria || JSON.parse(v.dataset.categorias).includes(categoria);
      v.hidden = !ok;
      if (ok) visiveis++;
    }
    barras.forEach((b) => b.classList.toggle('ativa', b.dataset.categoria === categoria));
    document.getElementById('contagem').textContent = visiveis + ' de ' + vagas.length + ' vagas';
  }
  filtro.addEventListener('change', () => aplicar(filtro.value));
  document.getElementById('limpar').addEventListener('click', () => aplicar(''));
  barras.forEach((b) => b.addEventListener('click', () => {
    aplicar(filtro.value === b.dataset.categoria ? '' : b.dataset.categoria);
    filtro.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  aplicar('');
  // PDF / impressão: abre os trechos e a lista de ignoradas (a descrição completa fica de fora)
  const abrirParaImpressao = () =>
    document.querySelectorAll('details:not(.descricao-completa)').forEach((d) => (d.open = true));
  window.addEventListener('beforeprint', abrirParaImpressao);
  if (new URLSearchParams(location.search).has('pdf')) abrirParaImpressao();
</script>
</body>
</html>`;
}

module.exports = { gerarRelatorio, salvarDadosBrutos, criarPastaExecucao, pastaMaisRecente, carregarPerfil, PASTA_RELATORIOS };
