/**
 * Análise de texto das vagas: procura as palavras-chave de um perfil
 * dentro da descrição e extrai informações de experiência pedida.
 * Funciona tanto no Node (relatório) quanto no navegador (spec do Cypress).
 */

/** minúsculas + sem acentos, para "Automação" casar com "automacao" */
function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** igual a normalizar(), mas guarda de qual posição do original veio cada caractere */
function normalizarComMapa(texto) {
  let normalizado = '';
  const mapa = [];
  const original = String(texto || '');
  for (let i = 0; i < original.length; i++) {
    const pedaco = normalizar(original[i]);
    for (let j = 0; j < pedaco.length; j++) mapa.push(i);
    normalizado += pedaco;
  }
  return { normalizado, mapa };
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** casa o termo inteiro (não pega "java" dentro de "javascript") */
function regexDoTermo(termo) {
  return new RegExp(`(^|[^a-z0-9])${escaparRegex(normalizar(termo))}(?=$|[^a-z0-9])`, 'g');
}

/** trecho da descrição em volta da primeira ocorrência, para mostrar o contexto */
function trecho(textoOriginal, indice, tamanho = 90) {
  const inicio = Math.max(0, indice - tamanho);
  const fim = Math.min(textoOriginal.length, indice + tamanho);
  const prefixo = inicio > 0 ? '…' : '';
  const sufixo = fim < textoOriginal.length ? '…' : '';
  return prefixo + textoOriginal.slice(inicio, fim).replace(/\s+/g, ' ').trim() + sufixo;
}

/** "3 anos de experiência", "5+ years of experience", "mínimo de 2 anos" */
function extrairAnosDeExperiencia(texto) {
  const t = normalizar(texto);
  const padroes = [
    /(\d{1,2})\s*\+?\s*(?:ou mais\s*)?anos?\s*(?:de\s*)?(?:experiencia|atuacao|vivencia)/g,
    /(?:minimo|pelo menos)\s*(?:de\s*)?(\d{1,2})\s*anos?/g,
    /(\d{1,2})\s*\+?\s*years?\s*(?:of\s*)?(?:\w+\s*){0,3}experience/g,
  ];
  const anos = new Set();
  for (const padrao of padroes) {
    for (const m of t.matchAll(padrao)) {
      const n = Number(m[1]);
      if (n > 0 && n <= 20) anos.add(n);
    }
  }
  return [...anos].sort((a, b) => a - b);
}

function extrairSenioridade(titulo, texto) {
  const t = normalizar(`${titulo} ${texto}`);
  if (/\b(estagio|estagiario|intern(ship)?)\b/.test(t)) return 'Estágio';
  const tt = normalizar(titulo);
  if (/\b(senior|sr\.?|especialista|lead|lider)\b/.test(tt)) return 'Sênior';
  if (/\b(pleno|pl\.?|mid)\b/.test(tt)) return 'Pleno';
  if (/\b(junior|jr\.?|entry)\b/.test(tt)) return 'Júnior';
  return 'Não informado';
}

/**
 * @param {{titulo?: string, descricao: string}} vaga
 * @param {Record<string, string[]>} palavrasChave  categoria -> sinônimos
 */
function analisarVaga(vaga, palavrasChave) {
  const original = String(vaga.descricao || '');
  const { normalizado, mapa } = normalizarComMapa(original);
  const encontradas = [];

  for (const [categoria, termos] of Object.entries(palavrasChave)) {
    const termosAchados = [];
    let primeiroIndice = -1;
    let ocorrencias = 0;
    for (const termo of termos) {
      const matches = [...normalizado.matchAll(regexDoTermo(termo))];
      if (matches.length) {
        termosAchados.push(termo);
        ocorrencias += matches.length;
        const idx = matches[0].index + matches[0][1].length;
        if (primeiroIndice === -1 || idx < primeiroIndice) primeiroIndice = idx;
      }
    }
    if (termosAchados.length) {
      encontradas.push({
        categoria,
        termos: termosAchados,
        ocorrencias,
        trecho: trecho(original, mapa[primeiroIndice] ?? 0),
      });
    }
  }

  return {
    palavrasEncontradas: encontradas,
    anosExperiencia: extrairAnosDeExperiencia(original),
    senioridade: extrairSenioridade(vaga.titulo, original),
  };
}

/** a vaga é da área? (lista vazia = aceita tudo) */
function tituloCombina(titulo, titulos) {
  if (!titulos || !titulos.length) return true;
  const t = normalizar(titulo);
  return titulos.some((termo) => regexDoTermo(termo).test(t));
}

/** consolida todas as vagas analisadas em números para o relatório */
function resumir(vagasAnalisadas, palavrasChave) {
  const total = vagasAnalisadas.length;
  const porCategoria = Object.keys(palavrasChave).map((categoria) => {
    const vagas = vagasAnalisadas.filter((v) =>
      v.palavrasEncontradas.some((p) => p.categoria === categoria)
    );
    return {
      categoria,
      quantidade: vagas.length,
      percentual: total ? Math.round((vagas.length / total) * 100) : 0,
      vagas: vagas.map((v) => v.id),
    };
  });
  porCategoria.sort((a, b) => b.quantidade - a.quantidade || a.categoria.localeCompare(b.categoria));

  const senioridade = {};
  for (const v of vagasAnalisadas) senioridade[v.senioridade] = (senioridade[v.senioridade] || 0) + 1;

  const anos = vagasAnalisadas.flatMap((v) => (v.anosExperiencia.length ? [v.anosExperiencia[0]] : []));
  const mediaAnos = anos.length ? anos.reduce((a, b) => a + b, 0) / anos.length : null;

  return {
    totalVagas: total,
    vagasSemPalavraChave: vagasAnalisadas.filter((v) => !v.palavrasEncontradas.length).length,
    porCategoria,
    senioridade,
    vagasComAnosInformados: anos.length,
    mediaAnosExperiencia: mediaAnos,
  };
}

module.exports = { normalizar, analisarVaga, tituloCombina, resumir, extrairAnosDeExperiencia };
