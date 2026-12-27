/* global GiroMath, giroTotalPaid, cash, expanded:writable, flowOverrides, fmt, fmtRate, giroAnnual, giroLayout, giroMeses, giroPct, giroPctCents, giroTempoMedio, plan:writable, readRate, update, useContractRate */
// Os prazos marcados são comparados entre si, sem modificar o cenário em edição.
// Dois ou mais marcados alimentam a Comparação de cenários (scenarios.js).
// Cada prazo é uma coluna, com taxa e periodicidade próprias. No prazo atual os
// dois campos são os do cenário. Nos demais, o ajuste vale só para a coluna.
// A tabela e o resumo leem a mesma simulação, já calculada pelo motor.
(() => {
  const main = [12, 24, 36, 48];
  const LIMITE = 5;
  const withCurrent = (terms, ...outros) => [...new Set([...terms, ...outros])].sort((a,b)=>a-b);
  // Cada coluna tem uma chave. A primeira de cada prazo é o próprio número de
  // meses. Uma segunda coluna do mesmo prazo soma um centésimo: 36, 36.01, 36.02.
  // A do cenário é sempre a inteira. A ordem das colunas segue a das chaves.
  const meses = chave => Math.floor(chave), copiaDe = chave => Math.round((chave % 1) * 100);
  const chaveLivre = (n, usadas) => { let i = 0; while (usadas.includes((n * 100 + i) / 100)) i++; return (n * 100 + i) / 100; };
  const period = chave => meses(chave) + (meses(chave) === 1 ? ' mês' : ' meses');
  const nomeDe = (chave, termos) => period(chave) + (copiaDe(chave) && (!termos || termos.filter(t => meses(t) === meses(chave)).length > 1) ? ' (' + (copiaDe(chave) + 1) + ')' : '');
  const cents = n => Math.round(n * 100);
  const change = (name, before, after, plural=false) => {
    const diff = cents(after) - cents(before);
    if (!diff) return name + (plural ? ' não mudam' : ' não muda');
    const verb = diff < 0 ? (plural ? ' caem ' : ' cai ') : (plural ? ' sobem ' : ' sobe ');
    return name + verb + cash(Math.abs(diff) / 100);
  };
  // O nome dos dois botões fica na dica do mouse e no leitor de tela.
  const icone = colunas => '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="2.5"></rect><path d="'+colunas+'"></path></svg>';
  const AJUDA = 'O que são Prazo médio e Duration';
  const $id = id => document.getElementById(id);
  const button = (id, label) => {
    const el = document.createElement('button');
    el.type = 'button'; el.id = id; el.textContent = label;
    return el;
  };
  let controls, proposal, contextKey, target, toque, ficar = false;
  // Marcas por cenário: trocar de aba não mistura os prazos de um com os de outro.
  // A marca do prazo atual é separada das demais. Assim, digitar outro prazo não
  // apaga nenhuma, mesmo passando por um número que já estava marcado.
  const marcas = new Map();
  let marca = {atual:true, outros:new Set()}, entregues, assinatura;
  // Os ajustes ficam em plan.prazos, junto das condições do cenário: assim entram
  // no Desfazer, na troca de abas, no Restaurar e no que fica guardado na aba.
  // {proprios: {prazo: {rate, period}}, base}. A base guarda as condições das outras
  // colunas quando se muda só a do prazo atual, para elas não mudarem junto.
  let mudandoAtual = false, celulas = [], aoEntrar = null;
  const proprios = () => plan.prazos?.proprios || {};
  function gravar(term, valor) {
    const lista = {...proprios()};
    if (valor && Object.keys(valor).length) lista[term] = valor; else delete lista[term];
    plan.prazos = {...plan.prazos, proprios:lista};
  }
  // As colunas escolhidas na grade também ficam em plan.prazos, para entrar no Desfazer.
  const colunasDe = () => plan.prazos?.colunas || main;
  // Troca a chave de colunas em tudo o que depende dela: lista, ajustes e marcas.
  function trocarChaves(trocas) {
    const nova = chave => trocas.get(Number(chave)) ?? Number(chave), destinos = new Set(trocas.values());
    const p = plan.prazos || {}, antes = colunasDe().join();
    // Uma coluna trazida só pela marca passa a fazer parte da lista ao ser trocada.
    const soMarcadas = [...trocas].filter(([de]) => de !== proposal.term && !colunasDe().includes(de)).map(([, para]) => para);
    plan.prazos = {...p, colunas:withCurrent(colunasDe().map(nova), ...soMarcadas),
      // Um ajuste antigo, de uma coluna que não está mais na tela, não volta na coluna nova.
      proprios:Object.fromEntries(Object.entries(proprios()).filter(([k]) => trocas.has(Number(k)) || !destinos.has(Number(k))).map(([k, v]) => [nova(k), v]))};
    if (p.base) plan.prazos.base = {...p.base, term:nova(p.base.term)};
    trocarMarcas(trocas);
    marca.vistas = plan.prazos.colunas.join();
    trocasFeitas.push({antes, depois:marca.vistas, trocas});
  }
  function trocarMarcas(trocas) {
    const nova = chave => trocas.get(chave) ?? chave;
    marca.outros = new Set([...marca.outros].map(nova));
    if (target != null) target = nova(target);
  }
  // As marcas não fazem parte do Desfazer. Quando ele repõe as colunas, elas acompanham.
  const trocasFeitas = [];
  function acompanharColunas() {
    const agora = colunasDe().join(), vistas = marca.vistas ?? agora;
    marca.vistas = agora;
    if (agora === vistas) return;
    const volta = trocasFeitas.findLast(t => t.depois === vistas && t.antes === agora);
    const ida = trocasFeitas.findLast(t => t.antes === vistas && t.depois === agora);
    if (volta) trocarMarcas(new Map([...volta.trocas].map(([de, para]) => [para, de])));
    else if (ida) trocarMarcas(ida.trocas);
    // Uma segunda coluna do mesmo prazo só existe enquanto estiver na lista.
    for (const t of [...marca.outros]) if (copiaDe(t) && !colunasDe().includes(t)) marca.outros.delete(t);
  }
  const PERIODOS = {0:'Único', 1:'Mensal', 2:'Bimestral', 3:'Trimestral', 4:'Quadrimestral', 6:'Semestral'};
  const GUARDADO = 'giro.prazos.v2';
  const slide = () => !!document.body?.classList?.contains?.('giro-slide');
  function guardar() {
    if (slide()) return;
    try { sessionStorage.setItem(GUARDADO, JSON.stringify([...marcas].map(([id, m]) => [id, m.atual, [...m.outros]]))); }
    catch { /* sem armazenamento neste navegador */ }
  }
  try {
    for (const [id, atual, outros] of window.giroMemoria.marcas()) marcas.set(id, {atual:!!atual, outros:new Set(outros)});
    if (marcas.size) guardar(); // o que veio do aparelho passa a valer nesta aba
  } catch { /* começa sem marcas */ }
  // Na tela, duas cotações do mesmo prazo se distinguem pela taxa.
  const rotulo = chave => proposal ? nomeCotacao(chave, [...proposal.condicoes.keys()]) : nomeDe(chave);
  function marcados() {
    if (!proposal) return [];
    const atual = marca.atual || marca.outros.has(proposal.term);
    const outros = [...marca.outros].filter(t=>t!==proposal.term && proposal.map.has(t)).slice(0, LIMITE-(atual?1:0));
    return (atual ? [proposal.term, ...outros] : outros).sort((a,b)=>a-b);
  }

  function setup() {
    const section = $id('compare'), more = $id('expand');
    const box = $id('gradePrazos');
    const mainButton = button('termMain', '');
    const group = document.createElement('div');
    group.className = 'termSwitch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Prazos exibidos');
    more.before(group); group.append(mainButton, more);
    more.removeAttribute('aria-expanded');
    mainButton.title = 'Ver os prazos principais, de 12 a 48 meses';
    mainButton.innerHTML = icone('M9 4.5v15M15 4.5v15');
    more.innerHTML = icone('M6.6 4.5v15M10.2 4.5v15M13.8 4.5v15M17.4 4.5v15');
    more.title = 'Ver todos os prazos de 12 a 60 meses';
    for (const b of [mainButton, more]) {
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-controls', 'gradePrazos');
      b.onclick = () => {
        if (expanded === (b === more)) return;
        expanded = b === more;
        update();
        const checked = expanded && box.querySelector('thead .termCurrent');
        box.scrollLeft = checked ? Math.max(0, checked.offsetLeft - box.clientWidth / 2) : 0;
      };
    }
    const bar = document.createElement('div');
    bar.id = 'termPreview';
    bar.innerHTML = '<div class="termSummary" role="status" aria-atomic="true"><h3 id="termHeadline"></h3>' +
      '<p id="termImpact"></p><p id="termWarning"></p></div><div class="termActions"></div>';
    const ver = button('termCompare', 'Ver comparação'), apply = button('termApply', 'Aplicar ao cenário atual');
    const limpar = button('termClear', 'Desmarcar'), igualar = button('termReset', 'Igualar taxas e periodicidades');
    box.after(bar);
    section.classList.add('termReady');
    box.onchange = event => {
      const {name, value, checked, dataset} = event.target;
      if (name === 'termChoice') marcar(Number(value), checked);
      if (name === 'termPeriod') ajustar(Number(dataset.prazo), {period:Number(value)});
    };
    box.onclick = event => { 
      const ajuda = event.target.closest?.('.ajudaPick');
      if (ajuda?.dataset?.ajuda === 'cet') window.giroExplicarCet?.(); else if (ajuda) explicar();
    };
    $id('ajudaFechar').onclick = () => $id('ajudaPrazo').close();
    // A conta acompanha a digitação. O campo em uso nunca é redesenhado.
    box.oninput = event => { if (event.target.name === 'termRate') digitar(event.target); };
    box.addEventListener?.('focusin', event => {
      if (event.target.name === 'termMonths') event.target.select();
      if (event.target.name !== 'termRate') return;
      const term = Number(event.target.dataset.prazo);
      aoEntrar = {term, rate:proposal?.condicoes.get(term)?.rate};
      event.target.select();
    });
    box.addEventListener?.('focusout', event => { 
      if (event.target.name === 'termRate') encerrar(event.target);
      if (event.target.name === 'termMonths') trocarMeses(event.target, event.relatedTarget);
    });
    // Trocar os meses refaz a tabela. O toque que tirou o cursor do campo continua valendo.
    box.addEventListener?.('pointerdown', event => { toque = document.activeElement?.name === 'termMonths' ? event.target.closest?.('label')?.querySelector('input[name=termChoice]') : null; }, true);
    box.onkeydown = event => {
      const {name} = event.target;
      if (name !== 'termRate' && name !== 'termMonths') return;
      if (event.key === 'Enter') {
        event.preventDefault(); toque = null;
        // No teclado, o cursor continua no campo dos meses, agora na coluna nova.
        ficar = name === 'termMonths' && !!window.matchMedia?.('(pointer:fine)').matches;
        event.target.blur();
      }
      if (event.key === 'Escape' && name === 'termMonths') { event.preventDefault(); event.target.value = meses(event.target.dataset.prazo); event.target.blur(); }
    };
    const editor = $id('flow').querySelector('.flowBody');
    const preview = $id('termFlowPreview');
    ver.onclick = () => window.giroOpenPanel?.('scenarioDialog');
    apply.onclick = () => accept(false, false);
    limpar.onclick = () => desmarcar();
    igualar.title = 'Usar em todos os prazos a taxa e a periodicidade do prazo atual';
    igualar.onclick = () => {
      const {colunas} = plan.prazos || {};
      if (colunas) plan.prazos = {colunas}; else delete plan.prazos;
      update();
    };
    const aviso = document.createElement('p');
    aviso.id = 'termAviso'; aviso.setAttribute('role', 'status');
    box.after(aviso);
    return {mainButton, more, box, bar, ver, apply, limpar, igualar, aviso, editor, preview};
  }

  // O quadro da explicação traz os prazos principais, o atual e os marcados, com a
  // taxa e a periodicidade de cada coluna. Os marcados ficam em destaque.
  function explicar() {
    if (!proposal) return;
    const escolhidos = marcados(), termos = withCurrent(colunasDe(), proposal.term, ...marca.outros);
    $id('ajudaDestaque').hidden = !escolhidos.length;
    $id('ajudaExemplo').replaceChildren(...termos.map(term => {
      const tempo = proposal.map.get(term)?.tempo, linha = document.createElement('tr');
      if (escolhidos.includes(term)) linha.className = 'ajudaMarcado';
      linha.append(...[rotulo(term), giroMeses(tempo?.medio), giroMeses(tempo?.duration)].map((texto, i) => {
        const celula = document.createElement(i ? 'td' : 'th');
        if (!i) celula.scope = 'row';
        celula.textContent = texto;
        return celula;
      }));
      return linha;
    }));
    $id('ajudaPrazo').showModal();
  }

  // Taxa digitada, na unidade do cenário, para a taxa mensal do motor.
  const mensal = texto => {
    const n = readRate(texto);
    const r = proposal?.anual ? Math.expm1(Math.log1p(n/100)/12)*100 : n;
    return r >= 0 && r <= 20 ? r : NaN;
  };
  const naTela = rate => fmtRate(proposal?.anual ? giroAnnual(rate) : rate);
  const LIMITE_TAXA = () => proposal?.anual ? 'Informe uma taxa anual que equivalha a até 20,00% ao mês.' : 'Informe uma taxa de 0,00% a 20,00% ao mês.';
  const avisar = texto => { if (controls?.aviso) controls.aviso.textContent = texto; };
  const rascunho = (term, on) => { for (const el of controls.box.querySelectorAll('[data-term="'+term+'"]')) el.classList.toggle('termDraft', on); };
  function digitar(input) {
    if (!proposal) return;
    const rate = mensal(input.value), ruim = !Number.isFinite(rate), term = Number(input.dataset.prazo);
    input.setAttribute('aria-invalid', String(ruim)); delete input.dataset.motivo;
    rascunho(term, ruim);
    avisar('');
    if (ruim) return;
    const atual = proposal.map.get(term)?.op.rate;
    ajustar(term, {rate:atual != null && input.value.trim() === naTela(atual) ? atual : rate});
  }
  function encerrar(input) {
    if (!proposal || !input.isConnected) return;
    const term = Number(input.dataset.prazo), ruim = input.getAttribute('aria-invalid') === 'true';
    // Uma taxa inválida não fica no campo, nem o pedaço dela que era válido
    // no meio da digitação: volta a taxa de quando o campo foi tocado.
    if (ruim) {
      rascunho(term, false);
      const limite = input.dataset.motivo ? 'Essa taxa não é compatível com as parcelas editadas.' : LIMITE_TAXA();
      if (aoEntrar?.term === term && aoEntrar.rate != null) ajustar(term, {rate:aoEntrar.rate});
      avisar(limite + ' O prazo de ' + rotulo(term) + ' voltou para ' + naTela(proposal.condicoes.get(term).rate) + '%.');
    }
    input.value = naTela(proposal.condicoes.get(term).rate);
    input.removeAttribute('aria-invalid');
    aoEntrar = null;
  }
  // As condições herdadas são as do cenário, ou as anteriores à mudança da coluna atual.
  const herdadas = p => plan.prazos?.base || p;
  // O pagamento único só existe no Bullet.
  const ritmoValido = (n, p) => n === 0 && p.system !== 'bullet' ? p.period || 1 : n;
  const condicoes = (term, p) => {
    if (term === p.term) return {rate:p.rate, period:p.period ?? 1};
    const h = herdadas(p), b = plan.prazos?.base;
    // A coluna que era a atual guarda a condição com que ficou.
    const a = proprios()[term] || (b?.term === term ? {rate:b.novaTaxa, period:b.novoPeriodo} : null);
    return {rate:a?.rate ?? h.rate, period:p.painel ? ritmoValido(a?.period ?? h.period ?? 1, p) : p.period ?? 1};
  };
  // Uma base só vale enquanto o cenário tiver a condição que a criou. Trocar
  // apenas o prazo não a derruba nem grava nada, para a digitação poder passar
  // por outros prazos no caminho.
  function conferirBase(p) {
    const b = plan.prazos?.base;
    if (!b) return;
    if (mudandoAtual) { plan.prazos = {...plan.prazos, base:{...b, novaTaxa:p.rate, novoPeriodo:p.period}}; return; }
    if (b.novaTaxa !== p.rate || b.novoPeriodo !== p.period) { plan.prazos = {...plan.prazos}; delete plan.prazos.base; }
  }
  function ajustar(term, mudanca) {
    if (!proposal) return;
    const p = proposal.p;
    if (term === p.term) { mudarAtual(mudanca, term); return; }
    const h = herdadas(p), eraAtual = plan.prazos?.base?.term === term;
    const a = {...(eraAtual ? condicoes(term, p) : proprios()[term]), ...mudanca};
    if (!eraAtual) for (const k of ['rate','period']) if (a[k] === h[k]) delete a[k];
    gravar(term, a); update();
  }
  // Muda o cenário pelos próprios campos dele e segura as demais colunas onde estavam.
  function mudarAtual({rate, period:ritmo}, term, campoMeses, trocar) {
    const p = proposal.p, h = herdadas(p), campo = $id('rate');
    const antes = {taxa:campo.value, prazo:$id('months').value, plano:structuredClone(plan)};
    const antiga = proposal.condicoes.get(p.term), emUso = document.activeElement, texto = emUso?.name === 'termRate' ? emUso.value : null, entrada = aoEntrar;
    if (campoMeses != null) $id('months').value = campoMeses;
    const voltar = window.giroGuardarHistorico?.(), parcelas = $id('flow'), abertas = parcelas.open;
    // Trocar só os meses da coluna do cenário não mexe na taxa nem nas demais.
    if (trocar) trocar();
    else {
      const guardada = plan.prazos?.base?.term;
      if (guardada != null && guardada !== p.term) gravar(guardada, condicoes(guardada, p));
      if (term !== p.term && (antiga.rate !== h.rate || antiga.period !== h.period)) gravar(p.term, antiga);
      gravar(term, null);
      plan.prazos.base = {term, rate:h.rate, period:h.period ?? 1};
    }
    if (ritmo != null && ritmo !== p.period) plan.period = ritmo;
    if (rate != null && rate !== p.rate) {
      delete plan.annualDraft; delete plan.exactRate;
      campo.value = fmtRate(rate);
      if (readRate(campo.value) !== rate) plan.exactRate = rate;
    }
    mudandoAtual = true;
    try { update(); } finally { mudandoAtual = false; }
    if (proposal) return;
    // Parcelas editadas podem não fechar com a nova condição. A tabela não some.
    campo.value = antes.taxa; $id('months').value = antes.prazo; plan = antes.plano;
    update();
    voltar?.(); parcelas.open = abertas;
    avisar('Essa mudança não é compatível com os limites ou com as parcelas editadas. O prazo de ' + rotulo(p.term) + ' não foi alterado.');
    // Quem estava digitando continua no mesmo campo, com o que já escreveu.
    const novo = texto != null && controls.box.querySelector('input[name=termRate][data-prazo="'+term+'"]');
    if (!novo) return;
    novo.focus();
    aoEntrar = entrada;
    novo.value = texto; novo.setSelectionRange(texto.length, texto.length);
    novo.setAttribute('aria-invalid', 'true'); novo.dataset.motivo = 'parcelas';
    rascunho(term, true);
  }

  // Os meses são trocados ao sair do campo ou com Enter, nunca a cada dígito.
  function trocarMeses(input, destino) {
    const fica = ficar; ficar = false;
    if (!proposal || !input.isConnected) return;
    const chave = Number(input.dataset.prazo), texto = input.value.trim(), n = /^\d{1,3}$/.test(texto) ? Number(texto) : NaN;
    const p = proposal.p, minimo = chave === p.term ? proposal.offset + 1 : 1, maximo = p.painel ? 600 : 120 + proposal.offset;
    const clique = toque; toque = null;
    if (n === meses(chave)) { input.value = n; return; }
    if (!(n >= minimo && n <= maximo)) {
      input.value = meses(chave);
      avisar('Informe de ' + minimo + ' a ' + maximo + ' meses. O prazo de ' + rotulo(chave) + ' não foi alterado.');
      return;
    }
    // Ao descobrir a taxa, o campo do cenário guarda o número de parcelas, não os meses.
    const passo = p.period || 1, resto = p.system === 'bullet' ? 0 : (n - p.graceMonths) % passo;
    const recusa = chave !== p.term ? '' : p.painel && n <= p.graceMonths ? 'O prazo precisa ser maior que a carência de ' + period(p.graceMonths) + '.' :
      p.painel && resto ? 'Esse prazo não fecha com a periodicidade do cenário (' + PERIODOS[passo].toLowerCase() + ').' : '';
    if (recusa) {
      input.value = meses(chave);
      avisar(recusa + ' O prazo de ' + rotulo(chave) + ' não foi alterado.');
      return;
    }
    const campoDoPrazo = plan.findRate && p.painel ? (n - p.graceMonths) / passo : n - proposal.offset;
    const usadas = withCurrent(colunasDe(), p.term, ...marca.outros), trocas = new Map();
    const guardado = {outros:marca.outros, target, vistas:marca.vistas};
    let nova;
    if (chave === p.term) {
      // A coluna do cenário leva o prazo dele junto e fica com a chave inteira.
      nova = n;
      if (usadas.includes(n)) trocas.set(n, chaveLivre(n, usadas));
    } else nova = chaveLivre(n, usadas.filter(t => t !== chave));
    trocas.set(chave, nova);
    const parada = box => {
      const antiga = Number(destino?.dataset?.prazo ?? destino?.value), t = trocas.get(antiga) ?? antiga;
      return destino?.name && Number.isFinite(t) && box.querySelector(destino.name === 'termChoice' ? 'input[name=termChoice][value="'+t+'"]' :
        (destino.name === 'termPeriod' ? 'select' : 'input[name='+destino.name+']') + '[data-prazo="'+t+'"]');
    };
    if (chave === p.term) {
      mudarAtual({}, n, String(campoDoPrazo), () => trocarChaves(trocas));
      // Não fechou com as parcelas editadas: tudo volta como estava.
      if (proposal?.term !== n) {
        const aviso = controls.aviso.textContent;
        ({outros:marca.outros, target, vistas:marca.vistas} = guardado);
        update(); avisar(aviso);
        return;
      }
    } else { trocarChaves(trocas); update(); }
    guardar(); window.giroPrazosMarcados?.();
    if (fica) setTimeout(() => controls.box.querySelector('input[name=termMonths][data-prazo="'+nova+'"]')?.focus());
    else if (clique) setTimeout(() => { const t = Number(clique.value); controls.box.querySelector('input[name=termChoice][value="'+(trocas.get(t) ?? t)+'"]')?.click(); });
    else if (parada(controls.box)) setTimeout(() => parada(controls.box)?.focus());
  }

  function marcar(term, on) {
    if (!proposal?.map.has(term)) return;
    if (on && marcados().length >= LIMITE) { choose(target); return; }
    // Descartar o que passou do limite, para nada voltar sozinho depois.
    const visiveis = marcados();
    for (const t of [...marca.outros]) if (proposal.map.has(t) && !visiveis.includes(t)) marca.outros.delete(t);
    if (term === proposal.term) marca.atual = on;
    if (!on) marca.outros.delete(term);
    else if (term !== proposal.term) marca.outros.add(term);
    const restantes = marcados();
    // Parcelas acompanha o último prazo marcado.
    choose(on ? term : restantes.includes(target) ? target : restantes.at(-1) ?? proposal.term);
    guardar(); window.giroPrazosMarcados?.();
  }
  function desmarcar() {
    if (!proposal) return;
    marca.outros.clear(); marca.atual = true;
    choose(proposal.term);
    guardar(); window.giroPrazosMarcados?.();
  }

  const soCopia = () => proposal.mustCopy || !!proposal.map.get(target)?.copia;

  // Alterar a seleção não grava um novo cenário. Para editar uma alternativa,
  // o usuário decide se quer guardar a original ou trabalhar no mesmo cenário.
  function accept(copy, edit) {
    if (!proposal || target === proposal.term || !proposal.map.has(target)) return;
    const requested = target, item = proposal.map.get(target);
    if (copy || soCopia()) {
      if (window.cloneGiroTerm?.(meses(requested), {...proposal.condicoes.get(requested), semAjustes:item.copia}) !== true) {
        // Uma tentativa inválida pode ter restaurado o cenário original.
        if (proposal?.map.has(requested)) choose(requested);
        const reason = $id('scenarioMessage')?.textContent || 'Confira os dados antes de criar o cenário.';
        $id('termWarning').textContent = reason;
        if (edit && $id('termFlowWarning')) $id('termFlowWarning').textContent = reason;
        return;
      }
    } else {
      const novo = meses(target), input = novo - proposal.offset;
      if (plan.findRate) useContractRate();
      const c = proposal.condicoes.get(target);
      if (novo === proposal.term) {
        // Duas cotações do mesmo prazo trocam de lugar: a do cenário fica na outra coluna.
        gravar(target, proposal.condicoes.get(novo));
      } else if (novo !== target) trocarChaves(new Map(proposal.map.has(novo) || colunasDe().includes(novo) ? [[target, novo], [novo, target]] : [[target, novo]]));
      target = novo;
      mudarAtual(c, novo, String(input));
    }
    if (!edit || !proposal) {window.giroGoHome?.(); return;}
    controls.editor.querySelector('.scroll').scrollTop = 0;
    window.giroOpenPanel?.('flow');
  }

  function showFlow(term, item) {
    const {preview, editor} = controls;
    const comparing = item && term !== proposal.term;
    preview.hidden = !comparing;
    editor.hidden = !proposal || !!comparing;
    if (!comparing) {
      if (preview.innerHTML) preview.innerHTML = '';
      return;
    }
    // Os valores vêm exatamente do mesmo fluxo que alimentou a linha escolhida.
    // A planilha editável continua vinculada apenas ao cenário original.
    const dc = proposal.byDay;
    const headings = ['Nº','Vencimento',dc?'DC':'DU','Parcela','Juros','Principal','Saldo devedor'];
    const rows = item.rows.map(r => {
      const over = item.overRows.includes(r.n);
      const note = r.n <= item.grace ? '<small>'+(r.juros?'Só juros':'Carência')+'</small>' : '';
      const alert = over ? '<small class="overNote">Acima do limite</small>' : '';
      const paid = r.jurosPagos != null ? '<small>Pagos '+fmt(r.jurosPagos)+'</small>' : '';
      const carry = r.jurosCarregados > 0 ? '<small class="overNote">Adiados '+fmt(r.jurosCarregados)+'</small>' : '';
      return '<tr data-index="'+r.n+'"'+(over?' class="overRow"':'')+'><th scope="row">'+String(r.n).padStart(2,'0')+'</th>'+
        '<td>'+r.date+note+alert+'</td><td>'+(dc?r.dc:r.du)+'</td><td>'+fmt(r.payment)+'</td>'+
        '<td>'+fmt(r.interest)+paid+carry+'</td><td>'+fmt(r.principal)+'</td><td>'+fmt(r.balance)+'</td></tr>';
    }).join('');
    const headline = (rotulo(term) === period(term) ? 'Prazo selecionado · ' : 'Cotação selecionada · ')+rotulo(term);
    const totals = ('Juros '+cash(item.interest)+' · IOF '+cash(item.iof)+' · Custo '+cash(item.cost)+' · CET '+giroPct(item.annual,true)+' a.a.').replaceAll('R$ ','R$\u00a0');
    const extra = item.capitalized > 0 ? '<p class="sub">O saldo inicial inclui '+cash(item.capitalized)+' de juros capitalizados.</p>' : '';
    const html = '<div class="row"><div class="flowContext"><strong class="flowScenario">'+headline+'</strong>'+
      '<span class="flowTerms">'+item.count+' · '+item.taxa+(item.op.period>1?' · '+PERIODOS[item.op.period]:'')+' · Valores em R$</span></div>'+
      '<button type="button" id="termBack">Ver prazo atual</button>'+
      '<button type="button" id="termEdit">Editar em novo cenário</button>'+
      (soCopia()?'':'<button type="button" id="termUse">Aplicar e editar</button>')+'</div>'+
      '<p id="termFlowWarning" class="flowWarning" role="alert"></p>'+
      '<div class="scroll" tabindex="0" role="region" aria-label="Parcelas de '+period(term)+'">'+
      '<table aria-label="Parcelas do prazo selecionado em reais"><thead><tr>'+headings.map(label=>'<th scope="col">'+label+'</th>').join('')+
      '</tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="row bottom"><span class="termPreviewCost">'+totals+'</span></div>'+extra;
    if (controls.flowMarkup !== html || !preview.innerHTML) {
      preview.innerHTML = controls.flowMarkup = html;
      const cet = window.giroBotaoCet?.(), ampliar = window.giroBotaoAmpliar?.();
      if (cet) {
        preview.querySelector('.termPreviewCost').after(cet);
        cet.onclick = () => window.giroExplicarCet({s:item.solved, rate:item.op.rate, prazo:meses(term)});
      }
      if (ampliar) preview.querySelector('.row').append(ampliar);
      $id('termBack').onclick = () => choose(proposal.term);
      $id('termEdit').onclick = () => accept(true,true);
      if (!soCopia()) $id('termUse').onclick = () => accept(false,true);
    }
  }

  function choose(term) {
    const next = proposal.map.get(term);
    if (!next) return;
    target = term;
    const {box, bar, ver, apply, limpar, igualar} = controls;
    const escolhidos = marcados(), cheio = escolhidos.length >= LIMITE;
    const currentTerm = proposal.term, base = proposal.map.get(currentTerm);
    for (const cell of box.querySelectorAll('[data-term]')) {
      const selected = escolhidos.includes(Number(cell.dataset.term));
      cell.classList.toggle('termChosen', selected);
      const input = cell.tagName === 'TH' && cell.querySelector('input');
      if (!input) continue;
      input.checked = selected;
      if (input.dataset?.fora != null) continue;
      input.disabled = cheio && !selected;
      input.title = input.disabled ? 'Até ' + LIMITE + ' prazos por vez. Desmarque um para trocar.' : '';
    }
    (box.dataset ||= {}).foco = term;
    // Com um só prazo além do atual, a frase explica a troca. Com mais, lista os marcados.
    const troca = escolhidos.length === 2 && escolhidos.includes(currentTerm) && term !== currentTerm;
    const diferentes = proposal.diferentes;
    bar.hidden = escolhidos.length < 2 && currentTerm === term && !diferentes;
    bar.classList.toggle('soMarcas', !troca);
    bar.querySelector('.termActions').replaceChildren(...[escolhidos.length > 1 && ver,
      troca && !soCopia() && apply, !troca && escolhidos.length > 1 && limpar, diferentes && igualar].filter(Boolean));
    showFlow(term, next);
    if (bar.hidden) {
      for (const id of ['termHeadline','termImpact','termWarning']) $id(id).textContent = '';
      return;
    }
    if (!troca) {
      $id('termHeadline').textContent = [escolhidos.length > 1 ? escolhidos.length + ' prazos marcados' + (cheio ? ', o máximo' : '') :
        currentTerm !== term && 'Marque outro prazo para comparar com ' + rotulo(term),
        diferentes && diferentes + (diferentes === 1 ? ' ajustado' : ' ajustados')].filter(Boolean).join(' · ');
      $id('termImpact').textContent = $id('termWarning').textContent = '';
      return;
    }
    $id('termHeadline').textContent = meses(term) === currentTerm ? 'Outra cotação de ' + period(term) : 'De ' + currentTerm + ' para ' + period(term);
    // Parcelas de periodicidades diferentes não se comparam uma a uma.
    $id('termImpact').textContent = base.op.period === next.op.period ? change(proposal.label, base.payment, next.payment) +
      ' e ' + change('os juros totais', base.interest, next.interest, true) + '.' :
      change('Os juros totais', base.interest, next.interest, true) + '. O pagamento passa de ' +
      PERIODOS[base.op.period].toLowerCase() + ' para ' + PERIODOS[next.op.period].toLowerCase() + '.';
    const warnings = [];
    if (next.over) warnings.push('O limite de caixa é ultrapassado em ' + period(next.over) + '.');
    if (next.early) warnings.push('O saldo é quitado antes do prazo informado.');
    if (next.copia) warnings.push('As parcelas editadas não entram neste prazo, porque a periodicidade é outra.');
    else if (proposal.adjusted) warnings.push('Confira os ajustes mantidos neste prazo.');
    $id('termWarning').textContent = warnings.join(' ');
  }

  const CET = 'CET a.a. (a.m.)';
  const anual = () => plan.rateUnit === 'aa' && !plan.findRate;
  const proposta = rate => giroPct(anual() ? giroAnnual(rate) : rate);

  function option(term, p, s, view, calc, count, ver) {
    const here = term === p.term;
    let result = s, edits = view.count, grace = p.grace, op = p, fluxo = view;
    const c = condicoes(term, p), outroRitmo = c.period !== (p.period ?? 1);
    if (!here && p.painel) {
      op = giroLayout({...p, rate:c.rate, period:c.period}, meses(term));
      grace = op.grace;
      // Uma parcela editada no ritmo mensal não tem par em outro ritmo.
      const v = outroRitmo ? {edits:{}, due:{}, count:0} : flowOverrides('', op.months, op.grace, view.origin);
      edits = v.count; fluxo = v;
      result = GiroMath.solve({...op, edits:v.edits, dates:v.due, prefix:[]});
    } else if (!here) {
      const n = meses(term) - p.grace;
      if (n < 1) throw new Error('Carência');
      edits = count(n); op = {...p, term:meses(term), months:n, rate:c.rate}; fluxo = ver?.(n) || {edits:{}, due:{}};
      if (c.rate === p.rate) result = calc(n);
      else {
        if (Object.keys(fluxo.edits).some(k => Number(k) <= p.grace)) throw new Error('Carência');
        result = GiroMath.solve({...op, edits:fluxo.edits, dates:fluxo.due, prefix:[]});
      }
    }
    const n = result.rows.filter(r => r.payment > 0).length;
    return {tempo:giroTempoMedio({...op, s:result}), payment:result.payment, cost:result.cost, total:giroTotalPaid(result), net:result.net,
      monthly:result.monthly, annual:result.cet, iof:result.tax.total, interest:result.interest,
      rows:result.rows, overRows:result.capacity.over, grace, capitalized:result.capitalizedGrace,
      edits, op, fluxo, solved:result, copia:outroRitmo && view.count > 0,
      taxa:proposta(c.rate)+(anual()?' a.a.':' a.m.'), over:result.capacity.over.length, early:result.earlyEnd,
      count:n + (n === 1 ? ' pagamento' : ' pagamentos')};
  }

  // Só as células que mudaram são refeitas. O campo em uso, o foco e a rolagem
  // continuam onde estão, inclusive entre o toque em um botão e o clique.
  function pintar(box, colunas, labels) {
    const linhas = labels.length + 1, forma = [labels.join(), ...colunas.map(c => c.term)].join('|');
    const classe = (c, i) => [c.here && 'termCurrent', c.invalida && 'termInvalid', c.proprio && i && i < 3 && 'termOwn'].filter(Boolean).join(' ');
    const novas = Array.from({length:linhas}, (_, i) => colunas.map(c => ({html:c.celulas[i], classe:classe(c, i)})));
    const tabela = box.querySelector('table');
    if (!tabela?.rows || box.dataset.forma !== forma) {
      const x = box.scrollLeft;
      box.innerHTML = '<table style="--n:'+colunas.length+'" aria-label="Comparação dos prazos em reais"><thead><tr><th scope="col">Prazo <span class="termUnit">(meses)</span></th>'+
        novas[0].map((v, k) => '<th scope="col" data-term="'+colunas[k].term+'" class="'+v.classe+'">'+v.html+'</th>').join('')+'</tr></thead><tbody>'+
        labels.map((label, i) => {
          const cet = label.startsWith('CET'), medio = label === 'Prazo médio', nota = cet ? 'O que é e como se calcula o CET' : AJUDA;
          return '<tr'+(cet||medio?' class="'+(medio?'linhaMenor ':'')+'comAjuda"':'')+'><th scope="row"'+(cet||medio?' aria-label="'+label+'"':'')+'><button type="button" class="linhaPick28" aria-pressed="false" title="Destacar a linha">'+(cet?label.replace(/(\(.+\))/,'<small class="cetMes">$1</small>'):label)+'</button>'+
            (cet||medio?'<button type="button" class="ajudaPick" data-ajuda="'+(cet?'cet':'prazo')+'" aria-haspopup="dialog" aria-label="'+nota+'" title="'+nota+'"></button>':'')+'</th>'+novas[i+1].map((v, k) => '<td data-term="'+colunas[k].term+'" class="'+v.classe+'">'+v.html+'</td>').join('')+'</tr>';
        }).join('')+'</tbody></table>';
      (box.dataset ||= {}).forma = forma;
      box.scrollLeft = x;
    } else novas.forEach((linha, i) => linha.forEach((v, k) => {
      const antes = celulas[i]?.[k], cell = tabela.rows[i].cells[k+1];
      if (antes?.classe !== v.classe) for (const nome of ['termCurrent','termInvalid','termOwn']) cell.classList.toggle(nome, v.classe.split(' ').includes(nome));
      if (antes?.html !== v.html && !cell.contains(document.activeElement)) cell.innerHTML = v.html;
      else if (antes?.html !== v.html && document.activeElement.tagName === 'SELECT') {
        // O próprio seletor já mostra a escolha. Atualizar só o que ficou indisponível.
        const molde = document.createElement('td'); molde.innerHTML = v.html;
        const alvo = molde.querySelector('select');
        if (alvo) document.activeElement.value = alvo.value;
      }
    }));
    celulas = novas;
  }

  function draw(s, p, view, calc, count, ver) {
    if (!controls) controls = setup();
    const {mainButton, more, box, apply} = controls;
    avisar('');
    mainButton.setAttribute('aria-pressed', String(!expanded));
    more.setAttribute('aria-pressed', String(expanded));
    mainButton.disabled = more.disabled = false;
    const key = [window.getScenarioMeta?.().id, p.term, p.painel].join('/');
    const cenario = window.getScenarioMeta?.().id;
    if (key !== contextKey) { target = undefined; box.scrollLeft = 0; }
    contextKey = key;
    if (!marcas.has(cenario)) marcas.set(cenario, {atual:true, outros:new Set()});
    marca = marcas.get(cenario);
    acompanharColunas();
    conferirBase(p);
    // O resumo inclui o prazo informado, mesmo quando está fora das referências.
    const allTerms=expanded && $id('termsBox')?.open!==false;
    // Um prazo marcado continua na lista, mesmo fora das referências.
    const terms = withCurrent(allTerms ? [...Array.from({length:49}, (_,i)=>12+i), ...colunasDe()] : colunasDe(), p.term, ...marca.outros);
    const title = p.system === 'bullet' ? 'Quitação' : p.painel && p.grace ? '1ª com amortização' : '1ª parcela';
    const unidade = anual() ? 'a.a.' : 'a.m.', map = new Map(), feitas = new Map();
    const labels = ['Taxa '+unidade,'Periodicidade',title,'Juros totais','Valor líquido','Custo total','Total pago','IOF',CET,'Prazo médio'];
    const colunas = terms.map(term => {
      const here = term === p.term, c = condicoes(term, p);
      feitas.set(term, c);
      const h = herdadas(p), proprio = c.rate !== h.rate || c.period !== ritmoValido(h.period ?? 1, p);
      const cabeca = (here?'<small>Atual</small>':'')+'<label><input type="checkbox" name="termChoice" value="'+term+'" aria-label="Comparar '+nomeDe(term, terms)+(here?', prazo atual':'')+'">'+
        (allTerms ? '<span>'+meses(term)+'§</span></label>' : '</label><span class="termField termMeses"><input type="text" inputmode="numeric" autocomplete="off" maxlength="3" name="termMonths" data-prazo="'+term+
        '" value="'+meses(term)+'" title="Editar os meses desta coluna" aria-label="Meses da coluna de '+nomeDe(term, terms)+'"></span><span class="termNota">§</span>');
      // No modo que descobre a taxa, a do prazo atual é resultado, não entrada.
      const taxa = here && plan.findRate ? giroPct(c.rate) : '<span class="termField"><input type="text" inputmode="decimal" autocomplete="off" name="termRate" data-prazo="'+term+
        '" value="'+fmtRate(anual()?giroAnnual(c.rate):c.rate)+'" aria-label="Taxa '+unidade+' em '+nomeDe(term, terms)+'"><span aria-hidden="true">%</span></span>';
      const passos = p.system === 'bullet' ? [0,1,2,3,4,6] : [1,2,3,4,6];
      const ritmo = !p.painel || here && plan.findRate ? PERIODOS[c.period] : '<select name="termPeriod" data-prazo="'+term+'" aria-label="Periodicidade em '+nomeDe(term, terms)+'">'+
        passos.map(n => '<option value="'+n+'"'+(n===c.period?' selected':'')+(n && p.system!=='bullet' && (meses(term)-(p.graceMonths||0))%n?' disabled':'')+'>'+PERIODOS[n]+'</option>').join('')+'</select>';
      let item;
      try { item = option(term, p, s, view, calc, count, ver); }
      catch {
        const reason = meses(term) <= p.graceMonths ? 'Prazo menor ou igual à carência' :
          p.system !== 'bullet' && (meses(term)-p.graceMonths)%c.period ? 'Prazo incompatível com esta periodicidade' :
          plan.adapt ? 'Incompatível com os limites' : 'Confira datas, valores e encargos';
        return {term, here, proprio, invalida:true, celulas:[cabeca.replace('§','').replace('<input type="checkbox" ','<input type="checkbox" disabled data-fora ').replace('<small>Atual</small>',''), taxa, ritmo, '<small class="termReason">'+reason+'</small>', ...Array(7).fill('—')]};
      }
      map.set(term, item);
      return {term, here, proprio, celulas:[cabeca.replace('§', item.edits?' *':''), taxa, ritmo, fmt(item.payment), fmt(item.interest), fmt(item.net),
        fmt(item.cost), fmt(item.total), fmt(item.iof), '<span class="cetAno">'+giroPct(item.annual,true)+'</span> <small class="cetMes">('+giroPct(item.monthly,true)+')</small>',
        giroMeses(item.tempo.medio)]};
    });
    // Visto verde no menor total pago e no menor CET entre os prazos da tela.
    // Compara o valor mostrado. Em empate, todos os iguais recebem o visto.
    for (const [linha, nome, ler] of [['Total pago', 'menor total pago', x => Math.round(x.total * 100)], [CET, 'menor CET', x => giroPctCents(x.annual)]]) {
      const i = labels.indexOf(linha) + 1, menor = Math.min(...[...map.values()].map(ler));
      for (const c of colunas) if (map.has(c.term) && ler(map.get(c.term)) === menor)
        c.celulas[i] = '<span class="execCheck" role="img" aria-label="'+nome+'" title="'+nome+'">✓</span> ' + c.celulas[i];
    }
    const adjusted = [...map.values()].some(item=>item.edits);
    $id('compare').classList.toggle('hasEdits', adjusted);
    $id('basis').textContent = 'Prazo informado · '+period(p.term)+(adjusted?' · * Fluxo editado':'');
    $id('hint').textContent = p.graceMonths ? 'A carência está incluída no prazo.' : '';
    const mustCopy = !!(plan.findRate && p.painel && Object.keys(p.dates||{}).length);
    apply.disabled = mustCopy;
    pintar(box, colunas, labels);
    proposal = {map, p, condicoes:feitas, anual:anual(), diferentes:colunas.filter(c=>c.proprio).length, term:p.term, offset:p.painel?0:p.grace, adjusted, mustCopy,
      byDay:p.base==='dc',
      label:p.system==='bullet'?'A quitação':p.painel && p.grace?'A primeira parcela com amortização':'A primeira parcela'};
    const visiveis = marcados();
    choose(visiveis.includes(target) ? target : visiveis.includes(p.term) ? p.term : visiveis.at(-1) ?? p.term);
  }
  // Mesma simulação da linha da tabela. O resultado só muda de identidade
  // quando a conta ou as marcas mudam, para a comparação não se refazer à toa.
  // Duas cotações do mesmo prazo se distinguem pela taxa e pelo ritmo. Se forem
  // iguais também nisso, pelo número da coluna.
  function nomeCotacao(chave, termos) {
    const iguais = termos.filter(t => meses(t) === meses(chave));
    if (iguais.length < 2) return period(chave);
    const c = proposal.condicoes, eu = c.get(chave), varia = k => iguais.some(t => c.get(t)[k] !== eu[k]);
    const nome = period(chave) + ' a ' + proposta(eu.rate) + (anual() ? ' a.a.' : ' a.m.') + (varia('period') ? ', ' + PERIODOS[eu.period].toLowerCase() : '');
    const gemeas = iguais.filter(t => proposta(c.get(t).rate) === proposta(eu.rate) && c.get(t).period === eu.period);
    return nome + (gemeas.length > 1 ? ' (' + (gemeas.indexOf(chave) + 1) + ')' : '');
  }
  window.giroMarkedTerms = () => {
    const termos = marcados();
    if (termos.length < 2) return null;
    if (assinatura?.proposal !== proposal || assinatura.termos !== termos.join()) {
      assinatura = {proposal, termos:termos.join()};
      entregues = termos.map(chave => ({chave, ...proposal.map.get(chave), term:meses(chave), nome:nomeCotacao(chave, termos)}));
    }
    return entregues;
  };
  // Desfazer com o cursor em uma taxa: o campo em uso acompanha a conta.
  window.giroTaxaEmUso = () => {
    const input = document.activeElement;
    if (input?.name !== 'termRate' || !proposal) return;
    const term = Number(input.dataset.prazo), rate = proposal.condicoes.get(term)?.rate;
    if (rate == null) return;
    input.value = naTela(rate); input.removeAttribute('aria-invalid'); rascunho(term, false);
    aoEntrar = {term, rate};
  };
  window.giroUnmarkTerms = desmarcar;
  window.giroForgetMarks = id => {
    if (id == null) marcas.clear(); else marcas.delete(id);
    marca = {atual:true, outros:new Set()}; guardar();
  };
  window.giroTermSnapshot=()=>proposal && withCurrent(colunasDe(),proposal.term).map(chave=>({
    months:meses(chave), active:chave===proposal.term, payment:proposal.map.get(chave)?.payment
  }));
  window.giroDrawTerms = draw;
  window.giroClearTerms = () => {
    proposal = null;
    target = undefined;
    if (controls) controls.box.innerHTML = '';
    $id('compare').classList.toggle('hasEdits', false);
    if (controls) {
      showFlow();
      controls.flowMarkup = undefined;
      controls.bar.hidden = true;
      for (const id of ['termHeadline','termImpact','termWarning','basis']) $id(id).textContent = '';
      controls.mainButton.disabled = controls.more.disabled = true;
      $id('hint').textContent = 'Revise as condições para comparar os prazos.';
    }
  };
})();
