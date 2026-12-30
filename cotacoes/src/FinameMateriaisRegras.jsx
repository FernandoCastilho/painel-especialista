import { FONTES } from './finameMateriais.js'
import { GLOSSARY } from './glossary.js'
import { brl, pct, dmy } from './finameMateriaisTela.js'

export default function FinameMateriaisRegras({ REGRAS, texto, veiculos, giro }) {
  return (
    <>
        <p>Regras do produto conferidas em {dmy(REGRAS.conferidoEm)}. Base de regras: {dmy(REGRAS.conferidoEm)} · Custos: painel BNDES · Fontes em Configurações &gt; Base de dados.</p>
        <ul>
          <li><b>O que financia:</b> {REGRAS.itens}.{REGRAS.foraDoProduto ? ` Fora: ${REGRAS.foraDoProduto}.` : ''} Nacionalização: {REGRAS.nacionalizacao}.</li>
          <li><b>Quem pede:</b> {texto?.quemPede ?? <>empresas de qualquer porte sediadas no país, empresário individual, MEI, produtor rural pessoa física, administração pública, cooperativas, fundações e associações; operação indireta, por agente financeiro credenciado.</>}</li>
          {texto ? <li><b>Limites:</b> {texto.limites}</li> : veiculos
            ? <li><b>Limites:</b> até {REGRAS.participacaoMaxPct}% dos itens. A página do produto (lida em 26/11/2026) não traz teto por operação nem por cliente; confirme com o agente.</li>
            : <li><b>Limites:</b> até {REGRAS.participacaoMaxPct}% dos itens; {brl(REGRAS.tetoCliente12m)} por cliente a cada 12 meses (da homologação); reembolso de notas emitidas até {REGRAS.reembolsoMeses} meses antes do protocolo. Teto de {brl(REGRAS.tetoOperacao)} por operação, pela Circular BNDES 14/2022 (item 6.2.2, com a redação da Circular 64/2023); a página do produto não repete esse teto. Acima dele, a calculadora só avisa; confirme com o agente.</li>}
          {REGRAS.notaReembolso && <li><b>Nota fiscal no reembolso:</b> {REGRAS.notaReembolso}.</li>}
          <li><b>Prazo:</b> {texto?.prazo ?? <>até {REGRAS.prazoMaxMeses} meses, com até {REGRAS.carenciaMaxMeses} de carência ({REGRAS.carenciaMaxTfbMeses} com TFB, TFC ou TFC MPME). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.</>}</li>
          {REGRAS.protocolo && <li><b>Protocolo:</b> {REGRAS.protocolo}</li>}
          {texto ? <li><b>Taxa:</b> {texto.taxa}</li> : veiculos
            ? <li><b>Taxa:</b> custo financeiro + taxa do BNDES ({pct(REGRAS.taxaBndes['mpme-nne'])} MPME N/NE; {pct(REGRAS.taxaBndes.mpme)} MPME nas demais regiões e grandes) + spread da instituição financeira, negociado. Para ônibus e caminhões o BNDES aceita TFB, TFBD, TLP, Taxa LCD, Taxa Fixa Composta ou Taxa Fixa Composta MPME (Selic suspensa pela {REGRAS.selicSuspensa}); esta linha oferece os custos vinculados na sugestão de 23/11/2026 (TFB, TFC, TFC MPME pelo porte, TLP e Taxa LCD), sem a TFBD, que não é operado nesta instituição. TFC e TFB com a taxa do painel (séries gerais C01 a C04 da TFC); TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Página do produto BNDES Finame BK Aquisição e Comercialização, lida em 26/11/2026.</li>
            : <li><b>Taxa:</b> custo financeiro (TFB, TFBD, TLP, Taxa LCD, Taxa Fixa Composta ou Taxa Fixa Composta MPME; Selic suspensa pela {REGRAS.selicSuspensa}) + taxa do BNDES ({pct(REGRAS.taxaBndes['mpme-nne'])} MPME N/NE; {pct(REGRAS.taxaBndes.mpme)} MPME nas demais regiões e grandes) + spread da instituição financeira (a "taxa do agente financeiro" do BNDES), negociado. Todos usam este cronograma: TFC e TFB com a taxa do painel; TLP, Taxa LCD e TFBD com a taxa do painel mais o índice projetado pelo Focus (editável). As telas próprias de TLP exigível e Selic + LCD continuam disponíveis para cronogramas informados à mão.</li>}
          <li><b>IOF:</b> {giro ? 'PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias), cobrado na liberação; sem a alíquota zero de recursos FINAME nesta linha. Alíquota zero só com enquadramento próprio confirmado pela instituição, fora desta simulação.' : 'Premissa de recursos FINAME elegíveis e alíquota zero (art. 8º, IX); confirmar o enquadramento na contratação.'}</li>
          <li><b>Garantias:</b> livre negociação entre o agente e o cliente, observadas as normas do Banco Central; admitida a garantia do FGI (Tradicional ou PEAC) ou do FG BNDES-SEBRAE. Seguro conforme a política do agente.</li>
          <li><b>Conta:</b> taxa composta das três parcelas (capitalizada, padrão do BNDES: o exemplo oficial da página "Taxa de juros" é 1,07 × 1,015 × 1,03 − 1 = 11,86%); juros de cada período por dias corridos entre vencimentos reais (dia 15 ou próximo dia útil, feriados nacionais), em juros compostos sobre os dias do ano civil (365 ou 366); a taxa mensal exibida é só a equivalente de 1/12 do ano. O contrato do agente prevalece: diferenças de dias podem alterar os juros totais mesmo que a soma anual de dias úteis coincida, pois o saldo muda; juros da carência capitalizados dentro do período e pagos no fim dele; a parte dos juros que remunera cada um é apurada em camadas, no mesmo cronograma: custo financeiro = juros só com o custo; BNDES = juros com custo + BNDES menos juros só com o custo; spread da instituição = juros com a taxa completa menos juros com custo + BNDES; SAC mensal apenas em TFC/TFB nesta tela. TLP exigível tem perfil próprio, sem capitalizar IPCA positivo no principal. {giro ? 'Nesta linha o IOF PJ geral é cobrado na liberação e sai do líquido do CET.' : 'Esta tela presume recursos FINAME elegíveis e IOF zero; confirme o enquadramento na contratação.'}</li>
          <li>O que ainda depende de conferência com o agente: {giro ? 'limite, porte elegível, taxa do BNDES vigente e periodicidade padrão dos juros na carência' : 'valor mínimo, periodicidade padrão dos juros na carência e a origem elegível dos recursos FINAME para o IOF zero'}. A conta aqui é estimativa; a proposta do agente prevalece.</li>
        </ul>
        <p className="fm-fontes-titulo">{GLOSSARY.fgi.t}</p>
        <ul>
          <li><b>O que é:</b> {GLOSSARY.fgi.a}</li>
          <li><b>Exemplo:</b> {GLOSSARY.fgi.b}</li>
          <li><b>Na prática:</b> {GLOSSARY.fgi.c}</li>
          <li><b>Para dominar:</b> {GLOSSARY.fgi.d}</li>
        </ul>
        <p className="fm-fontes-titulo">Base legal e onde cada regra foi conferida</p>
        <ul>{FONTES.map((f) => <li key={f.regra}><b>{f.regra}.</b> <a href={f.url} target="_blank" rel="noopener noreferrer">{f.fonte}</a>.</li>)}</ul>
    </>
  )
}
