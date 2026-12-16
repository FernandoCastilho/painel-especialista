/* global $ */
(() => {
  const root = document.documentElement, key = 'giro.theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const valid = mode => ['light','dark'].includes(mode) ? mode : 'system';
  let mode = 'dark';
  try { mode = valid(localStorage.getItem(key) || mode); } catch { /* recurso opcional indisponível */ }
  const preview = document.body.classList.contains('framed') && window.parent !== window;
  if (preview) {
    try { mode = valid(parent.document.documentElement.dataset.themeMode || mode); } catch { /* recurso opcional indisponível */ }
  }
  const selector = $('themeMode'), toggle = $('toggleTheme'), prefs = $('viewPrefs');
  const icons = {
    sun:'<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
    moon:'<path d="M21 15a9 9 0 0 1-12-12 9.2 9.2 0 1 0 12 12Z"/>'
  };
  function applyTheme(value) {
    mode = valid(value);
    const dark = mode==='system'?system.matches:mode==='dark';
    root.dataset.themeMode = mode;
    root.dataset.theme = dark?'dark':'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#050505':'#03254a');
    selector.value = mode;
    toggle.title = dark?'Usar modo claro':'Usar modo escuro';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.innerHTML = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round">'+(dark?icons.sun:icons.moon)+'</svg>';
    const child = document.querySelector('#stage iframe');
    if (child) {
      try { child.contentWindow.applyGiroTheme?.(mode); } catch { /* recurso opcional indisponível */ }
    }
  }
  function set(value){
    if (preview && parent.setGiroTheme){parent.setGiroTheme(value);return}
    applyTheme(value);
    try {localStorage.setItem(key,mode)} catch { /* recurso opcional indisponível */ }
  }
  window.applyGiroTheme=applyTheme;
  window.setGiroTheme=set;
  selector.onchange=()=>set(selector.value);
  window.giroToggleTheme=toggle.onclick=()=>set(root.dataset.theme==='dark'?'light':'dark');
  document.addEventListener('click',e=>{
    if(prefs.open && (!prefs.contains(e.target)||e.target.closest('.modes button')))prefs.open=false;
  });
  document.addEventListener('keydown',e=>{
    if(prefs.open&&e.key==='Escape'){prefs.open=false;prefs.querySelector('summary').focus()}
  });
  document.addEventListener('focusin',e=>{if(prefs.open&&!prefs.contains(e.target))prefs.open=false});
  applyTheme(mode);
  system.addEventListener('change',()=>{if(mode==='system')applyTheme(mode)});
  addEventListener('storage',e=>{if(e.key===key||e.key===null)applyTheme(e.newValue||'dark')});
})();
