import { SELETORES } from './seletores';

/**
 * Busca com o querySelectorAll nativo do navegador. O jQuery do Cypress
 * não entende tudo (ex.: [aria-label*="x" i]), e um seletor inválido
 * aqui só é ignorado, em vez de derrubar o teste.
 */
function achar($raiz, seletor) {
  try {
    return Cypress.$(Array.from($raiz[0].querySelectorAll(seletor)));
  } catch (e) {
    return Cypress.$([]);
  }
}

/** primeiro texto não vazio entre os seletores, ou '' */
function primeiroTexto($raiz, seletores) {
  for (const seletor of seletores) {
    const el = achar($raiz, seletor)
      .filter((_, e) => (e.innerText || '').trim())
      .first();
    if (el.length) return el[0].innerText.trim();
  }
  return '';
}

/**
 * Interface nova do LinkedIn (classes com nomes aleatórios): acha a descrição
 * pelo título da seção, "Sobre a vaga" / "About the job".
 */
function descricaoPeloTitulo($body) {
  const titulos = achar($body, 'h1, h2, h3, h4, span, strong').filter((_, el) =>
    /^\s*(sobre a vaga|about the job|descri[cç][aã]o da vaga)\s*$/i.test(el.innerText || '')
  );
  for (const titulo of titulos.toArray()) {
    // sobe até um bloco que tenha um texto de tamanho razoável
    let bloco = titulo.parentElement;
    while (bloco && (bloco.innerText || '').trim().length < 200) bloco = bloco.parentElement;
    if (bloco && bloco.innerText.length < 30000) {
      return bloco.innerText.replace(/^\s*(sobre a vaga|about the job)\s*/i, '').trim();
    }
  }
  return '';
}

/** "Analista de QA | Empresa X | LinkedIn" → { titulo, empresa } */
function dadosDoTituloDaAba(doc) {
  const partes = (doc.title || '').split('|').map((p) => p.trim());
  if (partes.length >= 3 && /linkedin/i.test(partes[partes.length - 1])) {
    return { titulo: partes[0], empresa: partes[1] };
  }
  return { titulo: '', empresa: '' };
}

/** salva o HTML da página em reports/debug-*.html para descobrir os seletores novos */
function salvarDebug(nome) {
  cy.document({ log: false }).then((doc) => {
    cy.task('salvarDebug', { nome, html: doc.documentElement.outerHTML, url: doc.location.href }, { log: false }).then(
      (arquivo) => cy.log(`HTML da página salvo para diagnóstico: ${arquivo}`)
    );
  });
}

/**
 * Repete `buscar($body)` até devolver algo "verdadeiro" ou acabarem as tentativas.
 * Diferente de cy.get, não derruba o teste se não achar: devolve null.
 */
Cypress.Commands.add('aguardar', (buscar, { tentativas = 30, intervalo = 500, descricao = 'aguardando' } = {}) => {
  const tentar = (restantes) =>
    cy.get('body', { log: false }).then(($body) => {
      const valor = buscar($body);
      if (valor) return valor;
      if (restantes <= 0) {
        Cypress.log({ name: descricao, message: 'não encontrado' });
        return null;
      }
      return cy.wait(intervalo, { log: false }).then(() => tentar(restantes - 1));
    });
  return tentar(tentativas);
});

/**
 * Print para a documentação, só quando rodar com --env capturas=true.
 * Captura a janela do Cypress inteira (site + log de comandos).
 */
Cypress.Commands.add('capturaReadme', (nome) => {
  if (!Cypress.env('capturas')) return;
  cy.wait(800, { log: false }); // deixa a tela assentar
  cy.screenshot(`readme-${nome}`, { capture: 'runner', overwrite: true, log: false });
});

/** pausa aleatória entre ações, para não martelar o LinkedIn */
Cypress.Commands.add('pausaHumana', (min = 1500, max = 3500) => {
  cy.wait(Math.floor(min + Math.random() * (max - min)), { log: false });
});

/** faixa no topo da página do LinkedIn pedindo para a pessoa fazer login */
function mostrarAvisoDeLogin(doc, minutos) {
  if (!doc.body || doc.getElementById('aviso-login-cypress')) return;
  const aviso = doc.createElement('div');
  aviso.id = 'aviso-login-cypress';
  aviso.setAttribute('role', 'status');
  aviso.style.cssText =
    'position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:14px 20px;' +
    'background:#191919;color:#fff;font:600 16px/1.4 system-ui,sans-serif;text-align:center;' +
    'box-shadow:0 2px 8px rgba(0,0,0,.3)';
  aviso.textContent =
    `Faça login no LinkedIn nesta janela. A automação está pausada e continua sozinha assim que você entrar ` +
    `(espera até ${minutos} min).`;
  doc.body.appendChild(aviso);
}

