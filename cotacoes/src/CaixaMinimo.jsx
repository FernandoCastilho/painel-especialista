import CalcBack from './CalcBack.jsx'
import './CaixaMinimo.css'
import {useState} from 'react';
import {meses, exemplo, simular, maximo} from './caixa.mjs';

const names = {base:'Base',adverso:'Adverso',estresse:'Estresse'};
const fullMonths=['janeiro','fevereiro','março','abril','maio','junho'];
const n=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:5});
const percentual=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const exemploFormatado={...exemplo,margem:percentual.format(exemplo.margem)};
const fmt=value=>n.format(value);
const money=value=>value===0?'R$ 0':'R$ '+fmt(value)+' mil';
const balance=plan=>plan.falta?'Faltam '+money(plan.falta):plan.sobra?'Sobram '+money(plan.sobra):'O caixa cobre exatamente o mínimo';
const critical=plan=>plan.mesesCriticos.map(i=>meses[i]).join(', ')||'Nenhum';
function number(value,limit=maximo) {
  const text=String(value).trim().replace(',','.');
  if (!/^\d+(?:\.\d{0,2})?$/.test(text)||Number(text)>limit) return null;
  return Number(text);
}
function parseDraft(draft){
  const data={
    recebimentos:draft.recebimentos.map(v=>number(v)),
    pagamentos:draft.pagamentos.map(v=>number(v)),
    caixa:number(draft.caixa),margem:number(draft.margem,100),
    adverso:{...draft.adverso,valor:number(draft.adverso.valor)},
    estresse:{...draft.estresse,valor:number(draft.estresse.valor)}
  };
  return [...data.recebimentos,...data.pagamentos,data.caixa,data.margem,data.adverso.valor,data.estresse.valor].includes(null)?null:data;
}

function Amount({value,label,update,percent=false}) {
  const invalid=number(value,percent?100:maximo)===null;
  return <input type="text" inputMode="decimal" autoComplete="off" aria-label={label}
    aria-invalid={invalid} aria-describedby={invalid?'caixa-erro':undefined}
    value={value} onBlur={percent && !invalid ? ()=>update(percentual.format(number(value))) : undefined}
    onFocus={event=>event.target.select()} onChange={event=>update(event.target.value)}/>;
}

function Step({step,title,children}) {
  return <section className="cash-step" aria-labelledby={'cash-title-'+step}>
    <h3 id={'cash-title-'+step} tabIndex={-1}><span>{step}</span>{title}</h3>
    {children}
  </section>;
}

function Projection({draft,set,plan}) {
  return <Step step="1" title="Projete o fluxo mensal">
    <p>Edite os recebimentos e pagamentos da base em R$ mil, sem novas captações. O líquido é a diferença entre eles. O acumulado começa em zero, sem incluir o caixa de abertura.</p>
    <div className="projection">
      <div className="month-head" aria-hidden="true"><span>Base · R$ mil</span><span>Recebimentos</span><span>Pagamentos</span><span>Líquido</span><span>Acumulado</span></div>
      {meses.map((month,i)=><div className="month" key={month} role="group" aria-label={fullMonths[i]}>
        <strong>{month}</strong>
        {['recebimentos','pagamentos'].map(key=>{
          const label=key==='recebimentos'?'Recebimentos':'Pagamentos';
          return <label key={key}><span>{label}</span>
            <Amount label={label+' de '+fullMonths[i]+' em R$ mil'} value={draft[key][i]}
              update={value=>set({...draft,[key]:draft[key].map((old,j)=>j===i?value:old)})}/>
          </label>;
        })}
        {['liquido','acumulado'].map(key=><div key={key} className="month-value">
          <span>{key==='liquido'?'Líquido':'Acumulado'}</span>
          <b>{plan?fmt(plan[key][i]):'—'}</b>
        </div>)}
      </div>)}
    </div>
  </Step>;
}

function ScenarioSwitch({scenario,choose}) {
  return <div className="cash-switch" role="group" aria-label="Cenário do gráfico e do cálculo">
    {Object.entries(names).map(([key,name])=><button key={key} aria-pressed={key===scenario} onClick={()=>choose(key)}>{name}</button>)}
  </div>;
}

