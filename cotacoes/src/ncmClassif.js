export const CLASSIF_NCM = 'https://portalunico.siscomex.gov.br/classif/#/nomenclatura/avancada?perfil=publico'
export const CLASSIF_JSON = 'https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json'

const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const digitos = texto => texto.replace(/[^0-9]/g, '')
const campo = (dado, ...chaves) => chaves.map(chave => dado?.[chave]).find(valor => typeof valor === 'string' && valor.trim())?.trim() || ''

export function lerNcm(pacote) {
  const dados = pacote?.Nomenclaturas ?? pacote?.nomenclaturas
  if (!Array.isArray(dados)) throw Error('Formato inesperado da tabela Classif.')
  const niveis = new Map()
  const itens = []
  for (const linha of dados) {
    const codigo = campo(linha, 'Codigo', 'codigo')
    const descricao = campo(linha, 'Descricao', 'descricao')
    if (!/^\d{2}(?:[.\d]*\d)?$/.test(codigo) || !descricao) continue
    const numero = digitos(codigo)
    if (numero.length < 8) {
      niveis.set(numero, descricao)
    } else if (numero.length === 8) {
      const contexto = [2, 4, 5, 6, 7].map(n => niveis.get(numero.slice(0, n))).filter(Boolean)
      itens.push({ codigo, descricao, contexto: contexto.at(-1), numero, busca: normalizar([...contexto, descricao].join(' ')) })
    }
  }
  if (!itens.length) throw Error('A tabela Classif não contém códigos NCM.')
  return { itens, atualizacao: campo(pacote, 'Data_Ultima_Atualizacao_NCM', 'Data_Ultima_Alteracao', 'dataUltimaAlteracao') }
}

export function buscarNcm(tabela, consulta) {
  const texto = consulta.trim()
  if (!texto) return []
  if (/^[\d.\s-]+$/.test(texto)) {
    const numero = digitos(texto)
    return numero ? tabela.itens.filter(item => item.numero.startsWith(numero)) : []
  }
  const termos = normalizar(texto).split(/\s+/)
  return tabela.itens.filter(item => termos.every(termo => item.busca.includes(termo)))
}
