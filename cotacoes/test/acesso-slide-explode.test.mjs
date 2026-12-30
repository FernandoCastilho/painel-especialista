// Slide to Explode na entrada (18/12/2026): trava o comportamento aprovado no protótipo.
// O efeito é só apresentação depois do código aceito; a verificação de acesso não muda.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const jsx = readFileSync(new URL('../src/AcessoPorEmail.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/AcessoPorEmail.css', import.meta.url), 'utf8')

test('código aceito guarda o acesso e só então mostra o deslize', () => {
  assert.match(jsx, /function entrar\(novo\) \{[^}]*guardarAcesso\(novo\)/)
  assert.match(jsx, /setPendente\(novo\)/)
  assert.match(jsx, /Código aceito\. Deslize para entrar\./)
  assert.match(jsx, /confirmarCodigo\(email, codigo\)/, 'a conferência do código continua a mesma')
})

test('código errado treme, avisa em texto e devolve o foco, sem onda', () => {
  assert.match(jsx, /setTremor/)
  assert.match(jsx, /codigoRef\.current\?\.focus\(\)/)
  assert.match(jsx, /role="alert"/)
  assert.match(css, /@keyframes acesso-tremor/)
})

test('deslize acessível: slider com teclado, mola ao soltar antes e saída direta', () => {
  assert.match(jsx, /role="slider"/)
  assert.match(jsx, /aria-valuenow/)
  assert.match(jsx, /ArrowRight/)
  assert.match(jsx, /e\.key === 'Enter'/)
  assert.match(jsx, /fracao >= 0\.9/)
  assert.match(jsx, /Entrar direto/, 'o deslize nunca é barreira')
  assert.match(css, /cubic-bezier\(\.2, 1\.6, \.4, 1\)/, 'volta com mola')
})

test('onda atravessa a tela inteira e revela o painel com máscara circular, sem partículas', () => {
  assert.match(css, /clip-path: circle\(95vmax at var\(--onda-x\) var\(--onda-y\)\)/)
  assert.match(css, /\.acesso-onda-anel/)
  assert.match(css, /\.acesso-onda-veu/)
  assert.doesNotMatch(css, /particula|confete|faísca/i)
  assert.match(jsx, /role="status">Acesso confirmado/)
})

test('movimento reduzido entra direto e a onda nunca bloqueia o acesso', () => {
  assert.match(jsx, /prefers-reduced-motion: reduce/)
  assert.match(jsx, /if \(movimentoReduzido\(\)\) \{ concluirEntrada\(novo\); return \}/)
  assert.match(jsx, /setTimeout\(\(\) => concluirEntrada\(pendente\), DURACAO_ONDA \+ 150\)/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
})

test('sessão lembrada válida dispara a mesma onda uma vez, sem deslize', () => {
  assert.match(jsx, /ondaSessaoRef\.current = true; setPendente\(acesso\); setOnda\(centroDaTela\(\)\)/)
  assert.match(jsx, /const ondaSessaoRef = useRef\(false\)/, 'trava de uma vez só por abertura')
  assert.match(jsx, /validarAcesso\(acesso\)/, 'a conferência atual da sessão continua a mesma')
})

test('sessão negada/expirada ou erro de conferência entra sem onda', () => {
  const inicio = jsx.indexOf('else if (sessaoEncerrada(r))')
  const trecho = jsx.slice(inicio, jsx.indexOf('})', inicio))
  assert.match(trecho, /if \(registrarVisitaAtiva\) limparAcesso\(\); setEmail\(acesso\.email\); setEtapa\('email'\); setAcesso\(null\)/)
  assert.doesNotMatch(trecho, /setOnda\(centroDaTela|setPendente\(acesso\)/, 'negado não dispara onda; só limpa a que estava aberta')
})

test('sessão lembrada com movimento reduzido entra direto, sem onda', () => {
  assert.match(jsx, /if \(movimentoReduzido\(\) \|\| ondaSessaoRef\.current\) setValidado\(acesso\)/)
})

test('caminho código + deslize inalterado pela onda da sessão', () => {
  assert.match(jsx, /entrar\(\{ email, token: r\.token \}\)/)
  assert.match(jsx, /<DeslizeExplode onCompleto=\{\(ponto\) => setOnda\(ponto\)\} \/>/)
})

test('sem biblioteca nova: nada de Liquid Glass, Tailwind ou TypeScript na entrada', () => {
  assert.doesNotMatch(jsx, /liquid|tailwind/i)
  assert.doesNotMatch(css, /liquid|tailwind/i)
})
