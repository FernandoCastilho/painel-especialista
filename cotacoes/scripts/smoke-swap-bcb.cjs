const { chromium } = require('playwright')
const assert = require('node:assert/strict')

;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  const snapshot = {
    schemaVersion: 1, generatedAt: '2026-12-01T02:58:00Z',
    eventos: [{ id: '46410', fase: 'anuncio', publicadoEm: '2026-12-01T02:55:00Z', titulo: 'Rolagem futura' }],
  }
  const confirmado = { leilao: '371/2026', dataLeilao: '2026-12-01', comunicadoAbertura: '46405', comunicadoResultado: '46407' }
  try {
    for (const width of [390, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 850 }, timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' })
      try {
        await ctx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort())
        await ctx.route('**/recado.json*', r => r.fulfill({ json: { ativo: false } }))
        let view = snapshot
        await ctx.route('**/swap-bcb.json', r => r.fulfill({ json: view }))
        const p = await ctx.newPage()
        p.setDefaultTimeout(12000)
        await p.clock.install({ time: new Date('2026-12-01T02:58:00Z') })
        await Promise.all([p.waitForResponse(r => r.url().endsWith('/swap-bcb.json')), p.goto(base + '/#resumo')])
        const banner = p.getByRole('region', { name: 'Atuação cambial do Banco Central' })
        assert.equal(await banner.count(), 0, 'anúncio isolado não abre quadro')
        view = { ...snapshot, generatedAt: '2026-12-01T02:59:00Z', leiloesRealizadosMes: [confirmado] }
        await Promise.all([p.waitForResponse(r => r.url().endsWith('/swap-bcb.json')), p.clock.fastForward(61000)])
        assert.equal(await banner.count(), 0, 'em Brasília ainda é novembro')
        await Promise.all([p.waitForResponse(r => r.url().endsWith('/swap-bcb.json')), p.clock.fastForward(61000)])
        await banner.getByText('1 leilão confirmado neste mês').waitFor()
        await banner.getByText('Ver resultados oficiais').evaluate(el => el.click())
        const resultado = banner.getByRole('link', { name: 'Resultado', exact: true })
        assert.equal(await resultado.getAttribute('href'), 'https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero=46407')
        assert.equal(await banner.locator('time[datetime="2026-12-01"]').innerText(), '01/12/2026')
        assert.equal(await banner.evaluate(el => el.scrollWidth <= el.clientWidth), true)
        assert.equal(await banner.getByText('Rolagem futura').count(), 0)
        await banner.getByRole('button', { name: 'Fechar aviso de leilões de swap' }).evaluate(el => el.click())
        await banner.waitFor({ state: 'hidden' })
        console.log(`${width}px: anúncio oculto, mês de Brasília, links e fechamento conferidos`)
      } finally { await ctx.close() }
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
