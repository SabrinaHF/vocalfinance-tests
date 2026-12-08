describe('Vocal Finance - Registro por voz', () => {
  beforeEach(() => {
    cy.intercept({
      method: 'GET',
      url: '**/api/financial-records*',
      headers: { authorization: 'Bearer *' },
    }).as('consultaAutenticada')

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

  it('registra um gasto por voz e o exibe no Histórico', () => {
    cy.wait('@consultaAutenticada', { log: false })
      .then(({ request }) => {
        const autorizacao = request.headers.authorization

        return cy.fixture('batons.m4a', 'base64').then((audioBase64) => {
          return cy.window().then({ timeout: 60_000 }, (janela) => {
            const audio = Cypress.Blob.base64StringToBlob(audioBase64, 'audio/mp4')
            expect(audio.size, 'tamanho do áudio de teste').to.be.greaterThan(0)

            const formulario = new janela.FormData()
            formulario.append('file', audio, 'batons.m4a')

            return janela.fetch('http://localhost:8000/api/voice-records', {
              method: 'POST',
              headers: { Authorization: autorizacao },
              body: formulario,
            })
          })
        })
      })
      .then((resposta) => {
        expect(resposta.status).to.eq(201)
      })

    cy.contains(/^Histórico$/).click()
    cy.contains(/^batons$/i).should('be.visible')
  })

  it('rejeita um áudio sem informação financeira e não cria um gasto', () => {
    cy.wait('@consultaAutenticada', { log: false })
      .then(({ request, response }) => {
        const autorizacao = request.headers.authorization
        const urlUltimoRegistro = request.url
        const registrosAntes = response.body

        return cy.fixture('sem-gasto.m4a', 'base64').then((audioBase64) => {
          return cy.window().then({ timeout: 60_000 }, async (janela) => {
            const audio = Cypress.Blob.base64StringToBlob(audioBase64, 'audio/mp4')
            expect(audio.size, 'tamanho do áudio de teste').to.be.greaterThan(0)

            const formulario = new janela.FormData()
            formulario.append('file', audio, 'sem-gasto.m4a')

            const resposta = await janela.fetch(
              'http://localhost:8000/api/voice-records',
              {
                method: 'POST',
                headers: { Authorization: autorizacao },
                body: formulario,
              },
            )

            const corpo = await resposta.json()
            expect(resposta.status, corpo.error?.message).to.eq(422)
            expect(corpo.error?.message).to.be.a('string').and.not.be.empty

            const consultaDepois = await janela.fetch(urlUltimoRegistro, {
              headers: { Authorization: autorizacao },
            })

            expect(consultaDepois.status).to.eq(200)
            expect(await consultaDepois.json(), 'último registro após a rejeição')
              .to.deep.equal(registrosAntes)
          })
        })
      })
  })
})