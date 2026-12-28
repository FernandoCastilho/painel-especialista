/* global $, activeCity, cash, current, days, giroAnnual, giroFacts, giroFeeLabels, giroGrossName, giroPct, giroReport, giroTotalPaid, operation, plan, put, module */
// Segundo pacote (24/12/2026): linhas de resumo, faixa do celular e mensagem
// para o WhatsApp. Tudo é lido do cálculo pronto. Aqui não existe conta nova.
const giroMensagemZap=v=>{
  const s=v.s,f=giroFacts(v),r=f.report,dia=iso=>iso.split('-').reverse().join('/');
  const primeira=r.paid.find(x=>x.payment>0)||r.paid[0],amort=r.firstAmort;
  const cada=r.frequency.toLowerCase().replace(/al$/,'ais'),ajustado=f.manual||v.firstDue||s.earlyEnd;
  const total=giroTotalPaid(s),avista=Math.round((total-s.total)*100)/100;
  const valor=x=>cash(x.payment)+' em '+x.date;
  const linhas=['*Capital de Giro: simulação*',
    giroGrossName(v)+': '+cash(s.gross),
    'Prazo: '+(ajustado?f.actual:f.duration)+(r.graceMonths?' no total, sendo '+r.graceMonths+' de carência'+(r.prior.length?'':', com juros somados ao saldo'):'')];
  const forma=r.bullet?(r.paid.length===1?'principal e juros no final':'juros '+cada+' e principal no final'):'parcelas '+cada+' ('+r.system+')';
  if(r.graceMonths)linhas.push('Pagamento: '+forma);else linhas[2]+=', '+forma;
  if(r.bullet&&r.paid.length===1)linhas.push('Pagamento único: '+valor(amort));
  else if(amort!==primeira){
    linhas.push('Primeiro pagamento, só de juros: '+valor(primeira));
    linhas.push((r.bullet?'Pagamento final: ':'Primeira parcela com amortização: ')+valor(amort));
  }else linhas.push((r.bullet?'Pagamento final: ':'Primeira parcela: ')+valor(primeira));
  const maior=Math.max(amort.payment,primeira.payment);
  if(!r.bullet&&f.highest.payment>maior+.02)linhas.push('Maior parcela: '+valor(f.highest));
  if(!r.bullet&&r.system==='SAC'&&r.paid.at(-1)!==f.highest)linhas.push('Última parcela: '+valor(r.paid.at(-1)));
  linhas.push('Total pago: '+cash(total)+(avista>0?' (inclui '+cash(avista)+' de encargos descontados na liberação)':''),
    'Taxa: '+giroPct(v.rate)+' a.m. | Custo efetivo total (CET): '+giroPct(s.cet,true)+' a.a.',
    'Valor líquido: '+cash(s.net)+', com liberação em '+dia(v.date));
  if(f.manual)linhas.push('Condições com ajustes, sujeitas a validação.');
  linhas.push('Simulação, sem valor de proposta. Crédito sujeito à análise. Valem as condições do contrato.');
  // O R$ não se separa do número quando a linha quebra na conversa.
  return linhas.join('\n').replaceAll('R$ ','R$\u00a0');
};
if(typeof document==='undefined')module.exports={giroMensagemZap};
else(()=>{
  const nomes={fee:'Fee',tariff:'TAC',registry:'Registro',insurance:'Seguro',other:'Outros'};
  const juntar=xs=>xs.filter(Boolean).join(' · ').replaceAll('R$ ','R$\u00a0');
  function condicoes(){
    const texto=id=>$(id).selectedOptions[0]?.textContent;
    const cidade=$('city').value.trim()||'Praça a informar';
    const data=current&&giroReport({...operation,s:current}).firstAmort.date;
    const bullet=operation?.system==='bullet';
    put('condicoesTexto',juntar([!$('termsPanel').hidden&&texto('system'),!$('termsPanel').hidden&&texto('period'),cidade,
      data&&(bullet?'Quitação em ':'1ª amortização em ')+data]));
  }
  function encargos(){
    if(!current){put('encargosTexto','Revise os dados para calcular.');put('encargosAcao',$('advCosts').open?'Fechar':'Editar');return}
    const r=giroReport({...operation,s:current});
    const extras=Object.keys(giroFeeLabels).filter(k=>r.fees[k]>0);
    const parte=(nome,valor,k)=>nome+' '+cash(valor)+' '+r.timing(k).toLowerCase();
    put('encargosTexto',juntar([parte('IOF',current.tax.total,'iof'),...extras.map(k=>parte(nomes[k],r.fees[k],k)),!extras.length&&'sem outros custos']));
    put('encargosAcao',$('advCosts').open?'Fechar':extras.length?'Editar':'Adicionar custo');
  }
  function opcoes(){
    const limites=plan.exceptions?.length||0,ajustes=(days[activeCity]?.length||0)+(plan.excluded?.[activeCity]?.length||0);
    const itens=[plan.findRate&&'Descobrindo a taxa',plan.kind==='net'&&'Partindo do valor líquido',
      $('cap').value.trim()&&'Parcela máxima de R$ '+$('cap').value.trim(),
      limites&&limites+(limites===1?' limite em outro mês':' limites em outros meses'),
      $('base').value!=='dc'&&$('base').selectedOptions[0].textContent,ajustes&&'Feriados ajustados'];
    put('opcoesTexto',juntar(itens)||'Parcela máxima, taxa, líquido e calendário');
  }
  // Com o quadro fechado, o título mostra o que está valendo dentro dele.
  function resumos(){
    const s=current,p=operation,ok=!!s&&!!p,r=ok&&giroReport({...p,s});
    const unidade=plan.rateUnit==='aa'&&!plan.findRate,n=ok&&r.paid.filter(x=>x.payment>0).length;
    put('resumoDados',!ok?'Revise os dados para calcular.':juntar([cash(plan.kind==='net'?s.net:s.gross)+(plan.kind==='net'?' líquidos':''),
      $('totalTerm').textContent,r.graceMonths&&$('graceTerm').textContent+' de carência',
      giroPct(unidade?giroAnnual(p.rate):p.rate)+(unidade?' a.a.':' a.m.')]));
    const resposta=!ok?'':juntar([(p.system==='bullet'?'Quitação ':p.painel&&p.grace?'1ª com amortização ':'1ª parcela ')+cash(s.payment),'CET '+giroPct(s.cet,true)+' a.a.']);
    for(const id of ['resumoResultado','resumoPrazos'])put(id,resposta);
    put('resumoParcelas',!ok?'':juntar([n+(n===1?' pagamento':' pagamentos'),'total pago '+cash(giroTotalPaid(s))]));
  }
  function faixa(){
    put('faixaParcelaNome',$('payLabel').textContent);
    for(const [a,b] of [['faixaParcela','payment'],['faixaTotal','totalPaid27'],['faixaCet','annualCet27']])put(a,$(b).textContent||'—');
    $('faixaResultado').classList.toggle('longa',$('faixaTotal').textContent.length>16);
  }
  function atualizar(){
    if($('payGrace').disabled)$('payBlock').hidden=true;
    condicoes();encargos();opcoes();faixa();resumos();
    put('grossName',plan.kind==='net'?'Valor bruto':'Valor solicitado');
    $('resultadoPDF').disabled=$('resultadoZap').disabled=!current;
  }
  const anterior=window.refreshGiroLayout;
  window.refreshGiroLayout=()=>{anterior();atualizar()};
  $('advCosts').addEventListener('toggle',encargos);
  // Campo com erro não some dentro de uma linha fechada.
  $('condicoes').addEventListener('toggle',e=>{
    const grupo=e.target,ruim=!grupo.open&&grupo.querySelector('[aria-invalid=true]');
    if(ruim){grupo.open=true;ruim.focus()}
  });
  if(document.body.classList.contains('giro-slide'))$('advCosts').open=true;
  else if(window.giroTresColunas())$('advCosts').open=$('composicao').open=true;
  // No celular o quadro Resultado não aparece: os números ficam na faixa e na Comparação.
  $('faixaResultado').onclick=e=>e?.target?.closest?.('#faixaCetArea')?window.giroExplicarCet():window.giroOpenPanel('termsBox');

  const aviso=document.createElement('p');
  aviso.id='resultadoAviso';aviso.setAttribute('role','status');
  document.querySelector('.acoesResultado').append(aviso);
  $('resultadoPDF').onclick=()=>{
    const item=window.getPresentationScenario?.();
    let ok=false;
    try{ok=!!item&&(window.parent!==window&&window.parent.downloadGiroPDF?.(item)||window.downloadGiroPDF(item))}catch{ /* sem download neste navegador */ }
    aviso.textContent=ok?'':'Não foi possível gerar o PDF. Tente novamente.';
  };
  const zap=$('zapGiro'),texto=$('zapTexto');
  $('resultadoZap').onclick=()=>{
    const item=window.getPresentationScenario?.();
    if(!item)return;
    texto.value=giroMensagemZap(item);put('zapStatus','');zap.showModal();
  };
  $('zapFechar').onclick=()=>zap.close();
  $('zapCopiar').onclick=async()=>{
    try{await navigator.clipboard.writeText(texto.value);put('zapStatus','Mensagem copiada.')}
    catch{texto.focus();texto.select();put('zapStatus','Texto selecionado. Use Copiar do aparelho.')}
  };
  window.refreshGiroLayout();
})();
