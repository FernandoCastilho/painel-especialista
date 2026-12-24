import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { BANKS } from '../src/bancos.js'
import { bankBrand } from '../src/taxasJuros.js'

const pasta = new URL('../public/bank-logos/', import.meta.url)

// O mesmo quadro para todos: é o que garante tamanho e nitidez iguais em qualquer tela.
test('logotipos dos bancos: todos em PNG de 192 × 192 px', () => {
  const arquivos = readdirSync(pasta).filter((nome) => nome !== 'README.md')
  assert.equal(arquivos.length, 9)
  for (const nome of arquivos) {
    const png = readFileSync(new URL(nome, pasta))
    assert.equal(png.toString('latin1', 1, 4), 'PNG', nome)
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [192, 192], nome)
  }
})

test('logotipos: todo caminho usado pelas telas existe', () => {
  const taxas = ['ITAÚ UNIBANCO S.A.', 'BCO DAYCOVAL S.A', 'BCO ABC BRASIL S.A.'].map((nome) => bankBrand(nome).logo)
  for (const logo of [...BANKS.map((bank) => bank.logo), ...taxas]) assert.ok(existsSync(new URL('../public/' + logo, import.meta.url)), logo)
  const bndes = readFileSync(new URL('../src/BndesWorkspace.jsx', import.meta.url), 'utf8').match(/brands\/bndes\.\w+/)[0]
  assert.ok(existsSync(new URL('../public/' + bndes, import.meta.url)))
})
