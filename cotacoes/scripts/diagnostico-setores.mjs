import {spawnSync} from 'node:child_process'
import {latestCarta,HEAVY_PAGE,parseHeavyOverview} from './heavy-vehicles-lib.mjs'
const B='https://servicodados.ibge.gov.br/api/v3/agregados/'
const j=async u=>{for(let i=0;i<3;i++){try{const r=await fetch(u,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){if(i==2)throw e}}}
for(const t of [8888,8688,8694,8882,291,1092,1086,6903,2296,278,5459]){try{
 const m=await j(B+t+'/metadados'),p=await j(B+t+'/periodos')
 console.log('\n### '+t,m.nome,JSON.stringify(m.periodicidade));console.log('VAR',m.variaveis.map(v=>v.id+'='+v.nome+' ['+v.unidade+']').join(' | '))
 for(const c of m.classificacoes)console.log('C'+c.id,c.nome,c.categorias.slice(0,60).map(x=>x.id+'='+x.nome).join(' | ').slice(0,4500))
 console.log('PER',p.length,JSON.stringify(p[0]),JSON.stringify(p.slice(-3)))
}catch(e){console.log('ERRO',t,e.message)}}
for(const u of ['https://api.bcb.gov.br/dados/serie/bcdata.sgs.22741/dados/ultimos/3?formato=json','https://api-comexstat.mdic.gov.br/general/dates/updated'])try{console.log(u,JSON.stringify(await j(u)))}catch(e){console.log('ERRO',u,e.message)}
try{const h=await(await fetch(HEAVY_PAGE,{headers:{'user-agent':'PainelEspecialista/1.0 (estatisticas publicas ANFAVEA)'}})).text();console.log('CARTAS',[...h.matchAll(/carta(\d+)\.pdf/gi)].map(m=>m[1]).slice(0,8).join(','))
 const u=latestCarta(h);for(const url of [u,'https://www.anfavea.com.br/cartas/carta486.pdf','https://www.anfavea.com.br/cartas/carta487.pdf']){console.log('\n=== ',url);const r=await fetch(url,{headers:{'user-agent':'PainelEspecialista/1.0 (estatisticas publicas ANFAVEA)'}});console.log(r.status,r.headers.get('content-type'));const b=Buffer.from(await r.arrayBuffer());const x=spawnSync('python3',['cotacoes/scripts/read-heavy-pdf.py'],{input:b,maxBuffer:8e6});if(x.status){console.log(x.stderr.toString().slice(-500));continue}const d=JSON.parse(x.stdout);console.log('PAG',d.page);console.log(d.text.split('\n').map((l,i)=>i+'|'+l).join('\n'));try{console.log('OK',parseHeavyOverview(d.text,{sourceUrl:url}).period)}catch(e){console.log('FALHA',e.message)}}
}catch(e){console.log('ERRO anfavea',e.message)}
