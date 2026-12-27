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
 const doAparelho=[LIVRO,...ANTIGAS].every(k=>!ler(aba,k))?ler(aparelho,LIVRO):null;
 window.giroMemoria={
  hoje:()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()),
  ler:chave=>doAparelho&&chave===LIVRO?doAparelho:ler(aba,chave),
  marcas:()=>(doAparelho?doAparelho.marcas:ler(aba,MARCAS))||[],
  // O nome digitado é o único texto livre, e nele pode ir o nome de um cliente.
  // Por isso ele fica só na aba: na visita seguinte o cenário volta a ser numerado.
  gravar(livro){
    const naAba=gravar(aba,LIVRO,livro);
    if(naAba)tirar(aba,ANTIGAS);
    const numerado=/^Cenário \d+$/,usados=new Set(livro.items.map(it=>it.name).filter(n=>numerado.test(n)));
    const nome=atual=>{
      if(numerado.test(atual))return atual;
      let n=1;while(usados.has('Cenário '+n))n++;
      usados.add('Cenário '+n);return 'Cenário '+n
    };
    const noAparelho=gravar(aparelho,LIVRO,{...livro,items:livro.items.map(it=>({...it,name:nome(it.name)})),marcas:ler(aba,MARCAS)});
    return noAparelho?'aparelho':naAba?'aba':''
  },
  apagar(){tirar(aba,[LIVRO,MARCAS,...ANTIGAS]);tirar(aparelho,[LIVRO])}
 };
})();
