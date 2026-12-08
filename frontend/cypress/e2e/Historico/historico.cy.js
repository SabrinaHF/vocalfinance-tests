describe('Vocal Finance - Histórico', () => {
  beforeEach(() => {
    cy.env(['LOGIN_USER', 'LOGIN_PASSWORD'])
      .then(({ LOGIN_USER, LOGIN_PASSWORD }) => {
        cy.visit('/')

        cy.get('input[placeholder="seu_usuario"]').type(LOGIN_USER)
        cy.get('input[placeholder="Sua senha"]').type(LOGIN_PASSWORD, {
          log: false,
          parseSpecialCharSequences: false,
        })
        cy.contains(/^Entrar$/).click()
        cy.contains('Segure para falar').should('be.visible')
      })
  })

  it('filtra os lançamentos do Histórico por parte do nome', () => {
    cy.contains(/^Histórico$/).click()

    cy.contains(/^Uber$/).should('be.visible')
    cy.contains(/^IPTU$/).should('be.visible')

    cy.get('input[placeholder="Buscar gasto"]').type('ub{enter}')

    cy.get('input[placeholder="Buscar gasto"]').should('have.value', 'ub')
    cy.contains(/^Uber$/).should('be.visible')
    cy.contains(/^IPTU$/).should('not.exist')
  })
})