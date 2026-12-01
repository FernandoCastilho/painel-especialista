import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('primeira tela das calculadoras avisa que está em construção e é só para estudo', async () => {
  const src = await readFile(new URL('../src/Calculadora.jsx', import.meta.url), 'utf8')
  assert.match(src, /<p className="cx-construcao" role="note"><strong>Em construção!<\/strong> Os cálculos podem conter erros\. Use somente para estudo\.<\/p>/)
})

test('marca somente 4131, FINIMP e Reforma Tributaria como em construcao em seus botoes', async () => {
  const src = await readFile(new URL('../src/Calculadora.jsx', import.meta.url), 'utf8')
  const marked = [...src.matchAll(/\{ id: '([^']+)'[^\n]*emConstrucao: true/g)].map(match => match[1])
  assert.deepEqual(marked.sort(), ['cbs-caixa', 'emprestimo-4131', 'finimp'])
  assert.match(src, /emConstrucao && <span className="cx-tile-status">/)
  assert.match(src, /aria-label=\{[^\n]*emConstrucao/)
  assert.match(src, /onClick=\{\(\) => onView\(id\)\}/)
})
