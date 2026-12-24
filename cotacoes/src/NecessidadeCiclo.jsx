import { useState } from 'react'
import CalculatorHelp from './CalculatorHelp.jsx'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import { diasEmSaldo, necessidadeCiclo, saldoEmDias } from './necessidadeCliente.js'
import { brl, pct } from './CreditMatrix.jsx'
import './NecessidadeCiclo.css'

// Necessidade pelo ciclo (23/12/2026): faturamento → ciclo operacional → fornecedores → descasamento →
// gap já existente → sugestão → gráfico → comparador abaixo, alimentado pelo botão "Usar na demanda".
const INICIAL = {
  faturamento: '60.000.000,00', cmv: '42.000.000,00', receber: '10.000.000,00',
  meses: '12', emSaldo: true, estoque: { texto: '5.250.000,00', emSaldo: true }, fornecedores: { texto: '3.500.000,00', emSaldo: true },
  gap: '1.000.000,00', divida: '12.000.000,00', parcelaAtual: '450.000,00', caixaLivre: '',
  substitui: false,
}
// Campo vazio é null: a conta avisa, em vez de tratar como zero.
const dinheiro = texto => { if (!texto.trim()) return null; const p = parseMoneyInput(texto, { optional: true }); return p.ok ? p.value : null }
const numero = texto => { const n = parseDecimal(texto); return Number.isFinite(n) ? n : null }
const lerPrazo = campo => (campo.emSaldo ? dinheiro : numero)(campo.texto)

function Ajuda({ titulo, itens }) {
  return <CalculatorHelp title={titulo}><ul>{itens.map(item => <li key={item}>{item}</li>)}</ul></CalculatorHelp>
}
function Campo({ id, rotulo, ajuda, children, nota }) {
  return <div className="credit-field nc-campo">
    <span className="nc-rotulo"><label htmlFor={id}>{rotulo}</label><Ajuda titulo={rotulo} itens={ajuda} /></span>
    {children}
    {nota && <small className="nc-nota">{nota}</small>}
  </div>
}

const reais = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const texto = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 4, useGrouping: false })
// Dias calculados: inteiros sem casa, os demais com uma.
const dias = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

