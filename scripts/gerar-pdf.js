#!/usr/bin/env node
/**
 * Gera o PDF de um relatório com o Chrome (modo headless) e valida o arquivo.
 *
 *   npm run pdf                                  → relatório da execução mais recente
 *   npm run pdf -- reports/<pasta-da-execucao>   → uma execução específica
 *
 * O PDF fica ao lado do relatório: reports/<pasta>/relatorio.pdf
 * Se o Chrome não estiver em um lugar conhecido, defina CHROME_PATH.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { pastaMaisRecente } = require('../src/relatorio');

function acharChrome() {
  const candidatos = [
    process.env.CHROME_PATH,
    // Windows
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    // macOS
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    // Linux (inclui os servidores do GitHub Actions)
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidatos.find((c) => c && fs.existsSync(c)) || null;
}

/** confere se o arquivo é mesmo um PDF com conteúdo */
function validarPdf(arquivo) {
  if (!fs.existsSync(arquivo)) return 'o arquivo não foi criado';
  const tamanho = fs.statSync(arquivo).size;
  if (tamanho < 5 * 1024) return `o arquivo é pequeno demais (${tamanho} bytes)`;
  const inicio = fs.readFileSync(arquivo).subarray(0, 5).toString('latin1');
  if (inicio !== '%PDF-') return 'o arquivo não começa com a assinatura de PDF';
  const paginas = (fs.readFileSync(arquivo).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (paginas < 1) return 'o PDF não tem nenhuma página';
  return null;
}

function gerarPdf(pasta) {
  const html = path.join(pasta, 'relatorio.html');
  const pdf = path.join(pasta, 'relatorio.pdf');
  if (!fs.existsSync(html)) throw new Error(`Relatório não encontrado: ${html}`);

  const chrome = acharChrome();
  if (!chrome) throw new Error('Chrome/Edge não encontrado. Instale o Google Chrome ou defina CHROME_PATH.');

  fs.rmSync(pdf, { force: true });
  const url = `${pathToFileURL(html).href}?pdf`; // ?pdf abre os trechos recolhidos
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    '--virtual-time-budget=3000',
    `--print-to-pdf=${pdf}`,
    url,
  ];
  const r = spawnSync(chrome, args, { stdio: 'pipe', timeout: 60000 });
  if (r.error) throw r.error;

  const erro = validarPdf(pdf);
  if (erro) throw new Error(`PDF inválido: ${erro}.\n${(r.stderr || '').toString().slice(-500)}`);
  return pdf;
}

if (require.main === module) {
  const pasta = process.argv[2] ? path.resolve(process.argv[2]) : pastaMaisRecente();
  if (!pasta) {
    console.error('Nenhuma execução encontrada em reports/. Rode "npm run buscar" primeiro.');
    process.exit(1);
  }
  try {
    const pdf = gerarPdf(pasta);
    console.log(`PDF gerado e validado: ${pdf} (${Math.round(fs.statSync(pdf).size / 1024)} KB)`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { gerarPdf, validarPdf };
