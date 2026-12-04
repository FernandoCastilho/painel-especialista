import { useId, useState } from 'react'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { entradaValorCpr } from './cprNumeros.js'

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function lerOpcional(valor) {
  if (!valor.trim()) return { ok: true, automatico: true, texto: '' }
  const parsed = parseMoneyInput(valor)
  return parsed.ok ? { ...parsed, texto: entradaValorCpr(valor) } : parsed
}

// Montar uma instância por ajuste (key da linha). O pai valida a ordem das
// datas, a quitação e demais regras. Valores vazios pedem o cálculo automático.
export default function CprFlexEditor({ parcela, indice, onAplicar, onCancelar, erro, ajusteAtual, colSpan = 7, intermediaria = false }) {
  const id = useId()
  const [data, setData] = useState(ajusteAtual?.data ?? parcela.data)
  const [pagamento, setPagamento] = useState(ajusteAtual?.pagamento ?? '')
  const [juros, setJuros] = useState(ajusteAtual?.juros ?? '')
  const total = lerOpcional(pagamento)
  const encargos = lerOpcional(juros)
  const zero = total.ok && !total.automatico && total.value === 0
  const rejeitarZero = zero && !intermediaria
  const pagamentoErro = !total.ok ? 'Pagamento: ' + total.error : rejeitarZero ? 'Só é possível zerar uma parcela intermediária.' : ''
  const jurosErro = !encargos.ok ? 'Juros manuais: ' + encargos.error : ''
  const podeAplicar = Boolean(data) && !pagamentoErro && !jurosErro
  const alerta = pagamentoErro || jurosErro || erro
  const refs = campo => `${id}-${campo}-ajuda${alerta ? ` ${id}-erro` : ''}`

  return <tr className="giro-flex-edit"><td colSpan={colSpan}>
    <div className="giro-flex-form" role="group" aria-label={`Ajuste da parcela ${indice}`}>
      <label>Vencimento da parcela {indice}
        <input type="date" required value={data} onChange={event => setData(event.target.value)} />
      </label>
      <label>Pagamento total (opcional)
        <MoneyInput aria-invalid={Boolean(pagamentoErro)} aria-describedby={refs('pagamento')}
          value={pagamento} onChange={setPagamento} placeholder="Automático" />
      </label>
      <label>Juros manuais (opcional)
        <MoneyInput aria-invalid={Boolean(jurosErro)} aria-describedby={refs('juros')}
          value={juros} onChange={setJuros} placeholder="Automáticos" />
      </label>
      <button type="button" disabled={!podeAplicar} onClick={() => {
        if (podeAplicar) onAplicar({ data, pagamento: total.texto, juros: encargos.texto })
      }}>Aplicar</button>
      <button type="button" className="giro-link" onClick={onCancelar}>Cancelar</button>
    </div>
    <p className="cx-hint" id={`${id}-pagamento-ajuda`}>Pagamento atual: {reais.format(parcela.total)}. Em branco, o pagamento será recalculado.</p>
    <p className="cx-hint" id={`${id}-juros-ajuda`}>Juros atuais: {reais.format(parcela.juros)}. Em branco, os juros serão calculados automaticamente. Digitar R$ 0,00 fixa os juros em zero.</p>
    {zero && intermediaria && <p className="cx-hint" role="status">Com pagamento de R$ 0,00, não há amortização. Os juros não pagos vão para a próxima parcela e não geram novos juros.</p>}
    {alerta && <p className="giro-error" id={`${id}-erro`} role="alert">{alerta}</p>}
  </td></tr>
}