// `taxa` e `carencia` são os textos do bloco "Taxa e carência", na demanda do cliente.
export default function NecessidadeCiclo({ taxa, carencia, onUsarNaDemanda }) {
  const [f, setF] = useState(INICIAL)
  const set = (chave, valor) => setF(atual => ({ ...atual, [chave]: valor }))
  // Estoque e fornecedores guardam o que foi digitado e em que unidade. Trocar a unidade só muda a exibição: a conta não arredonda.
  const cmvAnual = dinheiro(f.cmv) * 12 / Number(f.meses)
  const exibido = ({ texto: digitado, emSaldo }) => {
    if (emSaldo === f.emSaldo) return digitado
    const valor = lerPrazo({ texto: digitado, emSaldo })
    if (valor === null || !(cmvAnual > 0)) return ''
    return f.emSaldo ? reais(diasEmSaldo(valor, cmvAnual)) : texto(saldoEmDias(valor, cmvAnual))
  }
  const digitar = (chave, valor) => { if (valor !== exibido(f[chave])) set(chave, { texto: valor, emSaldo: f.emSaldo }) }
  const r = necessidadeCiclo({
    mesesPeriodo: Number(f.meses), faturamento: dinheiro(f.faturamento), cmv: dinheiro(f.cmv), contasReceber: dinheiro(f.receber),
    estoque: lerPrazo(f.estoque), estoqueEmSaldo: f.estoque.emSaldo, fornecedores: lerPrazo(f.fornecedores), fornecedoresEmSaldo: f.fornecedores.emSaldo,
    gap: dinheiro(f.gap), dividaAtual: dinheiro(f.divida), parcelaAtual: dinheiro(f.parcelaAtual),
    caixaLivreMensal: f.caixaLivre.trim() ? (dinheiro(f.caixaLivre) ?? NaN) : null,
    taxaMensalPct: numero(taxa), carenciaMeses: numero(carencia), substitui: f.substitui,
  })
  const totalDias = r.ok ? Math.max(r.cicloOperacionalDias, r.fornecedoresDias, 1) : 1
  const largura = d => `${Math.max(0, Math.min(100, d / totalDias * 100))}%`
  const anual = f.meses === '12'
  const vezes = v => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`

  return <section className="nc" aria-labelledby="nc-title">
    <header className="nc-head">
      <h3 id="nc-title">Necessidade pelo ciclo financeiro</h3>
      <Ajuda titulo="Necessidade pelo ciclo financeiro" itens={[
        'Começa pelos valores do balanço: faturamento, CMV, contas a receber, estoque e fornecedores. A tela calcula percentuais, dias e valores.',
        'Os dias de estoque e fornecedores são medidos sobre o CMV; os de recebimento, sobre o faturamento.',
        'O gap de caixa já existente entra como parcela separada, informada, não calculada.',
        'A sugestão alimenta a demanda do comparador abaixo; IOF, tarifas e CET são de cada modalidade, nos motores existentes.',
      ]} />
    </header>
    <p className="nc-exemplo">Valores de exemplo, editáveis. Troque pelos números da empresa.</p>
    <div className="nc-grid">
      <Campo id="nc-meses" rotulo="Período do balanço" nota={!anual && 'Supõe o mesmo ritmo nos outros meses.'} ajuda={['Quantos meses de venda e de CMV estão no balanço ou balancete.', 'Com menos de 12 meses, a tela leva faturamento e CMV para um ano: valor ÷ meses × 12.', 'Em negócio sazonal, prefira os últimos 12 meses fechados: a conta supõe o mesmo ritmo no resto do ano.', 'Contas a receber, estoque e fornecedores são saldos da data do balanço e não mudam.']}>
        <select id="nc-meses" value={f.meses} onChange={e => set('meses', e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => 12 - i).map(m => <option key={m} value={m}>{m === 12 ? '12 meses (ano fechado)' : m === 1 ? '1 mês' : `${m} meses`}</option>)}
        </select></Campo>
      <Campo id="nc-faturamento" rotulo={anual ? 'Faturamento anual' : 'Faturamento do período'} nota={!anual && r.ok && `${brl(r.faturamentoAnual)} em 12 meses`} ajuda={['Receita da empresa no período escolhido.', 'Faturamento médio mensal = faturamento de 12 meses ÷ 12.', 'É a base dos dias de recebimento e da leitura frente ao faturamento.']}>
        <MoneyInput id="nc-faturamento" value={f.faturamento} onChange={v => set('faturamento', v)} /></Campo>
      <Campo id="nc-cmv" rotulo={anual ? 'CMV do ano' : 'CMV do período'} nota={r.ok && `${pct(r.cmvPct)} do faturamento${anual ? '' : ` · ${brl(r.cmvAnual)} em 12 meses`}`} ajuda={['Custo da mercadoria vendida, como está no demonstrativo de resultado (DRE) que acompanha o balanço. Na indústria, custo dos produtos vendidos (CPV).', 'Digite sem o sinal de menos e do mesmo período do faturamento.', 'A tela calcula o percentual (CMV ÷ faturamento) e usa o CMV como base dos dias de estoque e fornecedores.']}>
        <MoneyInput id="nc-cmv" value={f.cmv} onChange={v => set('cmv', v)} /></Campo>
      <Campo id="nc-receber" rotulo="Contas a receber" nota={r.ok && `${dias(r.recebimentoDias)} dias de recebimento`} ajuda={['Saldo que os clientes ainda devem à empresa hoje, pelas vendas a prazo.', 'A tela calcula os dias: contas a receber ÷ faturamento anual × 360, sobre a venda total.', 'O saldo já é o caixa preso; o prazo não é contado de novo.', 'Duplicatas já descontadas ficam fora: esse caixa já entrou.']}>
        <MoneyInput id="nc-receber" value={f.receber} onChange={v => set('receber', v)} /></Campo>
      <Campo id="nc-unidade" rotulo="Estoque e fornecedores em" ajuda={['Em reais: os saldos do balanço; a tela calcula os dias.', 'Em dias: quando a empresa informa os prazos médios; a tela calcula os valores.', 'Ao trocar, o valor equivalente aparece no campo; a conta segue pelo que foi digitado.']}>
        <select id="nc-unidade" value={f.emSaldo ? 'reais' : 'dias'} onChange={e => set('emSaldo', e.target.value === 'reais')}>
          <option value="reais">Reais (saldo do balanço)</option><option value="dias">Dias</option>
        </select></Campo>
      <Campo id="nc-estoque" rotulo={f.emSaldo ? 'Estoque' : 'Estoque (dias)'} nota={r.ok && (f.emSaldo ? `${dias(r.estoqueDias)} dias de estoque` : brl(r.estoqueValor))} ajuda={['Mercadoria parada até vender.', 'Dias = saldo ÷ CMV de 12 meses × 360.', 'Valor preso = CMV de 12 meses ÷ 360 × dias.']}>
        {f.emSaldo ? <MoneyInput id="nc-estoque" value={exibido(f.estoque)} onChange={v => digitar('estoque', v)} />
          : <input id="nc-estoque" inputMode="decimal" value={exibido(f.estoque)} onChange={e => digitar('estoque', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => digitar('estoque', v), { casas: 'livre' })} />}</Campo>
      <Campo id="nc-fornecedores" rotulo={f.emSaldo ? 'Fornecedores' : 'Fornecedores (dias)'} nota={r.ok && (f.emSaldo ? `${dias(r.fornecedoresDias)} dias para pagar` : brl(r.fornecedoresValor))} ajuda={['O que a empresa ainda deve aos fornecedores pelas compras a prazo.', 'Dias = saldo ÷ CMV de 12 meses × 360.', 'Valor financiado pelo fornecedor = CMV de 12 meses ÷ 360 × dias.', 'Descasamento em dias = estoque + recebimento − fornecedores.']}>
        {f.emSaldo ? <MoneyInput id="nc-fornecedores" value={exibido(f.fornecedores)} onChange={v => digitar('fornecedores', v)} />
          : <input id="nc-fornecedores" inputMode="decimal" value={exibido(f.fornecedores)} onChange={e => digitar('fornecedores', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => digitar('fornecedores', v), { casas: 'livre' })} />}</Campo>
      <Campo id="nc-gap" rotulo="Gap de caixa já existente" ajuda={['Buraco de caixa já previsto, informado por você, não calculado aqui.', 'Entra adicional ao ciclo, em parcela separada e visível.', 'Necessidade total = necessidade do ciclo + gap, nunca abaixo de zero.']}>
        <MoneyInput id="nc-gap" value={f.gap} onChange={v => set('gap', v)} /></Campo>
      <Campo id="nc-divida" rotulo="Dívida total atual" ajuda={['Saldo devedor total da empresa hoje.', 'Representação frente ao faturamento: dívida ÷ faturamento anual.', 'Alavancagem oficial é dívida líquida ÷ EBITDA; aqui é só representação para a conversa.']}>
        <MoneyInput id="nc-divida" value={f.divida} onChange={v => set('divida', v)} /></Campo>
      <Campo id="nc-parcela-atual" rotulo="Parcela mensal atual" ajuda={['Quanto a empresa já paga por mês de parcelas.', 'Depois: parcela atual + parcela estimada, ou só a nova se a operação substitui dívida.']}>
        <MoneyInput id="nc-parcela-atual" value={f.parcelaAtual} onChange={v => set('parcelaAtual', v)} /></Campo>
      <Campo id="nc-caixa-livre" rotulo="Caixa livre mensal (opcional)" ajuda={['Caixa que sobra por mês depois das parcelas atuais, se souber.', 'A condição honesta da sugestão: o caixa livre precisa cobrir a parcela estimada.', 'Sem esse número, a tela não promete que não haverá captação nova.']}>
        <MoneyInput id="nc-caixa-livre" value={f.caixaLivre} onChange={v => set('caixaLivre', v)} /></Campo>
      <label className="credit-check nc-check"><input type="checkbox" checked={f.substitui} onChange={e => set('substitui', e.target.checked)} />
        A operação substitui dívida existente
        <Ajuda titulo="Substitui ou é adicional?" itens={['Adicional: a dívida depois é a atual mais a operação sugerida.', 'Substitui: a operação quita dívida existente até o valor dela; só o excesso aumenta a dívida.', 'Na substituição, a parcela depois é só a da operação nova, na premissa de que a antiga sai.']} /></label>
    </div>

    {!r.ok && <div className="nc-erros" role="alert">{r.erros.map(erro => <p key={erro}>{erro}</p>)}</div>}
    {r.ok && <>
      <div className="nc-resultados">
        <div className="nc-cartao"><span>Descasamento
          <Ajuda titulo="Descasamento" itens={[`Estoque + recebimento − fornecedores = ${dias(r.estoqueDias)} + ${dias(r.recebimentoDias)} − ${dias(r.fornecedoresDias)} = ${dias(r.descasamentoDias)} dias.`, 'Negativo quer dizer folga em dias: o fornecedor espera mais que o ciclo.', 'Dias e reais têm bases diferentes: recebimento sobre a venda, estoque e fornecedores sobre o CMV. Com margem alta, pode haver folga em dias e necessidade em reais; vale o valor em reais.']} /></span>
          <b>{dias(r.descasamentoDias)} dias</b><small>ciclo operacional de {dias(r.cicloOperacionalDias)} dias</small></div>
        <div className="nc-cartao"><span>Necessidade do ciclo
          <Ajuda titulo="Necessidade do ciclo" itens={[`Estoque ${brl(r.estoqueValor)} + contas a receber ${brl(r.recebimentoValor)} − fornecedores ${brl(r.fornecedoresValor)}.`, f.estoque.emSaldo && f.fornecedores.emSaldo ? 'Os três são os saldos informados do balanço.' : 'Estoque e fornecedores: CMV de 12 meses ÷ 360 × dias. Contas a receber: o saldo informado.']} /></span>
          <b>{brl(r.necessidadeCicloValor)}</b><small>estoque + contas a receber − fornecedores</small></div>
        <div className="nc-cartao"><span>Gap já existente
          <Ajuda titulo="Gap já existente" itens={['Valor informado, adicional ao ciclo.', 'Não é calculado pela calculadora.']} /></span>
          <b>{brl(r.gap)}</b><small>informado, parcela separada</small></div>
        <div className="nc-cartao nc-destaque"><span>Necessidade total
          <Ajuda titulo="Necessidade total" itens={[`Ciclo ${brl(r.necessidadeCicloValor)} + gap ${brl(r.gap)} = ${brl(r.necessidadeTotal)}.`, `${vezes(r.vezesFaturamentoMensal)} o faturamento médio mensal de ${brl(r.faturamentoMensal)}.`]} /></span>
          <b>{brl(r.necessidadeTotal)}</b><small>{vezes(r.vezesFaturamentoMensal)} o faturamento mensal</small></div>
        <div className="nc-cartao"><span>Prazo e parcela sugeridos
          <Ajuda titulo="Prazo e parcela sugeridos" itens={[`Prazo de dois giros do descasamento, mínimo de 6 meses: ${r.prazoSugeridoMeses} meses.`, ...(r.parcelaEstimada === null ? [] : [`Parcela Price estimada de ${brl(r.parcelaEstimada)}, ${pct(r.parcelaSobreFaturamentoMensal)} do faturamento mensal, com carência de ${r.carenciaMeses}.`]), 'Usa a taxa estimada e a carência do bloco Taxa e carência, na demanda do cliente.', 'Estimativa sem IOF e tarifas; o comparador abaixo calcula cada modalidade.']} /></span>
          <b>{r.prazoSugeridoMeses} meses{r.parcelaEstimada !== null && <> · {brl(r.parcelaEstimada)}<wbr />/mês</>}</b>
          <small>{r.avisoParcela ?? `parcela Price, ${pct(r.parcelaSobreFaturamentoMensal)} do faturamento mensal`}</small></div>
        <div className="nc-cartao"><span>Caixa livre cobre a parcela?
          <Ajuda titulo="Caixa livre e parcela" itens={['Condição da sugestão: caixa livre mensal maior ou igual à parcela estimada.', 'Sem caixa livre informado, não há promessa de atravessar o ciclo sem captação nova.']} /></span>
          <b>{r.caixaCobreParcela === null ? (r.avisoParcela ? 'Sem parcela' : 'Não informado') : r.caixaCobreParcela ? 'Cobre' : 'Não cobre'}</b>
          <small>{r.caixaCobreParcela === null ? (r.avisoParcela ? 'confira a taxa e a carência na demanda' : 'informe o caixa livre para conferir') : `disponível de ${brl(r.caixaDisponivel)} contra parcela de ${brl(r.parcelaEstimada)}`}</small></div>
      </div>

      <figure className="nc-grafico">
        <figcaption>Ciclo financeiro em dias
          <Ajuda titulo="Gráfico do ciclo" itens={['Barras proporcionais aos dias. Os de recebimento são calculados pelo contas a receber.', 'A faixa âmbar é o descasamento: tempo que a empresa financia depois de pagar o fornecedor.', 'Descasamento negativo vira folga, sem barra âmbar.']} /></figcaption>
        <div className="nc-linha"><span className="nc-nome">Operacional<small>{dias(r.cicloOperacionalDias)}d</small></span>
          <div className="nc-barra"><div className="nc-seg nc-estoque" style={{ width: largura(r.estoqueDias) }}>Estoque {dias(r.estoqueDias)}d</div>
            <div className="nc-seg nc-recebimento" style={{ width: largura(r.recebimentoDias) }}>Recebimento {dias(r.recebimentoDias)}d</div></div></div>
        <div className="nc-linha"><span className="nc-nome">Pagamento<small>{dias(r.fornecedoresDias)}d</small></span>
          <div className="nc-barra">{r.descasamentoDias > 0
            ? <><div className="nc-seg nc-fornecedores" style={{ width: largura(r.fornecedoresDias) }}>Fornecedores {dias(r.fornecedoresDias)}d</div>
              <div className="nc-seg nc-descasamento" style={{ width: largura(r.descasamentoDias) }}>Descasamento {dias(r.descasamentoDias)}d · {brl(r.necessidadeCicloValor)}</div></>
            : <><div className="nc-seg nc-fornecedores" style={{ width: largura(r.cicloOperacionalDias) }}>Fornecedores até o recebimento {dias(r.cicloOperacionalDias)}d</div>
              {r.descasamentoDias < 0 && <div className="nc-seg nc-folga" style={{ width: largura(Math.abs(r.descasamentoDias)) }}>Folga {dias(Math.abs(r.descasamentoDias))}d</div>}</>}</div></div>
      </figure>

      <div className="nc-alavancagem">
        <h4>Endividamento frente ao faturamento, como está e como ficará
          <Ajuda titulo="Alavancagem representada" itens={['Antes: dívida atual ÷ faturamento anual.', r.substitui ? 'Depois, substituindo: dívida atual menos o que a operação quita, mais a operação.' : 'Depois, adicional: dívida atual + operação sugerida.', 'Representação simplificada para a conversa. Alavancagem oficial é dívida líquida ÷ EBITDA.']} /></h4>
        <p>Antes: <b>{vezes(r.alavancagemAntes)}</b> o faturamento anual ({brl(r.dividaAtual)}), parcela de {brl(r.parcelaAtual)}/mês.
          Depois: <b>{vezes(r.alavancagemDepois)}</b> ({brl(r.dividaDepois)}){r.parcelaDepois !== null && `, parcela total de ${brl(r.parcelaDepois)}/mês`}.
          Representação frente ao faturamento; a alavancagem oficial é dívida líquida ÷ EBITDA.{r.substitui && ' Na substituição, a premissa é que a parcela antiga sai inteira.'}</p>
        <div className="nc-barras" aria-hidden="true">
          <div className="nc-barra-alav"><span>Antes</span><i style={{ width: `${r.alavancagemAntes / Math.max(r.alavancagemAntes, r.alavancagemDepois, 0.01) * 100}%` }} /></div>
          <div className="nc-barra-alav depois"><span>Depois</span><i style={{ width: `${r.alavancagemDepois / Math.max(r.alavancagemAntes, r.alavancagemDepois, 0.01) * 100}%` }} /></div>
        </div>
      </div>

      <button type="button" className="nc-usar" disabled={!(r.necessidadeTotal > 0)}
        onClick={() => onUsarNaDemanda({ valor: r.necessidadeTotal, prazoMeses: r.prazoSugeridoMeses })}>
        Usar necessidade e prazo na demanda abaixo
      </button>
    </>}
  </section>
}
