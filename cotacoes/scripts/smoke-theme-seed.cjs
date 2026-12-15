// O painel abre no escuro para quem nunca escolheu tema (14/12/2026). Os smokes que emulam
// colorScheme para fotografar os dois temas semeiam a preferência equivalente (já migrada),
// para a tela renderizar no tema emulado em vez de cair sempre no padrão escuro.
const seed = theme => {
  try { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', theme) } catch { /* sem armazenamento */ }
}

function wrapPage(page) {
  const emulateMedia = page.emulateMedia.bind(page)
  page.emulateMedia = async options => {
    await emulateMedia(options)
    if (options?.colorScheme) {
      // Sem recarregar: o app escuta o evento storage e troca o tema mantendo o estado da tela.
      await page.evaluate(theme => {
        try { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', theme) } catch { /* sem armazenamento */ }
        window.dispatchEvent(new StorageEvent('storage', { key: 'painel-theme', newValue: theme }))
      }, options.colorScheme).catch(() => {})
    }
  }
  return page
}

function wrapContext(context, theme) {
  if (theme) context.addInitScript(seed, theme).catch(() => {})
  const newPage = context.newPage.bind(context)
  context.newPage = async (...args) => wrapPage(await newPage(...args))
  return context
}

module.exports = browser => {
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options = {}) => wrapContext(await newContext(options), options.colorScheme)
  const newPage = browser.newPage.bind(browser)
  browser.newPage = async (options = {}) => {
    const page = await newPage(options)
    if (options.colorScheme) await page.addInitScript(seed, options.colorScheme).catch(() => {})
    return wrapPage(page)
  }
  return browser
}
