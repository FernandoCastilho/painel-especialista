/* global GiroMath, giroTotalPaid, cash, expanded:writable, flowOverrides, fmt, fmtRate, giroAnnual, giroLayout, giroPct, plan, readRate, update, useContractRate */
// Os prazos marcados são comparados entre si, sem modificar o cenário em edição.
// Dois ou mais marcados alimentam a Comparação de cenários (scenarios.js).
// Cada prazo é uma coluna, com taxa e periodicidade próprias. No prazo atual os
// dois campos são os do cenário. Nos demais, o ajuste vale só para a coluna.
// A tabela e o resumo leem a mesma simulação, já calculada pelo motor.
(() => {
  const main = [12, 24, 36, 48, 60];
  const LIMITE = 5;
  const withCurrent = (terms, ...outros) => [...new Set([...terms, ...outros])].sort((a,b)=>a-b);
  const period = n => n + (n === 1 ? ' mês' : ' meses');
  const cents = n => Math.round(n * 100);
  const change = (name, before, after, plural=false) => {
    const diff = cents(after) - cents(before);
    if (!diff) return name + (plural ? ' não mudam' : ' não muda');
    const verb = diff < 0 ? (plural ? ' caem ' : ' cai ') : (plural ? ' sobem ' : ' sobe ');
    return name + verb + cash(Math.abs(diff) / 100);
  };
  const $id = id => document.getElementById(id);
  const button = (id, label) => {
    const el = document.createElement('button');
    el.type = 'button'; el.id = id; el.textContent = label;
    return el;
  };
  let controls, proposal, contextKey, target;
  // Marcas por cenário: trocar de aba não mistura os prazos de um com os de outro.
  // A marca do prazo atual é separada das demais. Assim, digitar outro prazo não
  // apaga nenhuma, mesmo passando por um número que já estava marcado.
  const marcas = new Map();
  let marca = {atual:true, outros:new Set()}, entregues, assinatura;
  // Ajustes por cenário: {prazos: Map(prazo -> {rate, period}), base}. A base guarda
  // as condições anteriores quando se muda só a coluna do prazo atual, para as
  // outras colunas não mudarem junto. Ela cai se a taxa do cenário mudar no campo.
  const novo = () => ({prazos:new Map(), base:null});
  const ajustes = new Map();
  let ajuste = novo(), mudandoAtual = false, celulas = [];
  const PERIODOS = {0:'Único', 1:'Mensal', 2:'Bimestral', 3:'Trimestral', 4:'Quadrimestral', 6:'Semestral'};
  const GUARDADO = 'giro.prazos.v1';
  const slide = () => !!document.body?.classList?.contains?.('giro-slide');
  function guardar() {
    if (slide()) return;
    try {
      sessionStorage.setItem(GUARDADO, JSON.stringify([...new Set([...marcas.keys(), ...ajustes.keys()])].map(id => {
        const m = marcas.get(id), a = ajustes.get(id);
        return [id, m ? [m.atual, [...m.outros]] : null, a ? [[...a.prazos], a.base] : null];
      })));
    } catch { /* sem armazenamento neste navegador */ }
  }
  try {
    for (const [id, m, a] of JSON.parse(sessionStorage.getItem(GUARDADO) || '[]')) {
      if (m) marcas.set(id, {atual:!!m[0], outros:new Set(m[1])});
      if (a) ajustes.set(id, {prazos:new Map(a[0]), base:a[1]});
    }
  } catch { /* começa sem marcas nem ajustes */ }
  function marcados() {
    if (!proposal) return [];
    const atual = marca.atual || marca.outros.has(proposal.term);
    const outros = [...marca.outros].filter(t=>t!==proposal.term && proposal.map.has(t)).slice(0, LIMITE-(atual?1:0));
    return (atual ? [proposal.term, ...outros] : outros).sort((a,b)=>a-b);
  }

  function setup() {
    const section = $id('compare'), more = $id('expand');
    const box = $id('gradePrazos');
    const mainButton = button('termMain', 'Principais');
    const group = document.createElement('div');
    group.className = 'termSwitch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Prazos exibidos');
    more.before(group); group.append(mainButton, more);
    more.removeAttribute('aria-expanded');
    mainButton.title = 'Ver os prazos principais de 12, 24, 36, 48 e 60 meses';
    more.textContent = 'Todos';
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
    const limpar = button('termClear', 'Desmarcar'), igualar = button('termReset', 'Igualar ao prazo atual');
    box.after(bar);
    section.classList.add('termReady');
    box.onchange = event => {
      const {name, value, checked, dataset} = event.target;
      if (name === 'termChoice') marcar(Number(value), checked);
      if (name === 'termPeriod') ajustar(Number(dataset.prazo), {period:Number(value)});
    };
    // A conta acompanha a digitação. O campo em uso nunca é redesenhado.
    box.oninput = event => { if (event.target.name === 'termRate') digitar(event.target); };
    box.addEventListener?.('focusin', event => { if (event.target.name === 'termRate') event.target.select(); });
    box.addEventListener?.('focusout', event => { if (event.target.name === 'termRate') encerrar(event.target); });
    box.onkeydown = event => {
      if (event.target.name === 'termRate' && event.key === 'Enter') { event.preventDefault(); event.target.blur(); }
    };
    const editor = $id('flow').querySelector('.flowBody');
    const preview = $id('termFlowPreview');
    ver.onclick = () => window.giroOpenPanel?.('scenarioDialog');
    apply.onclick = () => accept(false, false);
    limpar.onclick = () => desmarcar();
    igualar.title = 'Usar em todos os prazos a taxa e a periodicidade do prazo atual';
    igualar.onclick = () => { ajuste.prazos.clear(); ajuste.base = null; guardar(); update(); };
    return {mainButton, more, box, bar, ver, apply, limpar, igualar, editor, preview};
  }

  // Taxa digitada, na unidade do cenário, para a taxa mensal do motor.
  const mensal = texto => {
    const n = readRate(texto);
    const r = proposal?.anual ? Math.expm1(Math.log1p(n/100)/12)*100 : n;
    return r >= 0 && r <= 20 ? r : NaN;
  };
  const naTela = rate => fmtRate(proposal?.anual ? giroAnnual(rate) : rate);
  function digitar(input) {
    const rate = mensal(input.value), ruim = !Number.isFinite(rate), term = Number(input.dataset.prazo);
    input.setAttribute('aria-invalid', String(ruim));
    for (const el of controls.box.querySelectorAll('[data-term="'+term+'"]')) el.classList.toggle('termDraft', ruim);
    if (!ruim) ajustar(term, {rate:input.value.trim() === naTela(proposal.map.get(term)?.op.rate ?? NaN) ? proposal.map.get(term).op.rate : rate});
  }
  function encerrar(input) {
    if (!proposal) return;
    // Uma taxa inválida não fica no campo: volta a última que gerou os valores da coluna.
    const term = Number(input.dataset.prazo);
    input.value = naTela(proposal.condicoes.get(term).rate);
    input.removeAttribute('aria-invalid');
    for (const el of controls.box.querySelectorAll('[data-term="'+term+'"]')) el.classList.remove('termDraft');
  }
  // As condições herdadas são as do cenário, ou as anteriores à mudança da coluna atual.
  const herdadas = p => {
    const b = ajuste.base;
    return b && b.term === p.term && b.novaTaxa === p.rate && b.novoPeriodo === p.period ? b : p;
  };
  const condicoes = (term, p) => {
    if (term === p.term) return {rate:p.rate, period:p.period ?? 1};
    const h = herdadas(p), a = ajuste.prazos.get(term);
    return {rate:a?.rate ?? h.rate, period:p.painel ? a?.period ?? h.period : p.period ?? 1};
  };
  function ajustar(term, mudanca) {
    if (!proposal) return;
    const p = proposal.p;
    if (term === p.term) { mudarAtual(mudanca, term); return; }
    const h = herdadas(p), a = {...ajuste.prazos.get(term), ...mudanca};
    for (const k of ['rate','period']) if (a[k] === h[k]) delete a[k];
    if (Object.keys(a).length) ajuste.prazos.set(term, a); else ajuste.prazos.delete(term);
    guardar(); update();
  }
  // Muda o cenário pelos próprios campos dele e segura as demais colunas onde estavam.
  function mudarAtual({rate, period}, term) {
    const p = proposal.p, h = herdadas(p);
    ajuste.prazos.delete(term);
    ajuste.base = {term, rate:h.rate, period:h.period};
    if (period != null && period !== p.period) plan.period = period;
    if (rate != null && rate !== p.rate) {
      const campo = $id('rate');
      delete plan.annualDraft; delete plan.exactRate;
      campo.value = fmtRate(rate);
      if (readRate(campo.value) !== rate) plan.exactRate = rate;
    }
    mudandoAtual = true;
    try { update(); } finally { mudandoAtual = false; guardar(); }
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
      if (window.cloneGiroTerm?.(requested, {...proposal.condicoes.get(requested), semAjustes:item.copia}) !== true) {
        // Uma tentativa inválida pode ter restaurado o cenário original.
        if (proposal?.map.has(requested)) choose(requested);
        const reason = $id('scenarioMessage')?.textContent || 'Confira os dados antes de criar o cenário.';
        $id('termWarning').textContent = reason;
        if (edit && $id('termFlowWarning')) $id('termFlowWarning').textContent = reason;
        return;
      }
    } else {
      const input = target - proposal.offset;
      if (plan.findRate) useContractRate();
      const c = proposal.condicoes.get(target);
      $id('months').value = String(input);
      mudarAtual(c, target);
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
    const headline = 'Prazo selecionado · '+period(term);
    const totals = 'Juros '+cash(item.interest)+' · IOF '+cash(item.iof)+' · Custo '+cash(item.cost)+' · CET '+giroPct(item.annual,true)+' a.a.';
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
        currentTerm !== term && 'Marque outro prazo para comparar com ' + period(term),
        diferentes && diferentes + (diferentes === 1 ? ' com condição própria' : ' com condições próprias')].filter(Boolean).join(' · ');
      $id('termImpact').textContent = $id('termWarning').textContent = '';
      return;
    }
    $id('termHeadline').textContent = 'De ' + currentTerm + ' para ' + period(term);
    // Parcelas de periodicidades diferentes não se comparam uma a uma.
    $id('termImpact').textContent = base.op.period === next.op.period ? change(proposal.label, base.payment, next.payment) +
      ' e ' + change('os juros totais', base.interest, next.interest, true) + '.' :
      change('Os juros totais', base.interest, next.interest, true) + '. O pagamento passa de ' +
      PERIODOS[base.op.period].toLowerCase() + ' para ' + PERIODOS[next.op.period].toLowerCase() + '.';
    const warnings = [];
    if (next.over) warnings.push('O limite de caixa é ultrapassado em ' + period(next.over) + '.');
    if (next.early) warnings.push('O saldo é quitado antes do prazo informado.');
    if (proposal.adjusted) warnings.push('Confira os ajustes mantidos neste prazo.');
    $id('termWarning').textContent = warnings.join(' ');
  }

  const anual = () => plan.rateUnit === 'aa' && !plan.findRate;
  const proposta = rate => giroPct(anual() ? giroAnnual(rate) : rate);

  function option(term, p, s, view, calc, count, ver) {
    const here = term === p.term;
    let result = s, edits = view.count, grace = p.grace, op = p, fluxo = view;
    const c = condicoes(term, p), outroRitmo = c.period !== (p.period ?? 1);
    if (!here && p.painel) {
      op = giroLayout({...p, rate:c.rate, period:c.period}, term);
      grace = op.grace;
      // Uma parcela editada no ritmo mensal não tem par em outro ritmo.
      const v = outroRitmo ? {edits:{}, due:{}, count:0} : flowOverrides('', op.months, op.grace, view.origin);
      edits = v.count; fluxo = v;
      result = GiroMath.solve({...op, edits:v.edits, dates:v.due, prefix:[]});
    } else if (!here) {
      const n = term - p.grace;
      if (n < 1) throw new Error('Carência');
      edits = count(n); op = {...p, term, months:n, rate:c.rate}; fluxo = ver?.(n) || {edits:{}, due:{}};
      if (c.rate === p.rate) result = calc(n);
      else {
        if (Object.keys(fluxo.edits).some(k => Number(k) <= p.grace)) throw new Error('Carência');
        result = GiroMath.solve({...op, edits:fluxo.edits, dates:fluxo.due, prefix:[]});
      }
    }
    const n = result.rows.filter(r => r.payment > 0).length;
    return {payment:result.payment, cost:result.cost, total:giroTotalPaid(result), net:result.net,
      monthly:result.monthly, annual:result.cet, iof:result.tax.total, interest:result.interest,
      rows:result.rows, overRows:result.capacity.over, grace, capitalized:result.capitalizedGrace,
      edits, op, fluxo, solved:result, copia:outroRitmo && view.count > 0,
      taxa:proposta(c.rate)+(anual()?' a.a.':' a.m.'), peak:result.capacity.monthlyPeak.total, over:result.capacity.over.length, early:result.earlyEnd,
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
      box.innerHTML = '<table style="--n:'+colunas.length+'" aria-label="Comparação dos prazos em reais"><thead><tr><th scope="col">Prazo</th>'+
        novas[0].map((v, k) => '<th scope="col" data-term="'+colunas[k].term+'" class="'+v.classe+'">'+v.html+'</th>').join('')+'</tr></thead><tbody>'+
        labels.map((label, i) => '<tr><th scope="row">'+label+'</th>'+novas[i+1].map((v, k) => '<td data-term="'+colunas[k].term+'" class="'+v.classe+'">'+v.html+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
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
    mainButton.setAttribute('aria-pressed', String(!expanded));
    more.setAttribute('aria-pressed', String(expanded));
    mainButton.disabled = more.disabled = false;
    const key = [window.getScenarioMeta?.().id, p.term, p.painel].join('/');
    const cenario = window.getScenarioMeta?.().id;
    if (key !== contextKey) { target = undefined; box.scrollLeft = 0; }
    contextKey = key;
    if (!marcas.has(cenario)) marcas.set(cenario, {atual:true, outros:new Set()});
    marca = marcas.get(cenario);
    if (!ajustes.has(cenario)) ajustes.set(cenario, novo());
    ajuste = ajustes.get(cenario);
    if (mudandoAtual && ajuste.base) Object.assign(ajuste.base, {novaTaxa:p.rate, novoPeriodo:p.period});
    // O resumo inclui o prazo informado, mesmo quando está fora das referências.
    const allTerms=expanded && $id('termsBox')?.open!==false;
    // Um prazo marcado continua na lista, mesmo fora das referências.
    const terms = withCurrent(allTerms ? Array.from({length:49}, (_,i)=>12+i) : main, p.term, ...marca.outros, ...ajuste.prazos.keys());
    const title = p.system === 'bullet' ? 'Quitação' : p.painel && p.grace ? '1ª com amortização' : '1ª parcela';
    const unidade = anual() ? 'a.a.' : 'a.m.', map = new Map(), feitas = new Map();
    const labels = ['Taxa '+unidade,'Periodicidade',title,'Juros totais','Valor líquido','Custo total','Total pago','CET a.a.','IOF','CET a.m.'];
    const colunas = terms.map(term => {
      const here = term === p.term, c = condicoes(term, p);
      feitas.set(term, c);
      const proprio = !here && (c.rate !== p.rate || c.period !== (p.period ?? 1));
      const cabeca = '<label><input type="checkbox" name="termChoice" value="'+term+'" aria-label="Comparar '+period(term)+(here?', prazo atual':'')+'">'+
        '<span>'+term+'<span class="termUnit">'+(term===1?' mês':' meses')+'</span>§</span></label>'+(here?'<small>Atual</small>':'');
      // No modo que descobre a taxa, a do prazo atual é resultado, não entrada.
      const taxa = here && plan.findRate ? giroPct(c.rate) : '<span class="termField"><input type="text" inputmode="decimal" autocomplete="off" name="termRate" data-prazo="'+term+
        '" value="'+fmtRate(anual()?giroAnnual(c.rate):c.rate)+'" aria-label="Taxa '+unidade+' em '+period(term)+'"><span aria-hidden="true">%</span></span>';
      const passos = p.system === 'bullet' ? [0,1,2,3,4,6] : [1,2,3,4,6];
      const ritmo = !p.painel || here && plan.findRate ? PERIODOS[c.period] : '<select name="termPeriod" data-prazo="'+term+'" aria-label="Periodicidade em '+period(term)+'">'+
        passos.map(n => '<option value="'+n+'"'+(n===c.period?' selected':'')+(n && p.system!=='bullet' && (term-(p.graceMonths||0))%n?' disabled':'')+'>'+PERIODOS[n]+'</option>').join('')+'</select>';
      let item;
      try { item = option(term, p, s, view, calc, count, ver); }
      catch {
        const reason = term <= p.graceMonths ? 'Prazo menor ou igual à carência' :
          p.system !== 'bullet' && (term-p.graceMonths)%c.period ? 'Não fecha com esta periodicidade' :
          plan.adapt ? 'Incompatível com os limites' : 'Confira datas, valores e encargos';
        return {term, here, proprio, invalida:true, celulas:[cabeca.replace('§','').replace('<input ','<input disabled data-fora ').replace('<small>Atual</small>',''), taxa, ritmo, '<small class="termReason">'+reason+'</small>', ...Array(7).fill('—')]};
      }
      map.set(term, item);
      const peak = cents(item.peak)-cents(item.payment) > (p.system==='price' && !item.edits ? 2 : 1);
      const max = peak ? '<small class="termPeak">Máx. mensal '+fmt(item.peak)+'</small>' : '';
      return {term, here, proprio, celulas:[cabeca.replace('§', item.edits?' *':''), taxa, ritmo, fmt(item.payment)+max, fmt(item.interest), fmt(item.net),
        fmt(item.cost), fmt(item.total), giroPct(item.annual,true), fmt(item.iof), giroPct(item.monthly,true)]};
    });
    const adjusted = [...map.values()].some(item=>item.edits);
    $id('compare').classList.toggle('hasEdits', adjusted);
    $id('basis').textContent = 'Prazo informado · '+period(p.term)+(adjusted?' · * Fluxo editado':'');
    $id('hint').textContent = 'Valores em R$' + (p.graceMonths?' · A carência está incluída no prazo.':'');
    const mustCopy = !!(plan.findRate && p.painel && Object.keys(p.dates||{}).length);
    apply.disabled = mustCopy;
    pintar(box, colunas, labels);
    proposal = {map, p, condicoes:feitas, anual:anual(), diferentes:colunas.filter(c=>c.proprio && (!allTerms || ajuste.prazos.has(c.term))).length, term:p.term, offset:p.painel?0:p.grace, adjusted, mustCopy,
      byDay:p.base==='dc',
      label:p.system==='bullet'?'A quitação':p.painel && p.grace?'A primeira parcela com amortização':'A primeira parcela'};
    const visiveis = marcados();
    choose(visiveis.includes(target) ? target : visiveis.includes(p.term) ? p.term : visiveis.at(-1) ?? p.term);
  }
  // Mesma simulação da linha da tabela. O resultado só muda de identidade
  // quando a conta ou as marcas mudam, para a comparação não se refazer à toa.
  window.giroMarkedTerms = () => {
    const termos = marcados();
    if (termos.length < 2) return null;
    if (assinatura?.proposal !== proposal || assinatura.termos !== termos.join()) {
      assinatura = {proposal, termos:termos.join()};
      entregues = termos.map(term => ({term, ...proposal.map.get(term)}));
    }
    return entregues;
  };
  window.giroUnmarkTerms = desmarcar;
  window.giroForgetMarks = id => {
    for (const mapa of [marcas, ajustes]) if (id == null) mapa.clear(); else mapa.delete(id);
    marca = {atual:true, outros:new Set()}; ajuste = novo(); guardar();
  };
  window.giroTermSnapshot=()=>proposal && withCurrent(main,proposal.term).map(months=>({
    months, active:months===proposal.term, payment:proposal.map.get(months)?.payment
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
