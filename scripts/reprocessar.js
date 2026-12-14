#!/usr/bin/env node
/**
 * Gera o relatório de novo a partir de vagas já coletadas, sem abrir o LinkedIn.
 * Útil depois de mudar as palavras-chave em config/perfis.json.
 *
 *   npm run reprocessar                         → usa o dados-*.json mais recente
 *   npm run reprocessar -- reports/dados-X.json → usa um arquivo específico
 *   npm run reprocessar -- reports/dados-X.json desenvolvedor-frontend  → troca o perfil
 */
const fs = require('fs');
const path = require('path');
const { gerarRelatorio, PASTA_RELATORIOS } = require('../src/relatorio');
const { abrirNoNavegador } = require('./abrir-relatorio');

function maisRecente() {
  if (!fs.existsSync(PASTA_RELATORIOS)) return null;
  const arquivos = fs
    .readdirSync(PASTA_RELATORIOS)
    .filter((f) => /^dados-.*\.json$/.test(f))
    .map((f) => path.join(PASTA_RELATORIOS, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return arquivos[0] || null;
}

const arquivo = process.argv[2] ? path.resolve(process.argv[2]) : maisRecente();
if (!arquivo || !fs.existsSync(arquivo)) {
  console.error('Nenhum arquivo de dados encontrado. Rode "npm run buscar" primeiro.');
  process.exit(1);
}

const dados = JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
if (process.argv[3]) dados.meta.perfil = process.argv[3];

const { arquivoHtml, totalVagas } = gerarRelatorio(dados, { arquivoDados: arquivo });
console.log(`Relatório com ${totalVagas} vaga(s): ${arquivoHtml}`);
if (!process.env.NAO_ABRIR) abrirNoNavegador(arquivoHtml);
