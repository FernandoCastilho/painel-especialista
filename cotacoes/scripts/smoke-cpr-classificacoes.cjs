const assert = require('node:assert/strict')

// Acessa o catálogo e a CPR como o usuário; não simula as tabelas públicas.
module.exports = async function conferirConsultasCpr(p, base) {
  const externas = []
  const onRequest = req => {
    if (/portalunico\.siscomex|servicodados\.ibge/.test(req.url())) externas.push(req.url())
  }
  p.on('request', onRequest)
  try {
    await p.goto(base + '/#calculadora')
    await p.getByRole('button', { name: 'CPR: abrir calculadora', exact: true }).click()
    await p.waitForURL('**/#calculadora/cpr')
    const consultas = p.getByRole('region', { name: 'Consulta de NCM e CNAE' })
    const ncm = consultas.getByRole('region', { name: 'Consultar NCM' })
    const cnae = consultas.getByRole('region', { name: 'Consultar CNAE' })
    const campoNcm = ncm.getByLabel('Código ou descrição do NCM')
    const campoCnae = cnae.getByLabel('Código ou descrição do CNAE')
    await campoNcm.fill('1201.')
    await ncm.getByText('1201.90.00', { exact: true }).waitFor()
    await campoNcm.fill('12019000')
    assert.equal(await ncm.getByRole('listitem').count(), 1)
    await campoNcm.fill('soj')
    await ncm.getByText(/códigos? encontrados?/).waitFor()
    await campoNcm.fill('soja outras')
    await ncm.getByText('1201.90.00', { exact: true }).waitFor()
    await campoCnae.fill('0115-6/')
    await cnae.getByText('0115-6/00', { exact: true }).waitFor()
    await campoCnae.fill('cultivo soj')
    await cnae.getByText('0115-6/00', { exact: true }).waitFor()
    await campoCnae.fill('atividade inexistente xyz')
    await cnae.getByText('Nenhum código encontrado.').waitFor()
    await ncm.getByText('1201.90.00', { exact: true }).waitFor()
    assert.equal(await consultas.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'sem rolagem horizontal')
    assert.equal(await consultas.getByText(/não confirma elegibilidade para CPR/).count(), 1)
    await campoNcm.fill('2007.99.22')
    const acerola = ncm.getByRole('listitem').filter({ hasText: '2007.99.22' })
    await acerola.waitFor()
    assert.match(await acerola.innerText(), /De acerola \(Malpighia spp\.\)/)
    assert.doesNotMatch(await acerola.innerText(), /<\/?(?:i|sub|sup)>/i)
    await campoNcm.fill('acerola malpi')
    await acerola.waitFor()
    assert.deepEqual(externas, [], 'nenhuma chamada às fontes externas para pesquisar')
  } finally {
    p.off('request', onRequest)
  }
}
