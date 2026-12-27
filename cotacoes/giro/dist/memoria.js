// Lembrar a simulação entre visitas (decisão de Fernando, 15/12/2026).
// A aba em uso guarda a própria cópia, e assim duas abas abertas não se misturam.
// A cópia do aparelho só é lida quando a aba começa vazia. Nada sai do navegador.
(()=>{
 'use strict';
 const LIVRO='giro.book.v3',MARCAS='giro.prazos.v2';
 const ANTIGAS=['giro.book.v2','giro.current.v1','giro.scenarios.v1','giro.drafts.v1'];
 const abrir=tipo=>{try{return window[tipo]||null}catch{return null}};
 const aba=abrir('sessionStorage'),aparelho=abrir('localStorage');
 const ler=(onde,chave)=>{try{return JSON.parse(onde?.getItem(chave)||'null')}catch{return null}};
 const gravar=(onde,chave,dado)=>{try{if(!onde)return false;onde.setItem(chave,JSON.stringify(dado));return true}catch{return false}};
 const tirar=(onde,chaves)=>{for(const k of chaves)try{onde?.removeItem(k)}catch{ /* recurso opcional indisponível */ }};
 // O slide de apresentação só usa a simulação da própria aba: não traz números de outra visita.
 const slide=!!document.body?.classList?.contains?.('giro-slide');
 const doAparelho=!slide&&[LIVRO,...ANTIGAS].every(k=>!ler(aba,k))?ler(aparelho,LIVRO):null;
 // No aparelho não entra texto livre, onde poderia ir o nome de um cliente. O nome digitado
 // do cenário vale só na aba, e um campo com letras fora do lugar volta vazio.
 const numero=v=>typeof v==='string'&&!/^[\d.,\s%R$+-]*$/.test(v)?'':v;
 const TEXTOS=['installment','registry','insurancePct','annualDraft','savedGrace'];
 function semTexto(state,cidade){
   if(!state)return state;
   const limpo=structuredClone(state),{plan}=limpo;
   limpo.inputs=limpo.inputs.map((v,i)=>i===7?(cidade(v)?v:''):i===8||i===9?v:numero(v));
   for(const k of TEXTOS)if(plan&&k in plan)plan[k]=numero(plan[k]);
   for(const k of ['amount','term'])if(plan?.paymentOrigin&&k in plan.paymentOrigin)plan.paymentOrigin[k]=numero(plan.paymentOrigin[k]);
   return limpo
 }
 window.giroMemoria={
  hoje:()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()),
  ler:chave=>doAparelho&&chave===LIVRO?doAparelho:ler(aba,chave),
  marcas:()=>(doAparelho?doAparelho.marcas:ler(aba,MARCAS))||[],
  gravar(livro,cidade){
    const naAba=gravar(aba,LIVRO,livro);
    if(naAba)tirar(aba,ANTIGAS);
    const numerado=/^Cenário \d{1,2}$/,usados=new Set(livro.items.map(it=>it.name).filter(n=>numerado.test(n)));
    const nome=atual=>{
      if(numerado.test(atual))return atual;
      let n=1;while(usados.has('Cenário '+n))n++;
      usados.add('Cenário '+n);return 'Cenário '+n
    };
    const copia={...livro,marcas:ler(aba,MARCAS),items:livro.items.map(it=>({...it,name:nome(it.name),
      state:semTexto(it.state,cidade),fallback:semTexto(it.fallback,cidade)}))};
    const noAparelho=gravar(aparelho,LIVRO,copia);
    // Sem espaço para a versão nova, a antiga não pode voltar como se fosse a última.
    if(!noAparelho)tirar(aparelho,[LIVRO]);
    return noAparelho?'aparelho':naAba?'aba':''
  },
  apagar(){tirar(aba,[LIVRO,MARCAS,...ANTIGAS]);tirar(aparelho,[LIVRO])}
 };
})();
