#!/usr/bin/env node
/**
 * npm run buscar
 * Pergunta o cargo, a localização, o perfil de palavras-chave e quantas vagas ler,
 * roda o Cypress e abre o relatório no final.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline/promises');
const { spawnSync } = require('child_process');
const { abrirNoNavegador } = require('./abrir-relatorio');
const { gerarPdf } = require('./gerar-pdf');
const { pastaMaisRecente } = require('../src/relatorio');

const RAIZ = path.resolve(__dirname, '..');
const padrao = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config', 'busca.json'), 'utf-8'));
const perfis = Object.keys(JSON.parse(fs.readFileSync(path.join(RAIZ, 'config', 'perfis.json'), 'utf-8')));

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const perguntar = async (texto, valorPadrao) => {
    const resposta = (await rl.question(`${texto} [${valorPadrao}]: `)).trim();
    return resposta || String(valorPadrao);
  };

  console.log('\n=== Análise de vagas no LinkedIn ===\n');
  const cargo = await perguntar('Qual vaga você quer buscar?', padrao.cargo);
  const localizacao = await perguntar('Localização (ou "-" para qualquer lugar)', padrao.localizacao || '-');
  console.log(`Perfis de palavras-chave disponíveis: ${perfis.join(', ')}`);
  let perfil = await perguntar('Qual perfil de palavras-chave usar?', padrao.perfil);
  while (!perfis.includes(perfil)) {
    perfil = await perguntar(`"${perfil}" não existe. Escolha um de: ${perfis.join(', ')}`, padrao.perfil);
  }
  const maxVagas = await perguntar('Quantas vagas analisar?', padrao.maxVagas);
  rl.close();

  console.log('\nO Cypress vai abrir a tela de login do LinkedIn: faça login lá e a automação continua sozinha.\n');

  const env = {
    ...process.env,
    CYPRESS_cargo: cargo,
    CYPRESS_localizacao: localizacao === '-' ? '' : localizacao,
    CYPRESS_perfil: perfil,
    CYPRESS_maxVagas: String(parseInt(maxVagas, 10) || 5),
  };

  const extras = process.argv.slice(2); // ex.: npm run buscar -- --browser chrome
  const resultado = spawnSync(
    'npx',
    ['cypress', 'run', '--headed', '--spec', 'cypress/e2e/analisar-vagas.cy.js', ...extras],
    { cwd: RAIZ, env, stdio: 'inherit', shell: process.platform === 'win32' }
  );

  const ultimo = path.join(RAIZ, 'reports', 'ultimo-relatorio.html');
  if (resultado.status === 0 && fs.existsSync(ultimo)) {
    console.log(`\nAbrindo o relatório: ${ultimo}`);
    abrirNoNavegador(ultimo);
    // versão em PDF ao lado do relatório (se não houver Chrome/Edge, só avisa)
    try {
      console.log(`PDF gerado: ${gerarPdf(pastaMaisRecente())}`);
    } catch (e) {
      console.warn(`Não foi possível gerar o PDF: ${e.message}`);
    }
  } else {
    console.error('\nA execução do Cypress falhou. Veja o print em cypress/screenshots/.');
    console.error('Se algumas vagas já tinham sido lidas, rode "npm run reprocessar" para gerar o relatório com elas.');
    process.exit(resultado.status || 1);
  }
}

main();
