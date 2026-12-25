/* global $, activeEdit */
// Parcelas em tela cheia. É o mesmo quadro, com a mesma edição, ocupando a janela.
(()=>{
  'use strict';
  const quadro=$('flow'),raiz=document.documentElement;
  let ligado=false,parados=[];
  const rotular=()=>{
    for(const b of quadro.querySelectorAll('.flowAmpliar')){
      b.title=ligado?'Voltar ao tamanho normal (Esc)':'Ver parcelas em tela cheia';
      b.setAttribute('aria-label',b.title);
    }
  };
  // No Painel, a calculadora fica dentro de uma moldura. Ela cobre a tela só enquanto está ampliada.
  const moldura=on=>{try{window.frameElement?.toggleAttribute('data-apresentando',on)}catch{ /* aberta fora do Painel */ }};
  function ampliar(on){
    if(on===ligado||on&&!quadro.open)return;
    ligado=on;
    quadro.classList.toggle('ampliado',on);
    raiz.classList.toggle('comAmpliado',on);
    if(on){
      parados=[$('mast'),...quadro.parentElement.children].filter(el=>el&&el!==quadro&&el.tagName!=='DIALOG'&&!el.inert);
      for(const el of parados)el.inert=true;
    }else{for(const el of parados)el.inert=false;parados=[]}
    moldura(on);
    rotular();
    if(!on)quadro.scrollIntoView({block:'start',behavior:'instant'});
  }
  window.giroBotaoAmpliar=()=>{
    const b=document.createElement('button');
    b.type='button';b.className='flowAmpliar';
    b.innerHTML='<svg class="abre" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4H20v5.5M20 4l-6.5 6.5M9.5 20H4v-5.5M4 20l6.5-6.5"></path></svg>'+
      '<svg class="fecha" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 10H14V4.5M14 10l6-6M4.5 14H10v5.5M10 14l-6 6"></path></svg>';
    return b;
  };
  const ferramentas=quadro.querySelector('.editTools');
  ferramentas.insertBefore(window.giroBotaoAmpliar(),ferramentas.querySelector('.flowPDF'));
  rotular();
  // A prévia de outro prazo refaz os próprios botões a cada escolha.
  new MutationObserver(rotular).observe($('termFlowPreview'),{childList:true});
  quadro.addEventListener('click',e=>{
    if(e.target.closest('.flowAmpliar')){ampliar(!ligado);return}
    if(ligado&&e.target.closest('summary.panelHead')){e.preventDefault();ampliar(false)}
  });
  quadro.addEventListener('toggle',()=>{if(!quadro.open)ampliar(false)});
  // O papel não leva a moldura da tela cheia.
  window.addEventListener('beforeprint',()=>ampliar(false));
  // Esc cancela primeiro a edição aberta. Só depois reduz.
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||!ligado||activeEdit||document.querySelector('dialog[open]'))return;
    e.preventDefault();ampliar(false);
  },true);
  for(const nome of ['giroGoHome','giroOpenPanel','resetGiroPanels']){
    const antes=window[nome];
    if(antes)window[nome]=(...args)=>{if(args[0]!=='flow')ampliar(false);return antes(...args)};
  }
})();