function Chart({plan,scenario,choose}) {
  const values=plan?.acumulado??[];
  const longValues=values.some(value=>fmt(value).length>5);
  const high=Math.max(0,...values),low=Math.min(0,...values);
  const scale=high-low||1;
  const zero=values.every(v=>v===0)?50:100*high/scale;
  return <Step step="2" title="Localize o maior déficit">
    <ScenarioSwitch scenario={scenario} choose={choose}/>
    {plan&&<>
      <div className="plot-title">Fluxo acumulado em R$ mil · {names[scenario]}</div>
      <div className="cash-plot" style={{'--zero':zero+'%'}} role="img" aria-label={'Fluxo acumulado em milhares de reais. '+values.map((v,i)=>fullMonths[i]+' '+fmt(v)).join(', ')}>
        <div className="cash-zero">0</div>
        {values.map((v,i)=>{
          const height=Math.abs(v)/scale*100;
          return <div className="cash-column" key={i}>
            <div className={plan.mesesCriticos.includes(i)?'cash-bar critical':'cash-bar'} style={{height:height+'%',top:(v>0?zero-height:zero)+'%'}}/>
          </div>;
        })}
      </div>
      <div className="plot-labels">
        {values.map((v,i)=><div key={i} className={plan.mesesCriticos.includes(i)?'critical-label':''}>
          <span>{meses[i]}</span>{!longValues&&<b>{fmt(v)}</b>}
        </div>)}
      </div>
      {longValues&&<dl className="plot-values">{values.map((value,i)=>
        <div key={i} className={plan.mesesCriticos.includes(i)?'critical-label':''}>
          <dt>{meses[i]}</dt><dd>{fmt(value)}</dd>
        </div>)}</dl>}
      <p className="cash-note">{plan.deficit>0?
        <>O maior déficit é <strong>{money(plan.deficit)}</strong> em {plan.mesesCriticos.map(i=>fullMonths[i]).join(', ')}. Esse é o caixa inicial necessário para que nenhum mês termine no negativo, antes da reserva.</>:
        <>Nenhum mês termina com déficit. A necessidade calculada pelos fechamentos mensais é zero.</>}</p>
    </>}
    <p className="cash-caption">O fechamento mensal pode esconder uma falta de caixa entre o vencimento de uma conta e a entrada de uma venda. Confira também o fluxo diário.</p>
  </Step>;
}

function Cushion({draft,set,plan,scenario}) {
  return <Step step="3" title="Calcule a reserva">
    <p>A margem é uma hipótese deste exercício. Ela incide sobre o maior déficit de cada cenário.</p>
    <div className="cash-assumptions">
      <label>Caixa inicial disponível (R$ mil)<Amount label="Caixa inicial disponível em R$ mil" value={draft.caixa} update={value=>set({...draft,caixa:value})}/></label>
      <label>Margem de reserva (%)<Amount label="Margem de reserva em porcentagem" percent value={draft.margem} update={value=>set({...draft,margem:value})}/></label>
    </div>
    {plan&&<>
      <div className="cash-equation">
        <div><span>Maior déficit</span><strong>{money(plan.deficit)}</strong></div>
        <span>+</span><div><span>Reserva de {percentual.format(number(draft.margem))}%</span><strong>{money(plan.reserva)}</strong></div>
        <span>=</span><div><span>Caixa inicial mínimo</span><strong>{money(plan.minimo)}</strong></div>
      </div>
      <p className={'cash-balance'+(plan.falta?' shortfall':'')}>{names[scenario]} · {balance(plan)}.</p>
    </>}
  </Step>;
}

function Delay({id,draft,set,plan}) {
  const scenario=draft[id],name=names[id];
  const update=patch=>set({...draft,[id]:{...scenario,...patch}});
  return <fieldset>
    <legend>{name}</legend>
    <div className="cash-delay">
      <label>Adiar (R$ mil)<Amount label={'Valor a adiar em R$ mil, '+name} value={scenario.valor} update={v=>update({valor:v})}/></label>
      <label>De<select aria-label={'Mês de origem, '+name} value={scenario.origem} onChange={e=>{
        const origem=Number(e.target.value);
        update({origem,destino:Math.max(origem+1,scenario.destino)});
      }}>{meses.map((m,i)=><option key={m} value={i}>{m}</option>)}</select></label>
      <label>Para<select aria-label={'Destino, '+name} value={scenario.destino} onChange={e=>update({destino:Number(e.target.value)})}>
        {[...meses,'Após jun.'].map((m,i)=>i>scenario.origem&&<option key={m} value={i}>{m}</option>)}
      </select></label>
    </div>
    {plan?.limitado&&<p className="cash-warning" role="status">O valor excede o recebimento de {fullMonths[scenario.origem]}. O atraso foi limitado a {money(plan.aplicado)}.</p>}
    {plan&&<p className="cash-caption">{plan.aplicado===0?'Nenhum recebimento foi adiado.':
      plan.fora?money(plan.fora)+' ficam fora do semestre. A entrada ocorre após junho.':
      money(plan.aplicado)+' passam de '+fullMonths[scenario.origem]+' para '+fullMonths[scenario.destino]+'. O total do semestre permanece igual.'}</p>}
  </fieldset>;
}

