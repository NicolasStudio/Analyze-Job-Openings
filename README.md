# Analyze Job Openings

[![CI](https://github.com/NicolasStudio/Analyze-Job-Openings/actions/workflows/ci.yml/badge.svg)](https://github.com/NicolasStudio/Analyze-Job-Openings/actions/workflows/ci.yml)
![Cypress](https://img.shields.io/badge/Cypress-14-69D3A7?logo=cypress&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)

Automação em **Cypress** que pesquisa vagas no LinkedIn, lê a descrição de cada uma e mostra **o que o mercado está pedindo** para uma profissão: quais competências aparecem mais, quantos anos de experiência são exigidos e qual a senioridade das vagas.

O resultado é um relatório HTML interativo, gerado ao fim de cada execução.

> **Por que existe:** em vez de abrir vaga por vaga e anotar os requisitos à mão, a automação faz a leitura e entrega um resumo. Exemplo para QA: quantas vagas pedem Cypress, quantas pedem testes de API, quantas pedem inglês.

---

## Demonstração

### 1. Login manual
A automação abre o LinkedIn e **pausa** até a pessoa entrar com a própria conta. Nenhuma credencial fica salva no projeto.

![Tela de login com a automação aguardando](docs/imagens/01-login.png)

### 2. Busca pela vaga
Clica em **Vagas** no menu e digita o cargo escolhido.

![Busca sendo digitada no LinkedIn](docs/imagens/02-busca.png)

### 3. Lista de resultados
Carrega a lista e percorre os cards de cima para baixo. Vagas de outra área (ex.: "Analista de Qualidade" de indústria) são puladas pelo título.

![Lista de vagas encontradas](docs/imagens/03-lista-de-vagas.png)

### 4. Leitura de cada vaga
Clica na vaga, lê a descrição no painel e procura as palavras-chave do perfil.

![Vaga aberta e analisada](docs/imagens/04-vaga-analisada.png)

### 5. Fim da execução

![Análise concluída](docs/imagens/05-fim.png)

### 6. Relatório

Resumo e gráfico das competências mais pedidas:

![Resumo do relatório com o gráfico de competências](docs/imagens/06-relatorio.png)

Cada vaga com as competências encontradas, os trechos da descrição e o filtro por competência:

![Lista de vagas no relatório](docs/imagens/07-relatorio-vagas.png)

Vagas puladas por não serem da área:

![Vagas ignoradas pelo filtro de título](docs/imagens/08-relatorio-ignoradas.png)

O relatório mostra:
- quantas vagas pedem cada competência, com gráfico e tabela;
- a competência mais pedida, a média de anos de experiência e a distribuição por senioridade;
- cada vaga com as palavras-chave encontradas e o trecho da descrição onde aparecem;
- filtro por competência: clique numa barra para ver só as vagas que pedem aquilo;
- a lista das vagas ignoradas por não serem da área.

---

## Como funciona

```mermaid
flowchart LR
    A[Login manual] --> B[Menu Vagas]
    B --> C[Busca o cargo]
    C --> D[Lista de resultados]
    D --> E{Título é da área?}
    E -- não --> D
    E -- sim --> F[Clica e lê a descrição]
    F --> G[Procura as palavras-chave]
    G --> H{Já tem N vagas?}
    H -- não --> D
    H -- sim --> I[Relatório HTML]
```

---

## Instalação

Requisitos: [Node.js](https://nodejs.org/) 18 ou superior.

```bash
git clone https://github.com/NicolasStudio/Analyze-Job-Openings.git
cd Analyze-Job-Openings
npm install
```

## Como usar

```bash
npm run buscar
```

O terminal pergunta o que buscar (os valores entre colchetes são o padrão, de `config/busca.json`):

```
Qual vaga você quer buscar? [Analista de QA]:
Localização (ou "-" para qualquer lugar) [Brasil]:
Qual perfil de palavras-chave usar? [qa]:
Quantas vagas analisar? [5]:
```

Em seguida o Cypress abre o LinkedIn. **Faça login na janela que abrir:** a automação está pausada e continua sozinha depois do login, com espera de até 5 minutos. No fim, o relatório abre no navegador.

| Comando | O que faz |
|---|---|
| `npm run buscar` | Execução normal, com perguntas no terminal |
| `npm run capturas` | Igual ao `buscar`, mas tira prints de cada etapa (login, busca, lista, vaga, fim) |
| `npm run cy:open` | Abre o Cypress interativo (usa `config/busca.json`) |
| `npm run reprocessar` | Refaz o relatório da última execução **sem abrir o LinkedIn** (útil depois de mudar as palavras-chave). Para uma execução específica: `npm run reprocessar -- reports/<pasta>` |
| `npm run exemplo` | Gera um relatório com dados fictícios, para ver o formato |
| `npm run pdf` | Gera o PDF do relatório da última execução (o `buscar` já faz isso no fim). Para uma execução específica: `npm run pdf -- reports/<pasta>` |
| `npm test` | Roda os testes da análise de vagas (sem abrir o LinkedIn) |
| `npm run abrir-relatorio` | Abre o último relatório |

### Onde ficam os resultados

Cada execução cria uma pasta própria em `reports/` com tudo que foi gerado nela:

```
reports/
  2026-12-13_21-26-56_analista-de-qa/
    relatorio.html     relatório da execução
    relatorio.pdf      o mesmo relatório em PDF, pronto para compartilhar
    dados.json         vagas coletadas (usado pelo reprocessar)
    prints/            prints da execução; guarde aqui também os seus
  ultimo-relatorio.html   cópia do relatório mais recente
```

A pasta `reports/` não vai para o git. Os prints usados neste README ficam em `docs/imagens/`.

---

## Testes e integração contínua

A cada `git push`, o [GitHub Actions](https://github.com/NicolasStudio/Analyze-Job-Openings/actions/workflows/ci.yml) roda um pipeline que confere se o projeto continua funcionando:

1. instala as dependências;
2. verifica a sintaxe dos scripts;
3. roda os testes da análise (`npm test`): acentos, palavras-chave ("java" não conta como "javascript"), anos de experiência, senioridade, filtro de área e geração do relatório;
4. gera o relatório com os dados de exemplo;
5. converte o relatório em **PDF** e valida o arquivo (assinatura de PDF, tamanho e páginas). Se o PDF não sair válido, o pipeline falha;
6. anexa o HTML e o PDF à execução, para download em **Actions → execução → Artifacts → relatorio-exemplo_<data>_<hora>**.

O pipeline não abre o LinkedIn: o login é manual e acontece só na máquina de quem usa. O selo **CI** no topo deste README mostra o resultado da última execução.

---

## Perfis: área e palavras-chave

Cada profissão é um perfil em [`config/perfis.json`](config/perfis.json), com duas listas:

```json
"qa": {
  "titulos": ["qa", "quality assurance", "tester", "analista de testes"],
  "palavrasChave": {
    "Testes funcionais": ["teste funcional", "testes funcionais", "functional testing"],
    "Automação de testes": ["automação de testes", "test automation"],
    "Cypress": ["cypress"]
  }
}
```

- **`titulos`**: filtro de área. Só entram no relatório vagas cujo título tenha um desses termos. A busca do LinkedIn traz muitas vagas parecidas, mas de outra área.
- **`palavrasChave`**: cada competência tem uma lista de sinônimos, e basta um deles aparecer na descrição.
- Maiúsculas e acentos não importam, e o termo precisa aparecer inteiro: "java" não conta como "javascript".

Para analisar outra profissão, crie um perfil novo e escolha esse perfil no `npm run buscar`.

---

## Estrutura do projeto

```
config/
  busca.json                 valores padrão da busca
  perfis.json                área e palavras-chave por profissão
cypress/
  e2e/analisar-vagas.cy.js   o fluxo completo
  support/commands.js        comandos customizados (login, busca, leitura da lista e da vaga)
  support/seletores.js       seletores do LinkedIn
src/
  analisador.js              palavras-chave, anos de experiência e senioridade
  relatorio.js               geração do relatório HTML
scripts/                     buscar, reprocessar, gerar PDF e abrir relatório
tests/                       testes da análise (npm test)
.github/workflows/ci.yml     pipeline do GitHub Actions
reports/                     uma pasta por execução (fora do git)
docs/imagens/                prints usados neste README
```

### Decisões técnicas
- **Login manual com `cy.session`:** sem credenciais no código. No `cypress open` a sessão é reaproveitada entre execuções.
- **Seletores resilientes:** a interface nova do LinkedIn usa classes com nomes aleatórios. Por isso a automação se orienta por atributos estáveis (`componentkey`, `role`) e por textos ("Sobre a vaga").
- **Economia de memória:** o log de requisições de rede fica oculto, e anúncios, rastreadores, imagens e fontes são bloqueados. Sem isso, a aba do navegador estoura a memória em execuções longas.
- **Progresso salvo a cada vaga:** se a execução cair no meio, `npm run reprocessar` gera o relatório com o que já foi coletado.
- **Diagnóstico:** quando um elemento não é encontrado, o HTML da página é salvo em `reports/debug-*.html` para ajustar os seletores.

---

## Aviso

Projeto pessoal e educacional, para estudo de automação com Cypress. Os termos de uso do LinkedIn não permitem automação e coleta de dados, e a conta usada pode receber avisos ou restrições. Use com moderação: poucas vagas por execução, com pausas entre elas, que a automação já faz.
