/**
 * O LinkedIn muda o HTML com frequência. Cada item é uma lista de seletores
 * tentados em ordem: se algo parar de funcionar, normalmente basta
 * acrescentar um seletor novo aqui.
 */
export const SELETORES = {
  campoBuscaVaga: [
    'input[id^="jobs-search-box-keyword-id"]',
    'input.jobs-search-box__text-input[aria-label*="cargo" i]',
    'input[aria-label*="Pesquisar cargo" i]',
    'input[aria-label*="Pesquise" i]',
    'input[placeholder*="cargo" i]',
    'input.search-global-typeahead__input',
    'input[role="combobox"]',
  ],

  // cada vaga da lista de resultados
  idsNaLista: [
    { seletor: '[data-occludable-job-id]', atributo: 'data-occludable-job-id' },
    { seletor: '[data-job-id]', atributo: 'data-job-id' },
  ],
  linksDeVaga: 'a[href*="/jobs/view/"]',

  // página /jobs/view/<id>/
  titulo: [
    '.job-details-jobs-unified-top-card__job-title h1',
    '.jobs-unified-top-card__job-title',
    '.top-card-layout__title',
    'main h1',
    'h1',
  ],
  empresa: [
    '.job-details-jobs-unified-top-card__company-name',
    '.jobs-unified-top-card__company-name',
    '.topcard__org-name-link',
    'main a[href*="/company/"]',
  ],
  local: [
    '.job-details-jobs-unified-top-card__primary-description-container',
    '.job-details-jobs-unified-top-card__tertiary-description-container',
    '.jobs-unified-top-card__bullet',
    '.topcard__flavor--bullet',
  ],
  descricao: [
    '#job-details',
    '.jobs-description__content',
    '.jobs-description-content__text',
    '.jobs-box__html-content',
    '.show-more-less-html__markup',
    '.description__text',
    '[data-testid="expandable-text-box"]',
  ],
};
