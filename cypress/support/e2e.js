import './commands';

// O próprio LinkedIn gera erros de JavaScript que não têm a ver com o teste.
Cypress.on('uncaught:exception', () => false);

beforeEach(() => {
  // Sem isso, cada uma das centenas de requisições do LinkedIn vira uma linha
  // no log do Cypress (com cópia da página), e a aba estoura a memória.
  cy.intercept({ resourceType: /xhr|fetch/ }, { log: false });
  // Imagens, vídeos e fontes não são necessários para ler o texto das vagas.
  cy.intercept({ resourceType: /image|media|font/ }, { statusCode: 204, body: '', log: false });
});
