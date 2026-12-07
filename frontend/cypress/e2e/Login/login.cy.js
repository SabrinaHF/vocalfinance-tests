describe('Vocal Finance - Login', () => {
  it('exibe o formulário de login ao abrir o aplicativo', () => {
    cy.visit('http://localhost:8081/')

    cy.contains('Vocal Finance').should('be.visible')
    cy.get('input[placeholder="seu_usuario"]').should('be.visible')
    cy.get('input[placeholder="Sua senha"]').should('be.visible')
    cy.contains(/^Entrar$/).should('be.visible')
  })
})