function Comparison({plans,scenario,choose}) {
  const metrics=[
    ['Valor adiado',p=>fmt(p.aplicado)],
    ['Mês crítico',critical],
    ['Déficit máximo',p=>fmt(p.deficit)],
    ['Reserva',p=>fmt(p.reserva)],
    ['Caixa mínimo',p=>fmt(p.minimo)],
    ['Variação do mínimo',p=>{
      const delta=Math.round((p.minimo-plans.base.minimo)*100000)/100000;
      return (delta>0?'+':'')+fmt(delta);
    }],
    ['Disponibilidade',p=>p.falta?'Falta '+fmt(p.falta):p.sobra?'Sobra '+fmt(p.sobra):'Exata']
  ];
  return <div className="cash-comparison" aria-label="Comparação em R$ mil" role="group">
    <div className="comparison-head" aria-hidden="true"><b>R$ mil</b>{metrics.map(([label])=><span key={label}>{label}</span>)}</div>
    {Object.entries(names).map(([id,name])=>
      <div className={scenario===id?'comparison-col selected':'comparison-col'} key={id}>
        <button aria-label={'Aplicar cenário '+name} aria-pressed={scenario===id} onClick={()=>choose(id)}>{name}</button>
        {metrics.map(([label,read])=><div key={label}><span>{label}</span><b>{read(plans[id])}</b></div>)}
      </div>)}
  </div>;
}

// O fragmento da URL identifica a calculadora. A navegação interna preserva esse endereço.
function irPara(id) {
  const alvo=document.getElementById(id);
  alvo.focus({preventScroll:true});
  alvo.scrollIntoView({block:'start'});
}
export default function CaixaMinimo({onBack}) {
  const [draft,setDraft]=useState(exemploFormatado);
  const [scenario,choose]=useState('base');
  const data=parseDraft(draft);
  const plans=data&&simular(data);
  const selected=plans?.[scenario];
  return <section className="cx bw calc-standard calc-workspace caixa-minimo" aria-labelledby="cash-title">
    <div className="bw-heading calc-workspace-heading">
      <div className="calc-title-row">
        <CalcBack onBack={onBack} />
        <h2 id="cash-title" className="cx-title" tabIndex={-1}><span>Caixa mínimo</span></h2>
      </div>
    </div>
    <div className="cash">
      <header className="cash-header">
        <span className="subhead">Teste de estresse · Exemplo fictício</span>
        <div className="cash-actions">
          <button onClick={()=>{setDraft(exemploFormatado);choose('base')}}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1.5 7"/></svg>
            Restaurar exemplo
          </button>
        </div>
      </header>
      <div className="cash-answer" aria-live="polite">
        {selected ? <>
          <div><span>Caixa inicial mínimo com reserva · {names[scenario]}</span><strong>{money(selected.minimo)}</strong></div>
          <div><span>{selected.mesesCriticos.length>1?'Meses críticos':'Mês crítico'}</span><strong>{critical(selected)}</strong></div>
          <div className={selected.falta?'shortfall':''}><span>Com {money(data.caixa)} disponíveis</span><strong>{balance(selected)}</strong></div>
        </>:<p id="caixa-erro" role="alert">Revise os campos destacados. Informe valores de 0 a 99.999.999,99 em R$ mil e margem de 0,00% a 100,00%. Use até duas casas decimais, sem separador de milhar.</p>}
      </div>
      <nav className="steps-nav" aria-label="Ir para a etapa">
        {['Projeção','Déficit','Reserva','Atrasos'].map((name,index)=>
          <button key={name} onClick={()=>irPara('cash-title-'+(index+1))}>{index+1}. {name}</button>)}
      </nav>
      <Projection draft={draft} set={setDraft} plan={plans?.base}/>
      <div className="cash-middle">
        <Chart plan={selected} scenario={scenario} choose={choose}/>
        <Cushion draft={draft} set={setDraft} plan={selected} scenario={scenario}/>
      </div>
      <Step step="4" title="Simule atrasos nos recebimentos">
        <p>Os cenários partem da mesma base, sem somar atrasos. Escolha quanto adiar e quando receber. Se a data passar de junho, o valor sai da projeção.</p>
        <div className="cash-scenarios">
          {['adverso','estresse'].map(id=><Delay key={id} id={id} draft={draft} set={setDraft} plan={plans?.[id]}/>)}
        </div>
        {plans&&<>
          <p className="cash-caption">Valores em R$ mil. A variação compara o caixa mínimo com a base. Selecione o cenário para atualizar o gráfico e o cálculo da reserva.</p>
          <Comparison plans={plans} scenario={scenario} choose={choose}/>
          <button className="cash-return" onClick={()=>irPara('cash-title')}>Ver resultado do cenário {names[scenario]}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
          </button>
        </>}
      </Step>
    </div>
  </section>;
}
