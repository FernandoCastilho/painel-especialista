import { useState } from 'react'
import CalculatorHelp from './CalculatorHelp.jsx'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import { necessidadeCiclo } from './necessidadeCliente.js'
import { brl, pct } from './CreditMatrix.jsx'
import './NecessidadeCiclo.css'

// Necessidade pelo ciclo (23/12/2026): faturamento → ciclo operacional → fornecedores → descasamento →
// gap já existente → sugestão → gráfico → comparador abaixo, alimentado pelo botão "Usar na demanda".
const INICIAL = {
  faturamento: '60.000.000,00', cmv: '70', prazo: '100', estoque: '45', recebimento: '60', fornecedores: '30',
  gap: '1.000.000,00', divida: '12.000.000,00', parcelaAtual: '450.000,00', caixaLivre: '',
  taxa: '1,50', carencia: '0', substitui: false,
}
const dinheiro = texto => { const p = parseMoneyInput(texto, { optional: true }); return p.ok ? p.value : null }
const numero = texto => { const n = parseDecimal(texto); return Number.isFinite(n) ? n : null }

function Ajuda({ titulo, itens }) {
  return <CalculatorHelp title={titulo}><ul>{itens.map(item => <li key={item}>{item}</li>)}</ul></CalculatorHelp>
}
function Campo({ id, rotulo, ajuda, children, erro }) {
  return <div className="credit-field nc-campo">
    <span className="nc-rotulo"><label htmlFor={id}>{rotulo}</label><Ajuda titulo={rotulo} itens={ajuda} /></span>
    {children}
    {erro && <small className="nc-erro" role="alert">{erro}</small>}
  </div>
}

