/**
 * Testes da análise de vagas (não abrem o LinkedIn).
 * Rodam com o executor de testes nativo do Node: npm test
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { normalizar, analisarVaga, tituloCombina, extrairAnosDeExperiencia } = require('../src/analisador');
const { gerarRelatorio, carregarPerfil } = require('../src/relatorio');

const qa = carregarPerfil('qa');
const categorias = (descricao, titulo = '') =>
  analisarVaga({ titulo, descricao }, qa.palavrasChave).palavrasEncontradas.map((p) => p.categoria);

describe('normalização de texto', () => {
  test('remove acentos e deixa minúsculo', () => {
    assert.equal(normalizar('Automação de Testes'), 'automacao de testes');
  });
});

describe('palavras-chave', () => {
  test('encontra competências independente de acento e maiúscula', () => {
    const achadas = categorias('Experiência com AUTOMAÇÃO DE TESTES usando Cypress e testes de API com Postman.');
    assert.ok(achadas.includes('Automação de testes'));
    assert.ok(achadas.includes('Cypress'));
    assert.ok(achadas.includes('Testes de API'));
  });

  test('"java" não é encontrado dentro de "javascript"', () => {
    const achadas = categorias('Conhecimento em JavaScript e TypeScript.');
    assert.ok(achadas.includes('JavaScript / TypeScript'));
    assert.ok(!achadas.includes('Java'));
  });

  test('vaga sem nenhuma palavra-chave', () => {
    assert.deepEqual(categorias('Atendimento ao cliente e organização de estoque.'), []);
  });

  test('guarda o trecho da descrição onde a competência aparece', () => {
    const { palavrasEncontradas } = analisarVaga({ titulo: '', descricao: 'Requisitos: vivência com Selenium WebDriver.' }, qa.palavrasChave);
    const selenium = palavrasEncontradas.find((p) => p.categoria === 'Selenium');
    assert.match(selenium.trecho, /Selenium WebDriver/);
  });
});

describe('experiência e senioridade', () => {
  test('extrai anos de experiência em português e inglês', () => {
    assert.deepEqual(extrairAnosDeExperiencia('Mínimo de 2 anos de experiência na área'), [2]);
    assert.deepEqual(extrairAnosDeExperiencia('5+ years of experience in test automation'), [5]);
    assert.deepEqual(extrairAnosDeExperiencia('Sem requisito de tempo'), []);
  });

  test('identifica a senioridade pelo título', () => {
    const senioridade = (titulo) => analisarVaga({ titulo, descricao: '' }, {}).senioridade;
    assert.equal(senioridade('Analista de QA Pleno'), 'Pleno');
    assert.equal(senioridade('QA Engineer Sênior'), 'Sênior');
    assert.equal(senioridade('Analista de Testes Jr'), 'Júnior');
    assert.equal(senioridade('Estágio em Qualidade'), 'Estágio');
  });
});

describe('filtro de área pelo título', () => {
  test('aceita vagas de QA e recusa "qualidade" de indústria', () => {
    assert.ok(tituloCombina('Analista de QA Pleno', qa.titulos));
    assert.ok(tituloCombina('Quality Assurance Engineer – Test Automation', qa.titulos));
    assert.ok(tituloCombina('Analista de Testes Sênior', qa.titulos));
    assert.ok(!tituloCombina('Analista da Qualidade – Embalagens Flexíveis', qa.titulos));
    assert.ok(!tituloCombina('Técnico de Qualidade Operacional', qa.titulos));
  });
});

describe('relatório', () => {
  test('gera o HTML a partir dos dados de exemplo', () => {
    const dados = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'exemplos', 'vagas-exemplo.json'), 'utf-8'));
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'relatorio-teste-'));
    try {
      const { arquivoHtml, totalVagas, resumo, descartadas } = gerarRelatorio(dados, { pasta, atualizarUltimo: false });

      // 4 vagas no exemplo; "Estágio em Qualidade" não é da área de QA
      assert.equal(totalVagas, 3);
      assert.equal(descartadas.length, 1);
      assert.equal(resumo.porCategoria[0].categoria, 'Automação de testes');

      const html = fs.readFileSync(arquivoHtml, 'utf-8');
      assert.match(html, /<!DOCTYPE html>/);
      assert.match(html, /Analista de QA Pleno/);
      assert.ok(fs.existsSync(path.join(pasta, 'dados.json')));
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true });
    }
  });
});

describe('validador de PDF', () => {
  const { validarPdf } = require('../scripts/gerar-pdf');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-teste-'));

  test('recusa arquivo inexistente, vazio ou que não é PDF', () => {
    assert.match(validarPdf(path.join(pasta, 'nao-existe.pdf')), /não foi criado/);
    fs.writeFileSync(path.join(pasta, 'vazio.pdf'), '');
    assert.match(validarPdf(path.join(pasta, 'vazio.pdf')), /pequeno demais/);
    fs.writeFileSync(path.join(pasta, 'falso.pdf'), '<html>'.repeat(2000));
    assert.match(validarPdf(path.join(pasta, 'falso.pdf')), /assinatura de PDF/);
  });

  test('aceita um PDF com páginas', () => {
    const conteudo = '%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n' + ' '.repeat(6000) + '\n%%EOF';
    fs.writeFileSync(path.join(pasta, 'ok.pdf'), conteudo);
    assert.equal(validarPdf(path.join(pasta, 'ok.pdf')), null);
    fs.rmSync(pasta, { recursive: true, force: true });
  });
});
