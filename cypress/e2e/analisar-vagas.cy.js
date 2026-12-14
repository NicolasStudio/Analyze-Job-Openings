import buscaPadrao from '../../config/busca.json';
import perfis from '../../config/perfis.json';
import { analisarVaga, tituloCombina } from '../../src/analisador';

/**
 * Escolhas do usuário: vêm do `npm run buscar` (perguntas no terminal),
 * de --env na linha de comando, ou do arquivo config/busca.json.
 */
const busca = {
  cargo: Cypress.env('cargo') || buscaPadrao.cargo,
  localizacao: Cypress.env('localizacao') ?? buscaPadrao.localizacao,
  perfil: Cypress.env('perfil') || buscaPadrao.perfil,
  maxVagas: Number(Cypress.env('maxVagas') || buscaPadrao.maxVagas || 5),
};

// a busca do LinkedIn traz muita vaga fora da área: olhamos no máximo
// MAX_PAGINAS páginas de resultado para achar `maxVagas` que sejam da área
const MAX_PAGINAS = 4;

describe('LinkedIn – análise de vagas', () => {
  it(`busca "${busca.cargo}", lê ${busca.maxVagas} vagas e gera o relatório`, () => {
    const perfil = perfis[busca.perfil];
    expect(perfil, `perfil "${busca.perfil}" em config/perfis.json`).to.be.an('object');
    const { titulos, palavrasChave } = perfil;
    const aceitarTitulo = (titulo) => tituloCombina(titulo, titulos);

    const dados = {
      meta: { ...busca, coletadoEm: new Date().toISOString(), descartadas: [] },
      vagas: [],
    };

    const registrar = (vaga) => {
      const posicao = `[${dados.vagas.length}/${busca.maxVagas}]`;
      if (vaga.foraDaArea || !aceitarTitulo(vaga.titulo)) {
        dados.meta.descartadas.push({ id: vaga.id, titulo: vaga.titulo, empresa: vaga.empresa, url: vaga.url });
        cy.task('log', `${posicao} pulada (fora da área): ${vaga.titulo} @ ${vaga.empresa}`, { log: false });
        return;
      }
      if (!vaga.descricao) {
        cy.task('log', `${posicao} ${vaga.titulo}: descrição não encontrada, pulando`, { log: false });
        return;
      }
      dados.vagas.push(vaga);

      const { palavrasEncontradas } = analisarVaga(vaga, palavrasChave);
      const resumo = palavrasEncontradas.map((p) => p.categoria).join(', ') || 'nenhuma palavra-chave';
      Cypress.log({ name: 'analisada', message: `**${vaga.titulo}** – ${resumo}` });
      cy.task('log', `[${dados.vagas.length}/${busca.maxVagas}] ${vaga.titulo} @ ${vaga.empresa}: ${resumo}`, { log: false });

      // salva o progresso a cada vaga: se algo quebrar, dá para reprocessar
      cy.task('salvarDadosBrutos', { dados }, { log: false });
    };

    // cria reports/<data>_<cargo>/ (relatório, dados e prints desta execução)
    let pasta = '';
    cy.task('iniciarExecucao', { cargo: busca.cargo }, { log: false }).then((p) => {
      pasta = p.split(/[\\/]/).pop();
    });

    cy.loginLinkedIn();
    cy.abrirMenuVagas();
    cy.buscarVaga(busca.cargo);

    // percorre a lista de resultados: clica na 1ª vaga, lê, clica na 2ª, lê...
    let pagina = 1;
    let ids = [];
    const vistos = new Set();

    const carregarPagina = () =>
      cy.abrirResultados({ cargo: busca.cargo, localizacao: busca.localizacao, pagina }).then((lista) => {
        ids = lista.filter((id) => !vistos.has(id));
        ids.forEach((id) => vistos.add(id));
      });

    const processar = (i) => {
      if (dados.vagas.length >= busca.maxVagas) return undefined;
      if (i >= ids.length) {
        if (!ids.length || pagina >= MAX_PAGINAS) return undefined;
        pagina += 1;
        return carregarPagina().then(() => processar(0));
      }

      const id = ids[i];
      return cy
        .lerVagaDaLista(id, { aceitarTitulo })
        .then((vaga) => {
          if (vaga.foraDaArea || vaga.descricao) {
            const primeiraAnalisada = !vaga.foraDaArea && dados.vagas.length === 0;
            registrar(vaga);
            if (primeiraAnalisada) cy.capturaReadme('04-vaga-analisada');
            if (!vaga.foraDaArea) cy.pausaHumana(1000, 2500);
            return;
          }
          // painel não carregou: abre a página da vaga e depois volta para a lista
          cy.lerVaga(id).then((daPagina) => registrar({ ...daPagina, ...vaga, descricao: daPagina.descricao }));
          cy.abrirResultados({ cargo: busca.cargo, localizacao: busca.localizacao, pagina });
        })
        .then(() => processar(i + 1));
    };

    carregarPagina().then(() => {
      expect(ids.length, 'vagas encontradas na busca').to.be.greaterThan(0);
      cy.capturaReadme('03-lista-de-vagas');
      cy.task('log', `${ids.length} vaga(s) na lista; procurando ${busca.maxVagas} da área "${busca.perfil}"`, { log: false });
      return processar(0);
    });

    cy.wrap(null, { log: false })
      .then(() => {
        expect(dados.vagas.length, 'vagas da área lidas com sucesso').to.be.greaterThan(0);
        return cy.task('gerarRelatorio', { dados });
      })
      .then(({ arquivoHtml, totalVagas }) => {
        cy.task('log', `\nFIM. Relatório com ${totalVagas} vaga(s): ${arquivoHtml}\n`);
        cy.log(`**FIM.** Relatório gerado: ${arquivoHtml}`);
        // deixa claro na janela do Cypress que acabou
        cy.document({ log: false }).then((doc) => {
          const aviso = doc.createElement('div');
          aviso.style.cssText =
            'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;' +
            'background:rgba(0,0,0,.75);color:#fff;font:600 22px/1.5 system-ui,sans-serif;text-align:center;padding:40px';
          aviso.textContent = `Análise concluída: ${totalVagas} vaga(s). O relatório foi salvo em reports/${pasta}/relatorio.html`;
          doc.body.appendChild(aviso);
        });
        cy.capturaReadme('05-fim');
      });
  });
});
