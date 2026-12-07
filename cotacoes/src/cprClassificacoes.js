const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
// Classif inclui marcação de itálico e índices nas descrições oficiais.
const semMarcacaoClassif = texto => texto.replace(/<\/?(?:i|sub|sup)>/gi, '')
const digitos = texto => texto.replace(/[^0-9]/g, '')
const formatoCnae = numero => numero.replace(/^(\d{4})(\d)(\d{2})$/, '$1-$2/$3')

export function lerClassificacao(pacote, tipo) {
  if (!['ncm', 'cnae'].includes(tipo) || pacote?.tipo !== tipo || typeof pacote.referencia !== 'string' || !pacote.referencia || !Array.isArray(pacote.linhas) || !pacote.linhas.length) {
    throw Error('Tabela de classificação inválida.')
  }
  const numeros = new Set()
  const padrao = tipo === 'ncm' ? /^\d{4}\.\d{2}\.\d{2}$/ : /^\d{7}$/
  const itens = pacote.linhas.map(([codigo, descricao, contexto]) => {
    if (typeof codigo !== 'string' || !padrao.test(codigo) || typeof descricao !== 'string' || !descricao.trim() || (contexto !== undefined && typeof contexto !== 'string')) {
      throw Error('Linha de classificação inválida.')
    }
    const numero = digitos(codigo)
    if (numeros.has(numero)) throw Error('Código de classificação duplicado.')
    numeros.add(numero)
    const descricaoLimpa = tipo === 'ncm' ? semMarcacaoClassif(descricao) : descricao
    const contextoLimpo = tipo === 'ncm' && contexto ? semMarcacaoClassif(contexto) : contexto
    return {
      numero, codigo: tipo === 'cnae' ? formatoCnae(numero) : codigo, descricao: descricaoLimpa, contexto: contextoLimpo,
      busca: normalizar([contextoLimpo, descricaoLimpa].filter(Boolean).join(' ')),
    }
  })
  return { itens, referencia: pacote.referencia, obtidaEm: pacote.obtidaEm }
}

export function buscarClassificacao(tabela, consulta) {
  const texto = consulta.trim()
  if (!texto) return []
  if (/^[\d.\s/-]+$/.test(texto)) {
    const numero = digitos(texto)
    return numero ? tabela.itens.filter(item => item.numero.startsWith(numero)) : []
  }
  const termos = normalizar(texto).split(/\s+/)
  return tabela.itens.filter(item => termos.every(termo => item.busca.includes(termo)))
}
