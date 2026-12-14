const { defineConfig } = require('cypress');
const fs = require('fs');
const path = require('path');
const { gerarRelatorio, salvarDadosBrutos, PASTA_RELATORIOS } = require('./src/relatorio');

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
      // prints para o README (--env capturas=true): copia para docs/imagens/<nome>.png
      on('after:screenshot', (detalhes) => {
        const m = path.basename(detalhes.path).match(/^readme-(.+?)(?: \(\d+\))?\.png$/);
        if (!m) return;
        const destino = path.join(__dirname, 'docs', 'imagens', `${m[1]}.png`);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.copyFileSync(detalhes.path, destino);
        console.log(`Print salvo: ${destino}`);
      });

      on('task', {
        salvarDadosBrutos({ dados, arquivo }) {
          return salvarDadosBrutos(dados, arquivo);
        },
        gerarRelatorio({ dados, arquivoDados }) {
          return gerarRelatorio(dados, { arquivoDados });
        },
        salvarDebug({ nome, html, url }) {
          fs.mkdirSync(PASTA_RELATORIOS, { recursive: true });
          const arquivo = path.join(PASTA_RELATORIOS, `debug-${nome}.html`);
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
