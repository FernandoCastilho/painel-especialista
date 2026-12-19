import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { IOF_PJ_GERAL, IOF_STF_TEXTO } from '../src/iofRules.js'

const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')

// Contraste WCAG 2.x entre duas cores #RRGGBB.
const lum = hex => {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}
const contraste = (a, b) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const variavel = (css, bloco, nome) => {
  const trecho = css.match(new RegExp(`${bloco}\\{([^}]*)\\}`))?.[1] ?? ''
  return trecho.match(new RegExp(`${nome}\\s*:\\s*(#[0-9a-fA-F]{6})`))?.[1]
}

test('diagrama dos Setores (TIC): paleta clara fixa, texto legível nos dois temas', () => {
  const css = source('TechnologyIntegrationDiagram.css')
  const fg = variavel(css, '\\.tic-flow', '--fg')
  const accent = variavel(css, '\\.tic-flow', '--accent')
  const strong = variavel(css, '\\.tic-flow', '--p-strong')
  assert.ok(fg && accent && strong, 'o diagrama fixa --fg, --accent e --p-strong')
  // Fundos claros do diagrama: página, cartões brancos e blocos azuis claros.
  for (const fundo of ['#f4f8ff', '#ffffff', '#d6e8ff', '#eaf2fe']) {
    assert.ok(contraste(fg, fundo) >= 4.5, `texto ${fg} sobre ${fundo}: ${contraste(fg, fundo).toFixed(2)}:1`)
  }
  assert.ok(contraste(accent, '#f4f8ff') >= 4.5, 'acento sobre o fundo do diagrama')
  assert.ok(contraste('#ffffff', accent) >= 4.5, 'texto branco sobre o acento')
  assert.ok(contraste('#ffffff', strong) >= 4.5, 'texto branco sobre o tom forte')
  assert.ok(contraste('#ff8a3d', strong) >= 4.5, 'destaque laranja do título sobre o tom forte')
  assert.doesNotMatch(css, /\.tic-flow\{[^}]*color:var\(--fg\)/, 'não herda o texto claro do tema escuro')
})

test('traço azul da média do dia: legível no escuro e no claro', () => {
  const css = source('Terminal.css')
  const escuro = css.match(/\.kpi-range-mean \{[^}]*background: (#[0-9a-fA-F]{6})/)[1]
  assert.ok(contraste(escuro, '#121215') >= 4.5, `escuro ${escuro}: ${contraste(escuro, '#121215').toFixed(2)}:1`)
  const claro = css.match(/html\[data-theme="light"\] \.kpi-range-mean \{ background: (#[0-9a-fA-F]{6})/)[1]
  const textoClaro = css.match(/html\[data-theme="light"\] \.kpi-mean-text \{ color: (#[0-9a-fA-F]{6})/)[1]
  assert.ok(contraste(claro, '#ffffff') >= 4.5, `claro ${claro}: ${contraste(claro, '#ffffff').toFixed(2)}:1`)
  assert.equal(textoClaro, claro, 'traço e texto da média na mesma cor no claro')
})

test('Apresentação: laranja de texto pequeno legível sobre branco; capa sobre azul-marinho', () => {
  const css = source('Apresentar.css')
  const ink = variavel(css, '\\.sl ', '--orange-ink')
  assert.ok(ink, 'slide define --orange-ink')
  assert.ok(contraste(ink, '#ffffff') >= 4.5, `laranja de texto ${ink}: ${contraste(ink, '#ffffff').toFixed(2)}:1`)
  assert.match(css, /li::marker \{ color: var\(--orange-ink\)/)
  const capa = css.match(/\.sl-capa-chamada \{[^}]*color: var\(--orange\)/)
  assert.ok(capa && contraste('#ff8200', '#001a57') >= 4.5, 'chamada da capa sobre o azul-marinho')
  // Decisão registrada: a apresentação continua sempre clara.
  assert.match(source('Apresentar.jsx'), /setThemeOverride\('light'\)/)
})

test('Comparador: sem selo, sem cartão em destaque, sem apontar operação', () => {
  for (const file of ['CreditComparison.jsx', 'CreditMatrix.jsx', 'creditEml.js']) {
    const texto = source(file)
    assert.doesNotMatch(texto, /menor custo|menor CET|vencedor|credit-final-win|credit-final-other|credit-mx-pill|a mais que/i, file)
    assert.doesNotMatch(texto, /recomendad|escolhid/i, file)
  }
  assert.match(source('CreditMatrix.jsx'), /credit-final-card/)
})

test('liminar do STF: um texto só nas telas, fundamentação completa, número intacto', () => {
  for (const trecho of ['16/07/2025', 'ADC 96', 'ADIs 7.827 e 7.839', 'Decreto Legislativo 176/2025', 'risco sacado', 'Plenário ainda não julgou']) {
    assert.ok(IOF_STF_TEXTO.includes(trecho), trecho)
  }
  for (const file of ['Emprestimo4131.jsx', 'finameMateriais.js', 'CreditComparison.jsx']) {
    assert.match(source(file), /IOF_STF_TEXTO/, file)
    assert.doesNotMatch(source(file), /decisão provisória do STF|eficácia restabelecida pelo STF em julho|não achamos notícia de julgamento/, file)
  }
  assert.deepEqual(IOF_PJ_GERAL, { additional: 0.38, daily: 0.0082, maxDays: 365 })
})
