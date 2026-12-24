/* global GiroMath, giroTotalPaid, cash, expanded:writable, flowOverrides, fmt, giroAnnual, giroLayout, giroPct, plan, update, useContractRate */
// Os prazos marcados são comparados entre si, sem modificar o cenário em edição.
// Dois ou mais marcados alimentam a Comparação de cenários (scenarios.js).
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
  function marcados() {
    if (!proposal) return [];
    const atual = marca.atual || marca.outros.has(proposal.term);
    const outros = [...marca.outros].filter(t=>t!==proposal.term && proposal.map.has(t)).slice(0, LIMITE-(atual?1:0));
    return (atual ? [proposal.term, ...outros] : outros).sort((a,b)=>a-b);
  }

  function setup() {
    const section = $id('compare'), box = $id('options'), more = $id('expand');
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
      b.setAttribute('aria-controls', 'options');
      b.onclick = () => {
        if (expanded === (b === more)) return;
        expanded = b === more;
        update();
        const checked = box.querySelector('input:checked');
        if (checked) box.scrollTop = Math.max(0, checked.closest('tr').offsetTop - box.clientHeight / 2);
      };
    }
    const bar = document.createElement('div');
    bar.id = 'termPreview';
    bar.innerHTML = '<div class="termSummary" role="status" aria-atomic="true"><h3 id="termHeadline"></h3>' +
      '<p id="termImpact"></p><p id="termWarning"></p></div><div class="termActions"></div>';
    const ver = button('termCompare', 'Ver comparação'), apply = button('termApply', 'Aplicar ao cenário atual');
    const limpar = button('termClear', 'Desmarcar');
    box.after(bar);
    section.classList.add('termReady');
    // O clique antigo aplicava o prazo imediatamente. Agora a ação requer o botão secundário.
    box.onclick = event => {
      const row = event.target.closest('tr[data-term]');
      if (!row || event.target.closest('label,input')) return;
      const check = row.querySelector('input');
      if (check.disabled) return;
      check.focus({preventScroll:true}); check.click();
    };
    box.onchange = event => {
      if (event.target.name === 'termChoice') marcar(Number(event.target.value), event.target.checked);
    };
    const editor = $id('flow').querySelector('.flowBody');
    const preview = $id('termFlowPreview');
    ver.onclick = () => window.giroOpenPanel?.('scenarioDialog');
    apply.onclick = () => accept(false, false);
    limpar.onclick = () => desmarcar();
    return {mainButton, more, box, bar, ver, apply, limpar, editor, preview};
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
    window.giroPrazosMarcados?.();
  }
  function desmarcar() {
    if (!proposal) return;
    marca.outros.clear(); marca.atual = true;
    choose(proposal.term);
    window.giroPrazosMarcados?.();
  }

  // Alterar a seleção não grava um novo cenário. Para editar uma alternativa,
  // o usuário decide se quer guardar a original ou trabalhar no mesmo cenário.
  function accept(copy, edit) {
    if (!proposal || target === proposal.term || !proposal.map.has(target)) return;
    const requested = target;
    if (copy || proposal.mustCopy) {
      if (window.cloneGiroTerm?.(requested) !== true) {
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
      $id('months').value = String(input);
      update();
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
      '<span class="flowTerms">'+item.count+' · '+proposal.rate+' · Valores em R$</span></div>'+
      '<button type="button" id="termBack">Ver prazo atual</button>'+
      '<button type="button" id="termEdit">Editar em novo cenário</button>'+
      (proposal.mustCopy?'':'<button type="button" id="termUse">Aplicar e editar</button>')+'</div>'+
      '<p id="termFlowWarning" class="flowWarning" role="alert"></p>'+
      '<div class="scroll" tabindex="0" role="region" aria-label="Parcelas de '+period(term)+'">'+
      '<table aria-label="Parcelas do prazo selecionado em reais"><thead><tr>'+headings.map(label=>'<th scope="col">'+label+'</th>').join('')+
      '</tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="row bottom"><span class="termPreviewCost">'+totals+'</span></div>'+extra;
    if (controls.flowMarkup !== html || !preview.innerHTML) {
      preview.innerHTML = controls.flowMarkup = html;
      $id('termBack').onclick = () => choose(proposal.term);
      $id('termEdit').onclick = () => accept(true,true);
      if (!proposal.mustCopy) $id('termUse').onclick = () => accept(false,true);
    }
  }

  function choose(term) {
    const next = proposal.map.get(term);
    if (!next) return;
    target = term;
    const {box, bar, ver, apply, limpar} = controls;
    const escolhidos = marcados(), cheio = escolhidos.length >= LIMITE;
    const currentTerm = proposal.term, base = proposal.map.get(currentTerm);
    for (const row of box.querySelectorAll('tr[data-term]')) {
      const selected = escolhidos.includes(Number(row.dataset.term)), input = row.querySelector('input');
      row.classList.toggle('termChosen', selected);
      input.checked = selected;
      input.disabled = cheio && !selected;
      input.title = input.disabled ? 'Até ' + LIMITE + ' prazos por vez. Desmarque um para trocar.' : '';
    }
    (box.dataset ||= {}).foco = term;
    // Com um só prazo além do atual, a frase explica a troca. Com mais, lista os marcados.
    const troca = escolhidos.length === 2 && escolhidos.includes(currentTerm) && term !== currentTerm;
    bar.hidden = escolhidos.length < 2 && currentTerm === term;
    bar.classList.toggle('soMarcas', !troca);
    bar.querySelector('.termActions').replaceChildren(...[escolhidos.length > 1 && ver,
      troca && !proposal.mustCopy && apply, !troca && escolhidos.length > 1 && limpar].filter(Boolean));
    showFlow(term, next);
    if (bar.hidden) {
      for (const id of ['termHeadline','termImpact','termWarning']) $id(id).textContent = '';
      return;
    }
    if (!troca) {
      $id('termHeadline').textContent = escolhidos.length > 1 ? escolhidos.length + ' prazos marcados' + (cheio ? ', o máximo' : '') :
        'Marque outro prazo para comparar com ' + period(term);
      $id('termImpact').textContent = $id('termWarning').textContent = '';
      return;
    }
    $id('termHeadline').textContent = 'De ' + currentTerm + ' para ' + period(term);
    $id('termImpact').textContent = change(proposal.label, base.payment, next.payment) +
      ' e ' + change('os juros totais', base.interest, next.interest, true) + '.';
    const warnings = [];
    if (next.over) warnings.push('O limite de caixa é ultrapassado em ' + period(next.over) + '.');
    if (next.early) warnings.push('O saldo é quitado antes do prazo informado.');
    if (proposal.adjusted) warnings.push('Confira os ajustes mantidos neste prazo.');
    $id('termWarning').textContent = warnings.join(' ');
  }

  function option(term, p, s, view, calc, count, ver) {
    const here = term === p.term;
    let result = s, edits = view.count, grace = p.grace, op = p, fluxo = view;
    if (!here && p.painel) {
      op = giroLayout(p, term);
      grace = op.grace;
      const v = flowOverrides('', op.months, op.grace, view.origin);
      edits = v.count; fluxo = v;
      result = GiroMath.solve({...op, edits:v.edits, dates:v.due, prefix:[]});
    } else if (!here) {
      const n = term - p.grace;
      if (n < 1) throw new Error('Carência');
      result = calc(n); edits = count(n); op = {...p, term, months:n}; fluxo = ver?.(n) || {edits:{}, due:{}};
    }
    const n = result.rows.filter(r => r.payment > 0).length;
    return {payment:result.payment, cost:result.cost, total:giroTotalPaid(result), net:result.net,
      monthly:result.monthly, annual:result.cet, iof:result.tax.total, interest:result.interest,
      rows:result.rows, overRows:result.capacity.over, grace, capitalized:result.capitalizedGrace,
      edits, op, fluxo, solved:result, peak:result.capacity.monthlyPeak.total, over:result.capacity.over.length, early:result.earlyEnd,
      count:n + (n === 1 ? ' pagamento' : ' pagamentos')};
  }

  function draw(s, p, view, calc, count, ver) {
    if (!controls) controls = setup();
    const {mainButton, more, box, apply} = controls;
    mainButton.setAttribute('aria-pressed', String(!expanded));
    more.setAttribute('aria-pressed', String(expanded));
    mainButton.disabled = more.disabled = false;
    const key = [window.getScenarioMeta?.().id, p.term, p.painel].join('/');
    const cenario = window.getScenarioMeta?.().id;
    if (key !== contextKey) { target = undefined; box.scrollTop = box.scrollLeft = 0; }
    contextKey = key;
    if (!marcas.has(cenario)) marcas.set(cenario, {atual:true, outros:new Set()});
    marca = marcas.get(cenario);
    // O resumo inclui o prazo informado, mesmo quando está fora das referências.
    const allTerms=expanded && $id('termsBox')?.open!==false;
    // Um prazo marcado continua na lista, mesmo fora das referências.
    const terms = withCurrent(allTerms ? Array.from({length:49}, (_,i)=>12+i) : main, p.term, ...marca.outros);
    const annualInput = plan.rateUnit === 'aa' && !plan.findRate;
    const rateUnit = annualInput ? 'a.a.' : 'a.m.';
    const rate = giroPct(annualInput ? giroAnnual(p.rate) : p.rate);
    const title = p.system === 'bullet' ? 'Quitação' : p.painel && p.grace ? '1ª com amortização' : '1ª parcela';
    const labels = ['Prazo','Taxa '+rateUnit,title,'Juros totais','Valor líquido','Custo total','Total pago','CET a.a.','IOF','CET a.m.'];
    const map = new Map();
    const rows = terms.map(term => {
      let item;
      try { item = option(term, p, s, view, calc, count, ver); }
      catch {
        const reason = term <= p.graceMonths ? 'Prazo menor ou igual à carência' :
          p.system !== 'bullet' && (term-p.graceMonths)%p.period ? 'Incompatível com a periodicidade' :
          plan.adapt ? 'Incompatível com os limites' : 'Confira datas, valores e encargos';
        return '<tr class="termInvalid"><th scope="row">'+period(term)+'</th><td colspan="9">'+reason+'</td></tr>';
      }
      map.set(term, item);
      const here = term === p.term;
      const peak = cents(item.peak)-cents(item.payment) > (p.system==='price' && !item.edits ? 2 : 1);
      const max = peak ? '<small class="termPeak">Máx. mensal '+fmt(item.peak)+'</small>' : '';
      return '<tr data-term="'+term+'"'+(here?' class="termCurrent"':'')+'><th scope="row"><label>'+
        '<input type="checkbox" name="termChoice" value="'+term+'" aria-label="Comparar '+period(term)+(here?', prazo atual':'')+'">'+
        '<span>'+term+'<span class="termUnit">'+(term===1?' mês':' meses')+'</span>'+(item.edits?' *':'')+'</span>'+
        (here?'<small>Atual</small>':'')+'</label></th>'+
        [rate,fmt(item.payment)+max,fmt(item.interest),fmt(item.net),fmt(item.cost),fmt(item.total),giroPct(item.annual,true),fmt(item.iof),giroPct(item.monthly,true)]
          .map(value=>'<td>'+value+'</td>').join('')+'</tr>';
    });
    const adjusted = [...map.values()].some(item=>item.edits);
    $id('compare').classList.toggle('hasEdits', adjusted);
    $id('basis').textContent = 'Prazo informado · '+period(p.term)+(adjusted?' · * Fluxo editado':'');
    $id('hint').textContent = 'Valores em R$' + (p.graceMonths?' · A carência está incluída no prazo.':'');
    const mustCopy = !!(plan.findRate && p.painel && Object.keys(p.dates||{}).length);
    apply.disabled = mustCopy;
    // Ao sair de um campo, a formatação pode recalcular os mesmos valores
    // entre o toque e o clique. Preserve a linha que está recebendo o foco.
    const markup = '<table aria-label="Prazos e custos em reais"><thead><tr>'+labels.map(label=>'<th scope="col">'+label+'</th>').join('')+
      '</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    if (proposal?.markup !== markup) {
      const x = box.scrollLeft, y = box.scrollTop;
      box.innerHTML = markup;
      box.scrollLeft=x; box.scrollTop=y;
    }
    proposal = {map, markup, term:p.term, offset:p.painel?0:p.grace, adjusted, mustCopy,
      byDay:p.base==='dc', rate:rate+' '+rateUnit,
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
  window.giroForgetMarks = () => { marcas.clear(); marca = {atual:true, outros:new Set()}; };
  window.giroTermSnapshot=()=>proposal && withCurrent(main,proposal.term).map(months=>({
    months, active:months===proposal.term, payment:proposal.map.get(months)?.payment
  }));
  window.giroDrawTerms = draw;
  window.giroClearTerms = () => {
    proposal = null;
    target = undefined;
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