/**
 * Login manual: abre a tela de login do LinkedIn e PAUSA até a pessoa entrar
 * com as próprias credenciais (inclusive captcha / código de verificação).
 * Nenhuma credencial fica salva no projeto.
 *
 * Tempo de espera: 5 min por padrão; mude com --env minutosParaLogin=10
 */
Cypress.Commands.add('loginLinkedIn', () => {
  const minutos = Number(Cypress.env('minutosParaLogin')) || 5;
  const intervaloMs = 2000;

  if (Cypress.browser.isHeadless) {
    throw new Error('O login é manual: rode com a janela visível (npm run buscar, npm run cy:open ou cypress run --headed).');
  }

  let avisoJaMostrado = false;
  cy.session(
    'linkedin-login-manual',
    () => {
      cy.visit('/login');
      cy.log(`**Aguardando você fazer login no LinkedIn** (até ${minutos} min)`);

      // logado = existe o cookie de sessão "li_at" e não está mais em tela de login/verificação
      const esperarLogin = (restantes) =>
        cy.getCookie('li_at', { log: false }).then((cookie) =>
          cy.location('pathname', { log: false }).then((caminho) => {
            const emTelaDeLogin = /^\/(login|checkpoint|uas|authwall|signup)/.test(caminho);
            if (cookie && !emTelaDeLogin) return;
            if (restantes <= 0) {
              throw new Error(`Tempo esgotado: o login não foi feito em ${minutos} minuto(s).`);
            }
            const primeiraVez = !avisoJaMostrado;
            avisoJaMostrado = true;
            return cy
              .document({ log: false })
              .then((doc) => mostrarAvisoDeLogin(doc, minutos))
              .then(() => (primeiraVez ? cy.capturaReadme('01-login') : undefined))
              .wait(intervaloMs, { log: false })
              .then(() => esperarLogin(restantes - 1));
          })
        );

      esperarLogin(Math.ceil((minutos * 60000) / intervaloMs));
      cy.log('Login feito, continuando');
    },
    {
      validate() {
        cy.getCookie('li_at').should('exist');
      },
      // no "npm run cy:open", rodar de novo não pede login outra vez
      cacheAcrossSpecs: true,
    }
  );
});

/** Clica em "Vagas" no menu superior */
Cypress.Commands.add('abrirMenuVagas', () => {
  cy.visit('/feed/');
  cy.aguardar(
    ($body) => {
      const link = achar($body, 'a[href*="/jobs"]')
        .filter(
          (_, el) =>
            /(^|\n)\s*(vagas|jobs)\s*(\n|$)/i.test(el.innerText || '') ||
            /^\s*(vagas|jobs)\b/i.test(el.getAttribute('aria-label') || '')
        )
        .first();
      return link.length ? link : null;
    },
    { descricao: 'menu Vagas' }
  ).then((link) => {
    if (link) {
      cy.wrap(link).click({ force: true });
    } else {
      cy.log('Menu "Vagas" não encontrado; indo direto para /jobs/');
      cy.visit('/jobs/');
    }
  });
  cy.url().should('include', '/jobs');
});

