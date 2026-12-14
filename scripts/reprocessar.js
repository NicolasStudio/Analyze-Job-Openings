#!/usr/bin/env node
/**
 * Gera o relatório de novo a partir de vagas já coletadas, sem abrir o LinkedIn.
 * Útil depois de mudar as palavras-chave em config/perfis.json.
 *
 *   npm run reprocessar                                   → execução mais recente em reports/
 *   npm run reprocessar -- reports/<pasta-da-execucao>    → uma execução específica
 *   npm run reprocessar -- reports/<pasta> desenvolvedor-frontend   → com outro perfil
 *   npm run reprocessar -- exemplos/vagas-exemplo.json    → a partir de um .json (cria pasta nova)
 */
const fs = require('fs');
const path = require('path');
const { gerarRelatorio, pastaMaisRecente } = require('../src/relatorio');
const { abrirNoNavegador } = require('./abrir-relatorio');

const alvo = process.argv[2] ? path.resolve(process.argv[2]) : pastaMaisRecente();
if (!alvo || !fs.existsSync(alvo)) {
  console.error('Nenhuma execução encontrada em reports/. Rode "npm run buscar" primeiro.');
  process.exit(1);
}

// pasta de execução → regera no lugar; arquivo .json → cria uma pasta nova
const ehPasta = fs.statSync(alvo).isDirectory();
const arquivoDados = ehPasta ? path.join(alvo, 'dados.json') : alvo;
if (!fs.existsSync(arquivoDados)) {
  console.error(`Não achei ${arquivoDados}.`);
  process.exit(1);
}

const dados = JSON.parse(fs.readFileSync(arquivoDados, 'utf-8'));
if (process.argv[3]) dados.meta.perfil = process.argv[3];

const { arquivoHtml, totalVagas } = gerarRelatorio(dados, { pasta: ehPasta ? alvo : undefined });
console.log(`Relatório com ${totalVagas} vaga(s): ${arquivoHtml}`);
if (!process.env.NAO_ABRIR) abrirNoNavegador(arquivoHtml);
