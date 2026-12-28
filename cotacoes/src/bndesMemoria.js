// Lembrar a simulação do BNDES entre visitas (Fernando, 27/12/2026), com as regras do Capital de Giro.
// A aba guarda a própria cópia, e assim duas abas abertas não se misturam. A cópia do aparelho traz a
// última simulação e só é lida quando a aba começa vazia. Nada sai do navegador.
import { cgToday } from './contaGarantida.js'
import { FINAME_CENARIOS_KEY, BNDES_GIRO_CENARIOS_KEY, chaveCenariosDoProduto } from './finameCenarios.js'
import { TLP_CENARIOS_KEY, LCD_CENARIOS_KEY } from './bndesProjecaoCenarios.js'
import { PRACAS_CONTRATO } from './pracaContrato.js'

export const BNDES_VISITA_KEY = 'painel-bndes-visita'
// Até 27/12/2026, valor e taxas ficavam aqui, uma cópia por linha, e a grade sumia com a aba.
const ANTIGA = 'painel-finame-form-'
const abrir = tipo => { try { return globalThis[tipo] ?? null } catch { return null } }
const ler = (onde, chave) => { try { return JSON.parse(onde?.getItem(chave) ?? 'null') } catch { return null } }
const gravar = (onde, chave, dado) => { try { if (!onde) return false; onde.setItem(chave, JSON.stringify(dado)); return true } catch { return false } }
const tirar = (onde, chave) => { try { onde?.removeItem(chave) } catch { /* sem armazenamento */ } }
const tirarAntigas = onde => { try { for (const chave of Object.keys(onde ?? {})) if (chave.startsWith(ANTIGA)) onde.removeItem(chave) } catch { /* sem armazenamento */ } }

const dia = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
const objeto = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null
// No aparelho não entra texto livre, onde poderia ir o nome de um cliente: campo com letras volta vazio.
const numero = v => typeof v === 'string' && !/^[\d.,\s%R$+-]*$/.test(v) ? '' : v
const GRADES = [FINAME_CENARIOS_KEY, BNDES_GIRO_CENARIOS_KEY]
const NUMEROS = ['valorText', 'partText', 'bndesText', 'agenteText', 'tacText', 'fgiText']

// { produto, form, dia, definida }: "dia" é o da última alteração (vazio se ninguém mexeu) e "definida",
// o dia em que a data da liberação foi escrita. As grades ficam nas chaves de cada linha, na aba; a cópia
// do aparelho leva as duas (Finame e BNDES Giro) em "grades" e as devolve à aba que começa vazia.
// O slide de apresentação só usa a simulação da própria aba: não traz números de outra visita.
export function lerVisita({ slide = false } = {}) {
  const aba = abrir('sessionStorage'), aparelho = abrir('localStorage')
  let visita = objeto(ler(aba, BNDES_VISITA_KEY))
  if (!visita && !slide) {
    visita = objeto(ler(aparelho, BNDES_VISITA_KEY))
    for (const chave of GRADES) if (visita?.grades?.[chave] && !ler(aba, chave)) gravar(aba, chave, visita.grades[chave])
    const antiga = visita ? null : objeto(ler(aparelho, `${ANTIGA}materiais`))
    if (antiga) visita = { produto: 'materiais', form: antiga }
  }
  if (!visita) return null
  const form = { ...objeto(visita.form) }
  if (!PRACAS_CONTRATO.some(p => p.id === form.praca)) delete form.praca
  return { produto: typeof visita.produto === 'string' ? visita.produto : '', form, dia: dia(visita.dia), definida: dia(visita.definida) }
}

// Ao voltar em outro dia, a liberação que era a data do dia acompanha o dia. Data escolhida, ou com
// data de formalização informada, fica como estava, e a tela oferece "Usar hoje" se ela já passou.
export function retomarDatas(visita, hoje = cgToday()) {
  const alterada = visita?.dia ?? '', lembrado = alterada === hoje ? '' : alterada
  const data = dia(visita?.form.liberacaoText)
  const segue = data < hoje && data === visita?.definida && !visita.form.formalizacaoText
  if (!data || segue) return { liberacao: hoje, definida: hoje, dia: alterada, lembrado, mudou: segue && !!alterada, guardada: '' }
  return { liberacao: data, definida: visita.definida, dia: alterada, lembrado, mudou: false, guardada: data }
}

// Onde está a última simulação: 'aparelho', 'aba' ou null, quando ainda não há nada para lembrar.
export const ondeEsta = visita => !visita?.dia ? null : ler(abrir('localStorage'), BNDES_VISITA_KEY) ? 'aparelho' : 'aba'

export const guardarNaAba = visita => gravar(abrir('sessionStorage'), BNDES_VISITA_KEY, visita) ? 'aba' : ''

// Devolve onde ficou: 'aparelho', 'aba' ou '' (só na memória da tela).
export function guardarVisita(visita) {
  const naAba = guardarNaAba(visita), aba = abrir('sessionStorage'), aparelho = abrir('localStorage')
  // A grade da linha em uso é a desta aba; a da outra linha pode ter mudado em outra aba e fica como está no aparelho.
  const form = { ...visita.form }, grades = { ...objeto(objeto(ler(aparelho, BNDES_VISITA_KEY))?.grades) }, emUso = chaveCenariosDoProduto(visita.produto)
  for (const chave of NUMEROS) form[chave] = numero(form[chave])
  for (const chave of GRADES) {
    if (chave !== emUso && grades[chave]) continue
    const grade = ler(aba, chave)
    if (Array.isArray(grade?.cenarios)) grades[chave] = { ...grade, cenarios: grade.cenarios.map(c => ({ ...c, taxaManual: numero(c.taxaManual) })) }
  }
  const noAparelho = gravar(aparelho, BNDES_VISITA_KEY, { ...visita, form, grades })
  // Sem espaço para a versão nova, a antiga não pode voltar como se fosse a última.
  if (!noAparelho) tirar(aparelho, BNDES_VISITA_KEY)
  tirarAntigas(aparelho)
  return noAparelho ? 'aparelho' : naAba
}

// Nova visita: apaga a simulação de todas as linhas do BNDES, na aba e no aparelho.
export function apagarVisita() {
  const aba = abrir('sessionStorage'), aparelho = abrir('localStorage')
  for (const chave of [BNDES_VISITA_KEY, ...GRADES, TLP_CENARIOS_KEY, LCD_CENARIOS_KEY]) tirar(aba, chave)
  tirar(aparelho, BNDES_VISITA_KEY)
  tirarAntigas(aparelho)
}
