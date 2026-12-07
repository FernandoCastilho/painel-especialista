// Interface pt-BR: desagrupa sem converter a Number ou arredondar antes do motor.
const comMilhar = /^-?[1-9]\d{0,2}(?:\.\d{3})+,\d+$/
const milharInteiro = /^[1-9]\d{0,2}(?:\.\d{3})+$/
export function entradaCpr(valor) {
  const texto = String(valor ?? '').trim()
  return comMilhar.test(texto) ? texto.replaceAll('.', '') : texto
}
export function entradaValorCpr(valor) {
  const texto = entradaCpr(valor)
  return milharInteiro.test(texto) ? texto.replaceAll('.', '') : texto
}
export function formatarDecimalCpr(valor) {
  const texto = entradaCpr(valor)
  if (!/^-?\d{1,6}(?:[.,]\d{1,8})?$/.test(texto)) return valor
  const [inteiro, decimais = ''] = texto.replace('.', ',').split(',')
  return inteiro.replace(/^(-?)0+(?=\d)/, '$1').replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + decimais.padEnd(2, '0')
}
