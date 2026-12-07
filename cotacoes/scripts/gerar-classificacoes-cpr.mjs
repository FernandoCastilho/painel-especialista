// Uso: node scripts/gerar-classificacoes-cpr.mjs ncm-oficial.json cnae-oficial.json AAAA-MM-DD
// Entrada: JSON público Classif/Receita e GET /api/v2/cnae/subclasses do IBGE.
// Esta etapa é manual; build e busca no Painel não dependem de serviços externos.
import { readFileSync, writeFileSync } from 'node:fs'
import { lerNcm } from '../src/ncmClassif.js'
import { lerClassificacao } from '../src/cprClassificacoes.js'

const [ncmFile, cnaeFile, consulta] = process.argv.slice(2)
if (!ncmFile || !cnaeFile || !/^\d{4}-\d{2}-\d{2}$/.test(consulta ?? '')) {
  throw Error('Informe os dois JSON públicos e a data de obtenção (AAAA-MM-DD).')
}
const ncm = lerNcm(JSON.parse(readFileSync(ncmFile, 'utf8')))
const cnae = JSON.parse(readFileSync(cnaeFile, 'utf8'))
const tabelas = [
  {
    tipo: 'ncm',
    referencia: ncm.atualizacao,
    obtidaEm: consulta,
    linhas: ncm.itens.map(({ codigo, descricao, contexto }) => [codigo, descricao, ...(contexto ? [contexto] : [])]),
  },
  {
    tipo: 'cnae',
    referencia: 'Subclasses 2.3',
    obtidaEm: consulta,
    linhas: cnae.map(item => [item.id, item.descricao]).sort((a, b) => a[0].localeCompare(b[0])),
  },
]
for (const tabela of tabelas) {
  const conferida = lerClassificacao(tabela, tabela.tipo)
  if (conferida.itens.length !== tabela.linhas.length) throw Error('Linhas incompletas.')
}
if (tabelas[0].linhas.length < 10_000 || tabelas[1].linhas.length !== 1332) throw Error('Quantidade inesperada.')
for (const tabela of tabelas) {
  const { linhas, ...metadados } = tabela
  const cabecalho = JSON.stringify(metadados).slice(0, -1)
  const json = cabecalho + ',"linhas":[\n' + linhas.map(linha => JSON.stringify(linha)).join(',\n') + '\n]}\n'
  writeFileSync(new URL('../public/dados-cpr/' + tabela.tipo + '.json', import.meta.url), json)
  process.stdout.write(tabela.tipo + ': ' + tabela.linhas.length + ' códigos\n')
}