/** campo de busca de vagas: primeiro pelos seletores conhecidos, depois pelo texto do campo */
function campoDeBusca($body) {
  for (const seletor of SELETORES.campoBuscaVaga) {
    const campo = achar($body, seletor).filter(':visible').first();
    if (campo.length) return campo;
  }
  const porTexto = achar($body, 'input, textarea')
    .filter(':visible')
    .filter((_, el) => {
      if (el.type && !['text', 'search', 'textarea'].includes(el.type)) return false;
      const rotulo = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''}`;
      return /cargo|vaga|pesquis|busca|search|t[ií]tulo|compet[eê]ncia|descreva|job/i.test(rotulo);
    })
    .first();
  return porTexto.length ? porTexto : null;
}

/** Digita o cargo na busca de vagas e pesquisa */
Cypress.Commands.add('buscarVaga', (cargo) => {
  cy.aguardar(campoDeBusca, { descricao: 'campo de busca' }).then((campo) => {
    if (!campo) {
      salvarDebug('campo-de-busca');
      cy.log('Campo de busca não encontrado; pesquisando pela URL');
      cy.visit(`/jobs/search/?keywords=${encodeURIComponent(cargo)}`);
      return;
    }
    cy.wrap(campo).click({ force: true }).clear({ force: true }).type(cargo, { force: true, delay: 60 });
    cy.capturaReadme('02-busca');
    cy.wrap(campo).type('{enter}', { force: true });
  });
  cy.url({ timeout: 30000 }).should('match', /\/jobs\/(search|collections)/);
});

/** cards da lista de resultados (interface nova e antiga), na ordem da tela */
const SELETOR_CARD = 'div[role="button"][componentkey^="job-card-component-ref-"], li[data-occludable-job-id]';

function idDoCard(el) {
  const chave = el.getAttribute('componentkey') || '';
  const m = chave.match(/job-card-component-ref-(\d+)/);
  return m ? m[1] : el.getAttribute('data-occludable-job-id');
}

function cardsDaLista(doc) {
  const vistos = new Set();
  return Array.from(doc.querySelectorAll(SELETOR_CARD)).filter((el) => {
    const id = idDoCard(el);
    if (!id || vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
}

/** título / empresa / local direto do card da lista */
function dadosDoCard(card) {
  const textoDo = (el) => (el ? (el.innerText || el.textContent || '').trim() : '');
  const ps = Array.from(card.querySelectorAll('p'))
    .map((p) => {
      // o título vem em dois spans: um para leitor de tela (às vezes vazio ou com
      // "(Vaga verificada)") e o visível, aria-hidden
      const visivel = textoDo(p.querySelector('span[aria-hidden="true"]'));
      const outro = Array.from(p.querySelectorAll('span')).map(textoDo).find(Boolean);
      return visivel || outro || textoDo(p);
    })
    .filter(Boolean);
  const titulo = (ps[0] || '').replace(/\s*\((vaga verificada|verified job|verificada)\)\s*$/i, '');
  return { titulo, empresa: ps[1] || '', local: ps[2] || '' };
}

/** rola as listas da página para o LinkedIn carregar mais cards */
function rolarListas(doc) {
  const rolaveis = Array.from(doc.querySelectorAll('main *, ul, div')).filter((el) => {
    if (el.scrollHeight <= el.clientHeight + 100) return false;
    const estilo = doc.defaultView.getComputedStyle(el).overflowY;
    return estilo === 'auto' || estilo === 'scroll';
  });
  rolaveis.forEach((el) => el.scrollBy(0, 1500));
  doc.defaultView.scrollBy(0, 1500);
}

function urlDosResultados({ cargo, localizacao, pagina }) {
  const u = new URL('/jobs/search/', Cypress.config('baseUrl'));
  u.searchParams.set('keywords', cargo);
  if (localizacao) u.searchParams.set('location', localizacao);
  if (pagina > 1) u.searchParams.set('start', String((pagina - 1) * 25));
  return u.pathname + u.search;
}

/**
 * Abre uma página de resultados e devolve os ids dos cards, na ordem da lista.
 * Rola a lista até o fim para o LinkedIn renderizar todos os cards.
 */
Cypress.Commands.add('abrirResultados', ({ cargo, localizacao, pagina = 1 }) => {
  Cypress.log({ name: 'resultados', message: `página ${pagina}` });
  cy.visit(urlDosResultados({ cargo, localizacao, pagina }), { log: false });
  cy.aguardar(($body) => cardsDaLista($body[0].ownerDocument).length > 0, { tentativas: 40, descricao: 'lista de vagas' });

  for (let k = 0; k < 5; k++) {
    cy.document({ log: false }).then(rolarListas);
    cy.wait(700, { log: false });
  }

  return cy.document({ log: false }).then((doc) => {
    const ids = cardsDaLista(doc).map(idDoCard);
    Cypress.log({ name: 'resultados', message: `${ids.length} vaga(s) na lista` });
    if (!ids.length) {
      salvarDebug('lista-de-vagas');
      return cy.wrap([], { log: false });
    }
    // volta a lista para o topo
    cy.wrap(cardsDaLista(doc)[0], { log: false }).scrollIntoView({ log: false });
    return cy.wrap(ids, { log: false });
  });
});

/**
 * Painel de detalhes (lado direito): acha o título da vaga fora da lista e
 * sobe até o maior bloco que ainda não contém a lista. A descrição é o
 * texto depois de "Sobre a vaga" / "About the job".
 */
function acharPainel(doc, titulo) {
  if (!titulo) return { painel: null, descricao: '' };
  const alvo = titulo.trim().toLowerCase();
  const candidatos = Array.from(doc.querySelectorAll('h1, h2, h3, a, p, span')).filter(
    (el) => (el.innerText || '').trim().toLowerCase() === alvo && !el.closest(SELETOR_CARD)
  );
  for (const el of candidatos) {
    let painel = el;
    while (painel.parentElement && !painel.parentElement.querySelector(SELETOR_CARD) && painel.parentElement !== doc.body) {
      painel = painel.parentElement;
    }
    const texto = (painel.innerText || '').trim();
    const m = texto.match(/\n\s*(sobre a vaga|about the job|descri[cç][aã]o da vaga)\s*\n/i);
    if (m) return { painel, descricao: texto.slice(m.index + m[0].length).trim() };
    if (texto.length > 400) return { painel, descricao: texto };
  }
  return { painel: null, descricao: '' };
}

const lerPainel = (doc, titulo) => acharPainel(doc, titulo).descricao;

/** botão "mais" / "ver mais" dentro do painel da vaga */
function botaoVerMais(painel) {
  if (!painel) return null;
  return Array.from(painel.querySelectorAll('button, [role="button"]')).find(
    (b) =>
      /^\s*(…\s*)?(ver mais|exibir mais|mostrar mais|mais|see more|show more|more)\s*$/i.test(b.innerText || '') &&
      b.offsetParent !== null
  );
}

let debugDoPainelSalvo = false;

/**
 * Clica no card da vaga na lista, espera o painel da direita mostrar a vaga
 * e devolve { id, url, titulo, empresa, local, descricao }.
 * Se `aceitarTitulo` recusar o título do card, nem clica: devolve { foraDaArea: true }.
 */
Cypress.Commands.add('lerVagaDaLista', (id, { aceitarTitulo } = {}) => {
  const seletor = `[componentkey="job-card-component-ref-${id}"][role="button"], li[data-occludable-job-id="${id}"]`;
  const url = `${Cypress.config('baseUrl')}/jobs/view/${id}/`;

  return cy
    .get(seletor, { log: false })
    .first()
    .scrollIntoView({ log: false })
    .then(($card) => {
      const card = dadosDoCard($card[0]);
      if (aceitarTitulo && !aceitarTitulo(card.titulo)) {
        Cypress.log({ name: 'pulada', message: `${card.titulo} – ${card.empresa} (fora da área)` });
        return cy.wrap({ id, url, ...card, descricao: '', foraDaArea: true }, { log: false });
      }
      Cypress.log({ name: 'vaga', message: `${card.titulo} – ${card.empresa}` });

      // clica no título (à esquerda), longe do "X" que fecha a vaga
      cy.wrap($card, { log: false }).find('p', { log: false }).first().click({ force: true, log: false });
      cy.location('search', { timeout: 15000, log: false }).should('include', `currentJobId=${id}`);
      cy.aguardar(($body) => lerPainel($body[0].ownerDocument, card.titulo).length > 150, {
        tentativas: 30,
        descricao: 'painel da vaga',
      });
      cy.document({ log: false }).then((doc) => {
        const botao = botaoVerMais(acharPainel(doc, card.titulo).painel);
        if (botao) {
          botao.click();
          cy.wait(500, { log: false });
        }
      });

      return cy.document({ log: false }).then((doc) => {
        if (!debugDoPainelSalvo) {
          debugDoPainelSalvo = true;
          salvarDebug('painel-vaga');
        }
        return cy.wrap({ id, url, ...card, descricao: lerPainel(doc, card.titulo) }, { log: false });
      });
    });
});

/** Abre a vaga e devolve { id, url, titulo, empresa, local, descricao } */
Cypress.Commands.add('lerVaga', (id) => {
  const url = `/jobs/view/${id}/`;
  Cypress.log({ name: 'vaga', message: url });
  cy.visit(url, { failOnStatusCode: false, log: false });

  // fica com o maior texto: às vezes o seletor pega só um cabeçalho ("Detalhes da vaga")
  const lerDescricao = ($body) => {
    const opcoes = [primeiroTexto($body, SELETORES.descricao), descricaoPeloTitulo($body)];
    const maior = opcoes.sort((a, b) => b.length - a.length)[0];
    return maior.length >= 80 ? maior : '';
  };

  // abre o "ver mais" da descrição, se existir (o texto costuma já estar no HTML)
  cy.aguardar(lerDescricao, { tentativas: 20, descricao: 'descrição' }).then(() =>
    cy.get('body', { log: false }).then(($body) => {
      const botao = achar($body, 'button')
        .filter((_, b) => /^\s*(… ?)?(ver mais|exibir mais|mostrar mais|see more|show more)\s*$/i.test(b.innerText || ''))
        .filter(':visible')
        .first();
      if (botao.length) cy.wrap(botao).click({ force: true });
    })
  );

  return cy.get('body', { log: false }).then(($body) => {
    const descricao = lerDescricao($body);
    const daAba = dadosDoTituloDaAba($body[0].ownerDocument);
    const vaga = {
      id,
      url: `${Cypress.config('baseUrl')}${url}`,
      titulo: primeiroTexto($body, SELETORES.titulo).split('\n')[0] || daAba.titulo,
      empresa: primeiroTexto($body, SELETORES.empresa).split('\n')[0] || daAba.empresa,
      local: primeiroTexto($body, SELETORES.local).split('\n')[0],
      descricao,
    };
    if (!descricao) {
      salvarDebug(`vaga-${id}`);
      return cy.wrap(vaga, { log: false });
    }
    return vaga;
  });
});
