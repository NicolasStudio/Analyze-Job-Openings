const { defineConfig } = require('cypress');
const fs = require('fs');
const path = require('path');
const { gerarRelatorio, salvarDadosBrutos, criarPastaExecucao, PASTA_RELATORIOS } = require('./src/relatorio');

// pasta da execução atual: reports/<data>_<cargo>/ (criada pela task iniciarExecucao)
let pastaAtual = null;
const pastaDaExecucao = () => pastaAtual || PASTA_RELATORIOS;

module.exports = defineConfig({
  e2e: {
    baseUrl: 'https://www.linkedin.com',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    // tela larga para o menu do LinkedIn mostrar o texto "Vagas"
    viewportWidth: 1440,
    viewportHeight: 900,
    defaultCommandTimeout: 20000,
    pageLoadTimeout: 90000,
    chromeWebSecurity: false,
    video: false,
    screenshotOnRunFailure: true,
    // o LinkedIn é pesado e a análise visita muitas páginas: economizar memória
    numTestsKeptInMemory: 0,
    experimentalMemoryManagement: true,
    // anúncios e rastreadores: não carregam (não fazem falta e gastam memória)
    blockHosts: [
      '*.doubleclick.net',
      '*.googleadservices.com',
      '*.googletagmanager.com',
      '*.google-analytics.com',
      '*.demdex.net',
      '*.tealiumiq.com',
      '*.ns1p.net',
      '*.ads.linkedin.com',
      'px.ads.linkedin.com',
    ],
    setupNodeEvents(on) {
      // todo print da execução (etapas com --env capturas=true e prints de falha)
      // vai também para reports/<execução>/prints/
      on('after:screenshot', (detalhes) => {
        if (!pastaAtual) return;
        const nome = path.basename(detalhes.path).replace(/^readme-/, '').replace(/ \(\d+\)(?=\.png$)/, '');
        const destino = path.join(pastaAtual, 'prints', nome);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.copyFileSync(detalhes.path, destino);
        console.log(`Print salvo: ${destino}`);
      });

      on('task', {
        iniciarExecucao({ cargo }) {
          pastaAtual = criarPastaExecucao(cargo);
          console.log(`Pasta desta execução: ${pastaAtual}`);
          return pastaAtual;
        },
        salvarDadosBrutos({ dados }) {
          return salvarDadosBrutos(dados, pastaDaExecucao());
        },
        gerarRelatorio({ dados }) {
          return gerarRelatorio(dados, { pasta: pastaAtual || undefined });
        },
        salvarDebug({ nome, html, url }) {
          const arquivo = path.join(pastaDaExecucao(), `debug-${nome}.html`);
          fs.mkdirSync(path.dirname(arquivo), { recursive: true });
          fs.writeFileSync(arquivo, `<!-- ${url} -->\n${html}`, 'utf-8');
          console.log(`HTML salvo para diagnóstico: ${arquivo}`);
          return arquivo;
        },
        log(mensagem) {
          console.log(mensagem);
          return null;
        },
      });
    },
  },
});
