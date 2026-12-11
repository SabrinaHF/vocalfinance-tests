const campoBusca = 'input[placeholder="Quick search"]';

describe('Project Gutenberg - Busca', () => {
  beforeEach(() => {
    cy.visit('/');
  });

  it('01. busca Dom Casmurro e abre a ficha pelo resultado', () => {
    cy.get(campoBusca).should('be.visible').type('Dom Casmurro{enter}');

    cy.contains('a[href="/ebooks/55752"]', /Dom Casmurro/i)
      .should('be.visible')
      .click();

    cy.location('pathname').should('eq', '/ebooks/55752');
    cy.contains('h1', /Dom Casmurro/i).should('be.visible');
  });

  it('02. encontra Dom Casmurro ao buscar por Machado de Assis', () => {
    cy.get(campoBusca).type('Machado de Assis{enter}');

    cy.contains('a[href="/ebooks/55752"]', /Dom Casmurro/i)
      .should('be.visible');
  });

  it('03. encontra Dom Casmurro pela palavra Casmurro', () => {
    cy.get(campoBusca).type('Casmurro{enter}');

    cy.contains('a[href="/ebooks/55752"]', /Dom Casmurro/i)
      .should('be.visible');
  });

  it('04. exibe um aviso quando nenhum livro é encontrado', () => {
    cy.get(campoBusca).type('zzzxqv0987654321{enter}');

    cy.contains('No records found.').should('be.visible');
  });

  it('05. envia uma busca pelo botão Go!', () => {
    cy.get(campoBusca).type('Pride and Prejudice');
    cy.contains('button[type="submit"]', /^Go!$/).click();

    cy.contains('a[href="/ebooks/1342"]', /Pride and Prejudice/i)
      .should('be.visible');
  });
});
