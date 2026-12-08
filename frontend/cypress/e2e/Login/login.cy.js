describe('Vocal Finance - Login', () => {
  beforeEach(() => {
    cy.visit('/')
  })

  it('exibe o formulário de login ao abrir o aplicativo', () => {
    cy.contains('Vocal Finance').should('be.visible')
    cy.get('input[placeholder="seu_usuario"]').should('be.visible')
    cy.get('input[placeholder="Sua senha"]').should('be.visible')
    cy.contains(/^Entrar$/).should('be.visible')
  })

  context('Login com sucesso', () => {
    it('exibe a tela inicial após o login efetuado com sucesso', () => {
      cy.env(['LOGIN_USER', 'LOGIN_PASSWORD']).then(({ LOGIN_USER, LOGIN_PASSWORD }) => {
   
        cy.get('input[placeholder="seu_usuario"]').type(LOGIN_USER)
        cy.get('input[placeholder="Sua senha"]').type(LOGIN_PASSWORD, {
          log: false,
          parseSpecialCharSequences: false,
        })
        cy.contains(/^Entrar$/).click()

        cy.contains(`Olá, ${LOGIN_USER}`).should('be.visible')
        cy.contains('Segure para falar').should('be.visible')
      })
    })
  })

  context('Credenciais incorretas', () => {
    it('impede o login com senha incorreta  ', () => {
      cy.env(['LOGIN_USER']).then(({ LOGIN_USER }) => {

        cy.get('input[placeholder="seu_usuario"]').type(LOGIN_USER)
        cy.get('input[placeholder="Sua senha"]').type('senha-incorreta-qa')
        cy.contains(/^Entrar$/).click()

        cy.contains('Usuário ou senha incorretos.').should('be.visible')
        cy.get('input[placeholder="seu_usuario"]').should('be.visible')
        cy.contains(/^Entrar$/).should('be.visible')
      })
    })

    it('impede o login com o usuário vazio', () => {

      cy.get('input[placeholder="seu_usuario"]').should('have.value', '')
      cy.get('input[placeholder="Sua senha"]').type('senha-teste-qa')
      cy.contains(/^Entrar$/).click()

      cy.contains('Use de 3 a 30 letras minúsculas, números, _ ou .').should('be.visible')
      cy.get('input[placeholder="seu_usuario"]').should('be.visible')
    })

    it('impede o login com a senha vazia', () => {
      cy.get('input[placeholder="seu_usuario"]').type('sabrina')
      cy.get('input[placeholder="Sua senha"]').should('have.value', '')
      cy.contains(/^Entrar$/).click()

      cy.contains('A senha precisa ter de 6 a 128 caracteres.')
        .should('be.visible')
      cy.get('input[placeholder="Sua senha"]').should('be.visible')
    })
  })
})