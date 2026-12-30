import test from 'node:test'
import assert from 'node:assert/strict'
import { alternar, apagar, atalho, enter, nivelar, renumerar, temItem, tipoEm } from '../lousa/src/listas-texto.js'

// "|" marca o cursor; com dois, a seleção.
const ler = s => { const [a, b, c] = s.split('|'); return c === undefined ? [a + b, a.length, a.length] : [a + b + c, a.length, a.length + b.length] }
const ver = r => r && (r.ini === r.fim ? r.texto.slice(0, r.ini) + '|' + r.texto.slice(r.ini) : r.texto.slice(0, r.ini) + '|' + r.texto.slice(r.ini, r.fim) + '|' + r.texto.slice(r.fim))

test('Listas: ligar, trocar e desligar', () => {
  assert.equal(ver(alternar(...ler('|'), 'pontos')), '• |')
  assert.equal(ver(alternar(...ler('|a\nb\n\nc|'), 'numeros')), '1. |a\n2. b\n\n3. c|')
  assert.equal(alternar(...ler('|1. a\n2. b|'), 'pontos').texto, '• a\n• b')
  assert.equal(alternar(...ler('|• a\n• b|'), 'pontos').texto, 'a\nb')
  assert.equal(alternar(...ler('1. a\nb|'), 'numeros').texto, '1. a\n2. b', 'continua a lista de cima')
  assert.equal(ver(alternar(...ler('• a\n    ◦ b|\n• c\nfim'), 'numeros')), '1. a\n    1. b|\n2. c\nfim', 'sem seleção, troca a lista inteira')
  assert.equal(alternar(...ler('• a|\n  x\n• b'), 'pontos').texto, 'a\n  x\n• b', 'desligar vale só para a linha')
  assert.equal(alternar(...ler('a|\nb'), 'pontos').texto, '• a\nb', 'só a linha do cursor')
})

test('Listas: Enter continua, renumera e sai', () => {
  assert.equal(ver(enter(...ler('• a|'))), '• a\n• |')
  assert.equal(ver(enter(...ler('1. a|\n2. b'))), '1. a\n2. |\n3. b')
  assert.equal(ver(enter(...ler('1. ab| cd'))), '1. ab\n2. |cd')
  assert.equal(ver(enter(...ler('1. a\n2. |'))), '1. a\n|')
  assert.equal(ver(enter(...ler('1. a\n2. |\n3. b'))), '1. a\n|\n2. b')
  assert.equal(ver(enter(...ler('1. a\n    1. |'))), '1. a\n2. |', 'item vazio de nível 2 sobe um nível')
  assert.equal(ver(enter(...ler('1. a|\n2. b'), true)), '1. a\n   |\n2. b', 'Shift+Enter fica no mesmo item')
  assert.equal(ver(enter(...ler('1. a\n   cont|\n2. b'))), '1. a\n   cont\n2. |\n3. b', 'Enter depois de Shift+Enter abre o próximo item')
  assert.equal(ver(enter(...ler('9. a|'))), '9. a\n10. |')
  for (const s of ['texto|', '|• a', 'Total 3. x|']) assert.equal(enter(...ler(s)), null, s)
})

test('Listas: níveis', () => {
  assert.equal(ver(nivelar(...ler('1. a\n2. b|\n3. c'), 1)), '1. a\n    1. b|\n2. c')
  assert.equal(nivelar(...ler('1. a\n    1. b|\n2. c'), -1).texto, '1. a\n2. b\n3. c')
  assert.equal(nivelar(...ler('• a|'), 1).texto, '    ◦ a')
  assert.equal(nivelar(...ler('• a|'), -1), null)
  assert.equal(nivelar(...ler('a|'), 1), null)
})

test('Listas: apagar, atalho e sequência', () => {
  assert.equal(ver(apagar('• a\n• b', 6)), '• a\n|b')
  assert.equal(apagar('• ab', 3), null)
  assert.equal(ver(atalho('- ', 2)), '• |')
  assert.equal(ver(atalho('a\n* ', 4)), 'a\n• |')
  assert.equal(atalho('a - ', 4), null)
  assert.equal(renumerar('1. a\n3. c', '1. a\n2. b\n3. c'), '1. a\n2. c')
  assert.equal(renumerar('2. b\n3. c', '1. a\n2. b\n3. c'), '1. b\n2. c', 'apagar o primeiro mantém o começo')
  assert.equal(renumerar('5. a\n7.', '5. a\n7. b'), '5. a\n7.', 'sequência escrita de propósito não muda')
  assert.equal(renumerar('5. a\n7. ', '5. a\n7. b'), '5. a\n7. ')
  assert.equal(renumerar('1. a\n\n1. b', '1. a\n\n1. bc'), '1. a\n\n1. b', 'duas listas separadas')
})

test('Listas: reconhecer o que é item', () => {
  assert.equal(tipoEm('1. a\n• b', 0, 8), null)
  assert.equal(tipoEm('1. a\n2. b', 0, 9), 'numeros')
  for (const s of ['1,5% ao mês', '2026. Ano', '10.000 reais', '-5%']) assert.equal(temItem(s, 0), false, s)
})
