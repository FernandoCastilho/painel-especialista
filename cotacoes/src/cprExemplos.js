// Exemplos fictícios para apresentação. A tela deriva datas e parcelas com
// seus próprios controles. Taxas e valores chegam como texto em pt-BR.
export const CPR_EXEMPLOS = Object.freeze({
  pre: Object.freeze({
    modalidade: 'pre',
    emitente: 'produtor-pf',
    principal: '50.000,00',
    despesas: '150,00',
    prazo: '3',
    carencia: '0',
    praca: 'SOR',
    taxaPreMensal: '1,40',
    spreadMensal: '',
    diAnual: '',
  }),
  'di-periodo': Object.freeze({
    modalidade: 'di-periodo',
    emitente: 'produtor-pj',
    principal: '60.000,00',
    despesas: '180,00',
    prazo: '3',
    carencia: '1',
    praca: 'CPS',
    taxaPreMensal: '',
    spreadMensal: '0,25',
    diAnual: '12,00',
  }),
})

export function obterExemploCpr(id) {
  return Object.hasOwn(CPR_EXEMPLOS, id) ? { ...CPR_EXEMPLOS[id] } : null
}
