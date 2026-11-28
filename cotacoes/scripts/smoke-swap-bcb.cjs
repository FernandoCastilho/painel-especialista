const { chromium } = require('playwright')
const assert = require('node:assert/strict')

;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  const instant = new Date('2026-11-27T23:00:00Z')
  const fixture = {
    schemaVersion: 1,
    generatedAt: '2026-11-27T22:59:00Z',
    janelaNaoConciliadaEm: '2026-11-27T18:31:00-03:00',
    eventos: [
      { id: '46380', fase: 'anuncio', finalidade: 'rolagem', publicadoEm: '2026-11-27T18:30:08-03:00', titulo: 'Rolagem de swap para 04/01/2027', janelaPropostas: { inicio: '2026-11-30T11:30:00-03:00', fim: '2026-11-30T11:40:00-03:00' } },
      { id: '46377', fase: 'resultado', finalidade: 'nao-informada', publicadoEm: '2026-11-27T11:50:17-03:00', titulo: 'Resultado de dois leilões de swap' },
    ],
  }
  try {
    for (const width of [390, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 850 }, timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' })
      try {
        await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort())
        await ctx.route('**/recado.json*', r => r.fulfill({ json: { ativo: false } }))
        let view = fixture
        let offline = false
        await ctx.route('**/swap-bcb.json', r => offline ? r.fulfill({ status: 503 }) : r.fulfill({ json: view }))
        const p = await ctx.newPage()
        p.setDefaultTimeout(12000)
        await p.clock.install({ time: instant })
        await p.goto(base + '/#resumo')
        const banner = p.getByRole('region', { name: 'Atuação cambial do Banco Central' })
        await banner.getByText('2 comunicados recentes').waitFor()
        assert.equal(await banner.evaluate(el => el.classList.contains('swap-aviso--extra')), false)
        await banner.getByText('Ver avisos oficiais').evaluate(el => el.click())
        const offer = banner.getByRole('link', { name: /Rolagem de swap/ })
        await offer.waitFor()
        assert.equal(await offer.getAttribute('href'), 'https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero=46380')
        await banner.getByText(/18:30.*Brasília/).waitFor()
        const window = banner.getByText(/Propostas:/)
        await window.waitFor()
        assert.match(await window.innerText(), /30\/11\/(?:20)?26.*11:30.*11:40.*Brasília/)
        assert.equal(await banner.getByText(/Propostas:/).count(), 1)
        await banner.getByText(/Pode haver comunicados não capturados/).waitFor()
        assert.equal(await banner.evaluate(el => el.scrollWidth <= el.clientWidth), true)
        offline = true
        await p.clock.fastForward(61000)
        await banner.getByText(/Consulta indisponível/).waitFor()
        await banner.getByText('2 comunicados recentes').waitFor()
        offline = false
        view = { ...fixture, generatedAt: new Date(instant.getTime() + 61000).toISOString(), eventos: [
          { ...fixture.eventos[0], finalidade: 'extraordinaria', titulo: 'Leilão de swap extraordinário' },
        ] }
        await p.clock.fastForward(61000)
        await banner.getByText('Leilão de swap extraordinário', { exact: true }).waitFor()
        assert.equal(await banner.evaluate(el => el.classList.contains('swap-aviso--extra')), true)
      } finally { await ctx.close() }
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