export default function NecessidadeCiclo({ onUsarNaDemanda }) {
  const [f, setF] = useState(INICIAL)
  const set = (chave, valor) => setF(atual => ({ ...atual, [chave]: valor }))
  const r = necessidadeCiclo({
    faturamentoAnual: dinheiro(f.faturamento), cmvPct: numero(f.cmv), prazoPct: numero(f.prazo),
    estoqueDias: numero(f.estoque), recebimentoDias: numero(f.recebimento), fornecedoresDias: numero(f.fornecedores),
    gap: dinheiro(f.gap), dividaAtual: dinheiro(f.divida), parcelaAtual: dinheiro(f.parcelaAtual),
    caixaLivreMensal: f.caixaLivre.trim() ? (dinheiro(f.caixaLivre) ?? NaN) : null,
    taxaMensalPct: numero(f.taxa), carenciaMeses: numero(f.carencia), substitui: f.substitui,
  })
  const totalDias = r.ok ? Math.max(r.cicloOperacionalDias, numero(f.fornecedores) || 0, 1) : 1
  const largura = dias => `${Math.max(0, Math.min(100, dias / totalDias * 100))}%`
  const vezes = v => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`

  return <section className="nc" aria-labelledby="nc-title">
    <header className="nc-head">
      <h3 id="nc-title">Necessidade pelo ciclo financeiro</h3>
      <Ajuda titulo="Necessidade pelo ciclo financeiro" itens={[
        'Começa pelo faturamento anual e pelos prazos de estoque, recebimento e fornecedores.',
        'Bases separadas: estoque e fornecedores sobre o CMV/compras; recebimento sobre as vendas a prazo.',
        'O gap de caixa já existente entra como parcela separada, informada, não calculada.',
        'A sugestão alimenta a demanda do comparador abaixo; IOF, tarifas e CET são de cada modalidade, nos motores existentes.',
      ]} />
    </header>
    <p className="nc-exemplo">Valores de exemplo, editáveis. Troque pelos números da empresa.</p>
    <div className="nc-grid">
      <Campo id="nc-faturamento" rotulo="Faturamento anual" ajuda={['Receita de 12 meses da empresa.', 'Faturamento médio mensal = faturamento anual ÷ 12.', 'É a base do recebimento a prazo e da leitura frente ao faturamento.']}>
        <MoneyInput id="nc-faturamento" value={f.faturamento} onChange={v => set('faturamento', v)} /></Campo>
      <Campo id="nc-cmv" rotulo="CMV/compras (% do faturamento)" ajuda={['Custo da mercadoria e compras do ano, como percentual do faturamento.', 'Base do estoque e dos fornecedores: CMV anual ÷ 360 × dias.', 'Sem o número exato, estime pela margem e declare a premissa na conversa.']}>
        <input id="nc-cmv" inputMode="decimal" value={f.cmv} onChange={e => set('cmv', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => set('cmv', v))} /></Campo>
      <Campo id="nc-prazo" rotulo="Vendas a prazo (% do faturamento)" ajuda={['Parte do faturamento que não entra à vista.', 'Base do recebimento: vendas a prazo do ano ÷ 360 × dias de recebimento.', 'Venda à vista não prende caixa no recebível.']}>
        <input id="nc-prazo" inputMode="decimal" value={f.prazo} onChange={e => set('prazo', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => set('prazo', v))} /></Campo>
      <Campo id="nc-estoque" rotulo="Estoque (dias)" ajuda={['Dias que a mercadoria fica parada até vender.', 'Valor preso = CMV anual ÷ 360 × dias de estoque.']}>
        <input id="nc-estoque" inputMode="numeric" value={f.estoque} onChange={e => set('estoque', e.target.value)} /></Campo>
      <Campo id="nc-recebimento" rotulo="Recebimento (dias)" ajuda={['Dias entre vender e o dinheiro entrar.', 'Valor preso = vendas a prazo do ano ÷ 360 × dias de recebimento.']}>
        <input id="nc-recebimento" inputMode="numeric" value={f.recebimento} onChange={e => set('recebimento', e.target.value)} /></Campo>
      <Campo id="nc-fornecedores" rotulo="Fornecedores (dias)" ajuda={['Dias que a empresa demora para pagar o fornecedor.', 'Valor financiado pelo fornecedor = CMV anual ÷ 360 × dias.', 'Descasamento em dias = estoque + recebimento − fornecedores.']}>
        <input id="nc-fornecedores" inputMode="numeric" value={f.fornecedores} onChange={e => set('fornecedores', e.target.value)} /></Campo>
      <Campo id="nc-gap" rotulo="Gap de caixa já existente" ajuda={['Buraco de caixa já previsto, informado por você, não calculado aqui.', 'Entra adicional ao ciclo, em parcela separada e visível.', 'Necessidade total = necessidade do ciclo + gap, nunca abaixo de zero.']}>
        <MoneyInput id="nc-gap" value={f.gap} onChange={v => set('gap', v)} /></Campo>
      <Campo id="nc-divida" rotulo="Dívida total atual" ajuda={['Saldo devedor total da empresa hoje.', 'Representação frente ao faturamento: dívida ÷ faturamento anual.', 'Alavancagem oficial é dívida líquida ÷ EBITDA; aqui é só representação para a conversa.']}>
        <MoneyInput id="nc-divida" value={f.divida} onChange={v => set('divida', v)} /></Campo>
      <Campo id="nc-parcela-atual" rotulo="Parcela mensal atual" ajuda={['Quanto a empresa já paga por mês de parcelas.', 'Depois: parcela atual + parcela estimada, ou só a nova se a operação substitui dívida.']}>
        <MoneyInput id="nc-parcela-atual" value={f.parcelaAtual} onChange={v => set('parcelaAtual', v)} /></Campo>
      <Campo id="nc-caixa-livre" rotulo="Caixa livre mensal (opcional)" ajuda={['Caixa que sobra por mês depois das parcelas atuais, se souber.', 'A condição honesta da sugestão: o caixa livre precisa cobrir a parcela estimada.', 'Sem esse número, a tela não promete que não haverá captação nova.']}>
        <MoneyInput id="nc-caixa-livre" value={f.caixaLivre} onChange={v => set('caixaLivre', v)} /></Campo>
      <Campo id="nc-taxa" rotulo="Taxa estimada (% ao mês)" ajuda={['Só para estimar a parcela da sugestão, tabela Price.', 'IOF, tarifas e CET de verdade saem no comparador abaixo, por modalidade.']}>
        <input id="nc-taxa" inputMode="decimal" value={f.taxa} onChange={e => set('taxa', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => set('taxa', v))} /></Campo>
      <Campo id="nc-carencia" rotulo="Carência sugerida (meses)" ajuda={['Meses sem amortizar no começo, editável.', 'Na estimativa, os juros da carência capitalizam e a parcela é recalculada no prazo restante.']}>
        <input id="nc-carencia" inputMode="numeric" value={f.carencia} onChange={e => set('carencia', e.target.value)} /></Campo>
      <label className="credit-check nc-check"><input type="checkbox" checked={f.substitui} onChange={e => set('substitui', e.target.checked)} />
        A operação substitui dívida existente
        <Ajuda titulo="Substitui ou é adicional?" itens={['Adicional: a dívida depois é a atual mais a operação sugerida.', 'Substitui: a operação quita dívida existente até o valor dela; só o excesso aumenta a dívida.', 'Na substituição, a parcela depois é só a da operação nova, na premissa de que a antiga sai.']} /></label>
    </div>

    {!r.ok && <div className="nc-erros" role="alert">{r.erros.map(erro => <p key={erro}>{erro}</p>)}</div>}
    {r.ok && <>
      <div className="nc-resultados">
        <div className="nc-cartao"><span>Descasamento
          <Ajuda titulo="Descasamento" itens={[`Estoque + recebimento − fornecedores = ${numero(f.estoque)} + ${numero(f.recebimento)} − ${numero(f.fornecedores)} = ${r.descasamentoDias} dias.`, 'Negativo quer dizer folga: o fornecedor financia o ciclo inteiro.']} /></span>
          <b>{r.descasamentoDias} dias</b><small>ciclo operacional de {r.cicloOperacionalDias} dias</small></div>
        <div className="nc-cartao"><span>Necessidade do ciclo
          <Ajuda titulo="Necessidade do ciclo" itens={[`Estoque ${brl(r.estoqueValor)} + recebimento ${brl(r.recebimentoValor)} − fornecedores ${brl(r.fornecedoresValor)}.`, 'Cada parcela na sua base: CMV/compras e vendas a prazo, ano de 360 dias.']} /></span>
          <b>{brl(r.necessidadeCicloValor)}</b><small>estoque + recebimento − fornecedores</small></div>
        <div className="nc-cartao"><span>Gap já existente
          <Ajuda titulo="Gap já existente" itens={['Valor informado, adicional ao ciclo.', 'Não é calculado pela calculadora.']} /></span>
          <b>{brl(r.gap)}</b><small>informado, parcela separada</small></div>
        <div className="nc-cartao nc-destaque"><span>Necessidade total
          <Ajuda titulo="Necessidade total" itens={[`Ciclo ${brl(r.necessidadeCicloValor)} + gap ${brl(r.gap)} = ${brl(r.necessidadeTotal)}.`, `${vezes(r.vezesFaturamentoMensal)} o faturamento médio mensal de ${brl(r.faturamentoMensal)}.`]} /></span>
          <b>{brl(r.necessidadeTotal)}</b><small>{vezes(r.vezesFaturamentoMensal)} o faturamento mensal</small></div>
        <div className="nc-cartao"><span>Prazo e parcela sugeridos
          <Ajuda titulo="Prazo e parcela sugeridos" itens={[`Prazo de dois giros do descasamento, mínimo de 6 meses: ${r.prazoSugeridoMeses} meses, carência de ${r.carenciaMeses}.`, `Parcela Price estimada de ${brl(r.parcelaEstimada)}, ${pct(r.parcelaSobreFaturamentoMensal)} do faturamento mensal.`, 'Estimativa sem IOF e tarifas; o comparador abaixo calcula cada modalidade.']} /></span>
          <b>{r.prazoSugeridoMeses} meses · {brl(r.parcelaEstimada)}<wbr />/mês</b>
          <small>{pct(r.parcelaSobreFaturamentoMensal)} do faturamento mensal</small></div>
        <div className="nc-cartao"><span>Caixa livre cobre a parcela?
          <Ajuda titulo="Caixa livre e parcela" itens={['Condição da sugestão: caixa livre mensal maior ou igual à parcela estimada.', 'Sem caixa livre informado, não há promessa de atravessar o ciclo sem captação nova.']} /></span>
          <b>{r.caixaCobreParcela === null ? 'Não informado' : r.caixaCobreParcela ? 'Cobre' : 'Não cobre'}</b>
          <small>{r.caixaCobreParcela === null ? 'informe o caixa livre para conferir' : `disponível de ${brl(r.caixaDisponivel)} contra parcela de ${brl(r.parcelaEstimada)}`}</small></div>
      </div>

      <figure className="nc-grafico">
        <figcaption>Ciclo financeiro em dias
          <Ajuda titulo="Gráfico do ciclo" itens={['Barras proporcionais aos dias digitados.', 'A faixa âmbar é o descasamento: tempo que a empresa financia depois de pagar o fornecedor.', 'Descasamento negativo vira folga, sem barra âmbar.']} /></figcaption>
        <div className="nc-linha"><span className="nc-nome">Operacional<small>{r.cicloOperacionalDias}d</small></span>
          <div className="nc-barra"><div className="nc-seg nc-estoque" style={{ width: largura(numero(f.estoque) || 0) }}>Estoque {numero(f.estoque)}d</div>
            <div className="nc-seg nc-recebimento" style={{ width: largura(numero(f.recebimento) || 0) }}>Recebimento {numero(f.recebimento)}d</div></div></div>
        <div className="nc-linha"><span className="nc-nome">Pagamento<small>{numero(f.fornecedores)}d</small></span>
          <div className="nc-barra">{r.descasamentoDias > 0
            ? <><div className="nc-seg nc-fornecedores" style={{ width: largura(numero(f.fornecedores) || 0) }}>Fornecedores {numero(f.fornecedores)}d</div>
              <div className="nc-seg nc-descasamento" style={{ width: largura(r.descasamentoDias) }}>Descasamento {r.descasamentoDias}d · {brl(r.necessidadeCicloValor)}</div></>
            : <><div className="nc-seg nc-fornecedores" style={{ width: largura(r.cicloOperacionalDias) }}>Fornecedores até o recebimento {r.cicloOperacionalDias}d</div>
              {r.descasamentoDias < 0 && <div className="nc-seg nc-folga" style={{ width: largura(Math.abs(r.descasamentoDias)) }}>Folga {Math.abs(r.descasamentoDias)}d</div>}</>}</div></div>
      </figure>

      <div className="nc-alavancagem">
        <h4>Endividamento frente ao faturamento, como está e como ficará
          <Ajuda titulo="Alavancagem representada" itens={['Antes: dívida atual ÷ faturamento anual.', r.substitui ? 'Depois, substituindo: dívida atual menos o que a operação quita, mais a operação.' : 'Depois, adicional: dívida atual + operação sugerida.', 'Representação simplificada para a conversa. Alavancagem oficial é dívida líquida ÷ EBITDA.']} /></h4>
        <p>Antes: <b>{vezes(r.alavancagemAntes)}</b> o faturamento anual ({brl(r.dividaAtual)}), parcela de {brl(r.parcelaAtual)}/mês.
          Depois: <b>{vezes(r.alavancagemDepois)}</b> ({brl(r.dividaDepois)}), parcela total de {brl(r.parcelaDepois)}/mês.
          Representação frente ao faturamento; a alavancagem oficial é dívida líquida ÷ EBITDA.{r.substitui && ' Na substituição, a premissa é que a parcela antiga sai inteira.'}</p>
        <div className="nc-barras" aria-hidden="true">
          <div className="nc-barra-alav"><span>Antes</span><i style={{ width: `${r.alavancagemAntes / Math.max(r.alavancagemAntes, r.alavancagemDepois, 0.01) * 100}%` }} /></div>
          <div className="nc-barra-alav depois"><span>Depois</span><i style={{ width: `${r.alavancagemDepois / Math.max(r.alavancagemAntes, r.alavancagemDepois, 0.01) * 100}%` }} /></div>
        </div>
      </div>

      <button type="button" className="nc-usar" disabled={!(r.necessidadeTotal > 0)}
        onClick={() => onUsarNaDemanda({ valor: r.necessidadeTotal, prazoMeses: r.prazoSugeridoMeses, carenciaMeses: r.carenciaMeses })}>
        Usar necessidade, prazo e carência na demanda abaixo
      </button>
    </>}
  </section>
}
