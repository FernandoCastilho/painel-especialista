/* global $, current, giroAnnual, giroPct, module, operation */
// Explicação do custo efetivo total. O exemplo vem do fluxo já calculado: cada
// parcela trazida a valor de hoje pelo CET da tela, até fechar o valor líquido.
const giroCetExemplo=(s,termo)=>{
  const num=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),brl=n=>'R$\u00a0'+num(n);
  const cents=n=>Math.round(n*100),pagas=s.rows.filter(r=>r.payment>0);
  const hoje=r=>r.payment/Math.pow(1+s.cet/100,r.years);
  const vistas=pagas.length<=4?pagas:[...pagas.slice(0,2),pagas.at(-1)];
  const linhas=vistas.map(r=>({nome:(pagas.indexOf(r)+1)+'ª · '+r.date,paga:cents(r.payment),hoje:cents(hoje(r))}));
  const falta=(lista,campo)=>lista.reduce((v,x)=>v-x[campo],0);
  if(vistas.length<pagas.length){
    // O restante fecha no centavo com a soma das parcelas e com o valor líquido.
    linhas.splice(2,0,{nome:'Outras '+(pagas.length-3),paga:cents(s.total)+falta(linhas,'paga'),hoje:cents(s.net)+falta(linhas,'hoje')});
  }else linhas.at(-1).hoje=cents(s.net)+falta(linhas.slice(0,-1),'hoje'); // o último arredondamento fica na última parcela
  const soma=linhas.reduce((v,x)=>v+x.hoje,0);
  return {termo,linhas:linhas.map(x=>[x.nome,num(x.paga/100),num(x.hoje/100)]),total:['Soma',num(s.total),num(soma/100)],
    liquido:brl(s.net),residuo:soma-cents(s.net)};
};
// A cotação aberta, se estiver na lista mostrada. Senão, a primeira da lista.
const giroCotacaoDoCet=(lista,s,op)=>lista.find(x=>x.s&&s&&x.term===op?.term&&x.rate===op?.rate&&x.s.net===s.net&&x.s.total===s.total)||lista[0];
if(typeof document==='undefined')module.exports={giroCetExemplo,giroCotacaoDoCet};
else(()=>{
  'use strict';
  const janela=$('ajudaCet'),ROTULO='O que é e como se calcula o CET';
  const celula=(tag,texto,escopo)=>{const c=document.createElement(tag);if(escopo)c.scope=escopo;c.textContent=texto;return c};
  const linha=([nome,...valores])=>{const r=document.createElement('tr');r.append(celula('th',nome,'row'),...valores.map(v=>celula('td',v)));return r};
  window.giroBotaoCet=()=>{
    const b=document.createElement('button');
    b.type='button';b.className='ajudaPick';b.dataset.ajuda='cet';b.title=ROTULO;
    b.setAttribute('aria-label',ROTULO);b.setAttribute('aria-haspopup','dialog');
    return b;
  };
  // Sem outra cotação informada, vale a simulação aberta.
  window.giroExplicarCet=dados=>{
    const s=dados?.s||current,rate=dados?.rate??operation?.rate,prazo=dados?.prazo??operation?.term;
    const pronto=!!s&&Number.isFinite(rate);
    $('cetSimulacao').hidden=!pronto;
    if(pronto){
      const x=giroCetExemplo(s,prazo);
      $('cetQuadro').textContent=(dados?.nome||'Nesta simulação')+': '+prazo+(prazo===1?' mês':' meses')+' a '+giroPct(rate)+' ao mês';
      $('cetTaxas').textContent='Os juros são de '+giroPct(giroAnnual(rate))+' ao ano. O CET é de '+giroPct(s.cet,true)+' ao ano, ou '+giroPct(s.monthly,true)+' ao mês.';
      $('cetLinhas').replaceChildren(...x.linhas.map(linha));
      $('cetSoma').replaceChildren(linha(x.total));
      const aVista=Math.round((s.gross-s.net)*100)>0;
      $('cetFecha').textContent='As parcelas, em valor de hoje, somam '+x.liquido+'. É o mesmo valor líquido que o cliente recebe. Por isso o CET é de '+giroPct(s.cet,true)+' ao ano.'+(aVista?' O IOF e os custos pagos na liberação já saíram do valor líquido.':'');
    }
    if(!janela.open)janela.showModal();
    janela.scrollTop=0;
  };
  $('ajudaCetFechar').onclick=()=>janela.close();
  // Enquanto há texto abaixo, o rodapé do quadro mostra uma seta; no fim da leitura, ela some.
  for(const quadro of [janela,$('ajudaPrazo')]){
    const conferir=()=>quadro.classList.toggle('temMais',quadro.scrollHeight-quadro.clientHeight-quadro.scrollTop>8);
    quadro.addEventListener('scroll',conferir,{passive:true});
    quadro.addEventListener('toggle',conferir,true); // "Ver a fórmula" aberta ou fechada
    new ResizeObserver(conferir).observe(quadro); // ao abrir e ao girar a tela
  }
  let mostrados=[];
  $('presentGiro').addEventListener('giro:apresentar',e=>{mostrados=e.detail||[]});
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('.ajudaPick[data-ajuda=cet]');
    if(!b||b.closest('#gradePrazos,#termFlowPreview'))return;
    // Na apresentação, cada cartão explica a própria proposta. Nas tabelas, vale a
    // simulação aberta quando está nelas; se não está, a primeira coluna.
    const slide=b.closest('#presentGiro'),cartao=slide&&b.closest('.prCard');
    const lista=slide?mostrados:b.closest('#executiveView')?window.giroPickedScenarios?.()||[]:[];
    const x=cartao?lista[[...cartao.parentElement.children].indexOf(cartao)]:giroCotacaoDoCet(lista,current,operation);
    window.giroExplicarCet(x?.s?{s:x.s,rate:x.rate,prazo:x.term,nome:lista.length>1&&!x.prazo?x.name:''}:undefined);
  });
  const texto=$('cet').previousElementSibling;
  texto?.append(window.giroBotaoCet());
  $('flowCost').after(window.giroBotaoCet());
})();
