const H={headers:{'user-agent':'Mozilla/5.0 (cotacoes-coleta)'}}
const q={ '8888':'v/all/p/last 1/c544/all','8688':'v/all/p/last 1/c11046/56726/c12355/all','8694':'v/all/p/last 1/c11046/all','8882':'v/all/p/last 1/c11046/all/c85/all','291':'v/all/p/last 1/c194/all','1092':'v/all/p/last 1','1086':'v/all/p/last 1','6903':'v/all/p/last 1/c842/all','2296':'v/all/p/last 1','278':'v/all/p/last 1' }
for(const [t,p] of Object.entries(q)){try{
 const r=await fetch(encodeURI('https://apisidra.ibge.gov.br/values/t/'+t+'/n1/all/'+p),{...H,signal:AbortSignal.timeout(60000)});const x=await r.text();if(!r.ok){console.log('###',t,'HTTP',r.status,x.slice(0,200));continue}
 const a=JSON.parse(x),h=a[0];console.log('###',t,a.length-1,JSON.stringify(h));const ds=['D2','D3','D4','D5'];for(const d of ds){const m=new Map(a.slice(1).filter(z=>z[d+'C']).map(z=>[z[d+'C'],z[d+'N']]));console.log(d,h[d+'N'],[...m].slice(0,70).map(z=>z.join('=')).join(' | '))}
}catch(e){console.log('###',t,'ERRO',e.message)}}
