// Cenários > Comércio exterior: leitura do comex.json (branch `comex-data`) e contas de exibição.
// Valor ausente fica null e aparece como "—"; nunca vira zero.

// O arquivo fica na branch `comex-data`, ao lado da `data` das cotações (mesmo padrão do swap-bcb).
export const comexUrl = (base) => base ? base.replace(/\/data\/?$/, '/comex-data').replace(/\/$/, '') + '/comex.json' : null

export function validarComex(data) {
  if (data?.schemaVersion !== 1 || !Array.isArray(data.produtos) || !data.produtos.length || !Array.isArray(data.nomes) || !/^\d{4}-\d{2}$/.test(data.period?.from ?? '') || !/^\d{4}-\d{2}$/.test(data.period?.to ?? '')) throw new Error('Formato inválido')
  return data
}

// Frete por kg (US$/kg) = frete ÷ peso líquido; frete % FOB = frete ÷ valor FOB × 100.
export const fretePorKg = (frete, kg) => frete == null || kg == null || !(kg > 0) ? null : frete / kg
export const fretePctFob = (frete, fob) => frete == null || fob == null || !(fob > 0) ? null : frete / fob * 100

export const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
const casa = (texto, busca) => { const termos = normalizar(busca).split(/\s+/).filter(Boolean), alvo = normalizar(texto); return termos.every((t) => alvo.includes(t)) }

export const filtrarProdutos = (produtos, busca) => produtos.filter((p) => casa(`${p.sh4} ${p.nome}`, busca))

// Linhas de um fluxo ('imp' ou 'exp') por 'urf' ou 'pais', já com as contas de frete, filtradas pelo nome do local.
export function linhasComex(produto, fluxo, dim, nomes, busca = '') {
  return (produto?.[fluxo]?.[dim] ?? []).map(([i, fob, kg, frete = null]) => ({ nome: nomes[i] ?? '—', fob, kg, frete, freteKg: fretePorKg(frete, kg), fretePct: fretePctFob(frete, fob) }))
    .filter((l) => casa(l.nome, busca))
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const mesAno = (p) => `${MESES[Number(p.slice(5, 7)) - 1]}/${p.slice(0, 4)}`
export const periodoTexto = ({ from, to }) => from === to ? mesAno(to) : `${MESES[Number(from.slice(5, 7)) - 1]} a ${mesAno(to)}`
export const dataBr = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? d.split('-').reverse().join('/') : 'não informada'

const num = (v, casas) => v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
export const fmtMilhoes = (v) => num(v == null ? null : v / 1e6, 2) // US$ milhões
export const fmtMilT = (kg) => num(kg == null ? null : kg / 1e6, 2) // mil toneladas
export const fmtUsdKg = (v) => num(v, 3)
export const fmtPct = (v) => v == null ? '—' : `${num(v, 2)}%`
