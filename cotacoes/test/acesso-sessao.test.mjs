import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { hookRenderer, deferred } from './helpers/hooks.mjs'
import * as access from '../src/acessoEmail.js'
const require=createRequire(import.meta.url)
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n&&typeof n==='object'?[n,...nodes(n.props?.children)]:[]
const temOnda=h=>nodes(h.render.value).some(n=>n.props?.className==='acesso-onda')
async function setup(t,{today=true,required=true,reduzido=false,diaOk=true,cartao=false,token=`${Math.floor(Date.now()/1000)+7*24*3600}.${'a'.repeat(43)}`}={}){
 const dias=[],requests=[],visits=[],clears=[],timers=[];const child=React.createElement('div',null,'PAINEL PRIVADO')
 const deps={react:React,'./AcessoPorEmail.css':{},'./acessoEmail.js':{...access,exigirAcesso:()=>required,lerAcesso:()=>({email:'ana@empresa.test',token}),validarAcesso:()=>{const d=deferred();requests.push(d);return d.promise},registrarVisita:async a=>{visits.push(a);return {ok:true}},limparAcesso:()=>clears.push(true),diaConfirmado:()=>diaOk,confirmarDia:e=>dias.push(e)}}
 const code=(await transform(await readFile(new URL('../src/AcessoPorEmail.jsx',import.meta.url),'utf8'),{loader:'jsx',format:'cjs',jsx:'automatic'})).code
 const module={exports:{}}
 const window={innerWidth:1000,innerHeight:800,matchMedia:()=>({matches:reduzido}),addEventListener(){},removeEventListener(){}}
 runInNewContext(code,{module,exports:module.exports,require:n=>deps[n]??require(n),window,localStorage:{getItem:()=>today?new Date().toISOString().slice(0,10):null,setItem(){}},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){}})
 const render=hookRenderer(()=>module.exports.default({children:child,registrarVisitaAtiva:!cartao}));t.after(()=>render.close());await render.settle()
 const concluirOnda=async()=>{timers.splice(0).forEach(({fn})=>fn());await render.settle()}
 return{dias,render,requests,visits,clears,child,timers,concluirOnda}
}
test('sessão salva não exibe conteúdo antes da validação, mesmo com visita de hoje',async t=>{
 const h=await setup(t);assert.notEqual(h.render.value,h.child);assert.equal(h.requests.length,1)
 h.requests[0].resolve({ok:false,revogado:true,erro:'E-mail bloqueado'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.equal(h.clears.length,1);assert.equal(h.visits.length,0);assert.equal(temOnda(h),false,'negado não tem onda')
})
test('rede indisponível mantém conteúdo fechado e permite tentar novamente sem apagar sessão',async t=>{
 const h=await setup(t);h.requests[0].resolve({ok:false,rede:true,erro:'Sem rede'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.equal(h.clears.length,0)
 nodes(h.render.value).find(n=>n.type==='button').props.onClick();await h.render.settle()
 assert.equal(h.requests.length,2);h.requests[1].resolve({ok:true});await h.render.settle()
 assert.equal(temOnda(h),true,'sessão liberada dispara a onda');await h.concluirOnda()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1,'visita registrada na entrada (sessão de 1 dia)')
})
test('validação permitida registra visita diária somente quando ainda não registrada',async t=>{
 const h=await setup(t,{today:false});h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(temOnda(h),true);await h.concluirOnda()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1)
})
test('onda da sessão lembrada dispara uma vez só e não reconfere o acesso',async t=>{
 const h=await setup(t);h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(temOnda(h),true);assert.equal(h.timers.filter(x=>x.ms>1000).length,1)
 await h.concluirOnda();assert.equal(h.render.value,h.child);assert.equal(temOnda(h),false)
 assert.equal(h.requests.length,1,'sem nova conferência depois da onda')
})
test('movimento reduzido na sessão lembrada entra direto, sem onda',async t=>{
 const h=await setup(t,{reduzido:true});h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(temOnda(h),false)
})
test('prévia e fluxo sem exigência continuam livres e não consultam servidor',async t=>{
 const h=await setup(t,{required:false});assert.equal(h.render.value,h.child);assert.equal(h.requests.length,0)
})

test('erro interno mantém sessão lembrada, conteúdo fechado e nova tentativa disponível',async t=>{
 const h=await setup(t);h.requests[0].resolve({ok:false,erro:'Erro no servidor. Tente de novo em instantes.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.equal(h.clears.length,0)
 nodes(h.render.value).find(n=>n.type==='button').props.onClick();await h.render.settle()
 assert.equal(h.requests.length,2);h.requests[1].resolve({ok:true});await h.render.settle()
 assert.equal(temOnda(h),true);await h.concluirOnda();assert.equal(h.render.value,h.child)
})

const tokenValido=()=>`${Math.floor(Date.now()/1000)+7*24*3600}.${'a'.repeat(43)}`
const textoDe=h=>nodes(h.render.value).flatMap(n=>[n.props?.children].flat()).filter(x=>typeof x==='string').join(' ')
test('sessão lembrada válida não abre antes da confirmação do servidor',async t=>{
 const h=await setup(t,{today:false,reduzido:true,token:tokenValido()})
 assert.notEqual(h.render.value,h.child,'não abre antes da resposta');assert.equal(h.requests.length,1)
 assert.match(textoDe(h),/Conferindo seu acesso/)
 h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1)
})
test('falha de rede mantém o painel fechado e permite tentar de novo ou pedir código',async t=>{
 const h=await setup(t,{reduzido:true,token:tokenValido()})
 assert.notEqual(h.render.value,h.child)
 h.requests[0].resolve({ok:false,rede:true,erro:'Não foi possível falar com o servidor agora. Tente de novo.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child,'sem rede continua fechado');assert.equal(h.clears.length,0);assert.equal(h.visits.length,0)
 assert.match(textoDe(h),/Tente de novo|Tentar novamente/)
 assert.match(textoDe(h),/Entrar com código por e-mail/)
 nodes(h.render.value).find(n=>n.type==='button').props.onClick();await h.render.settle()
 assert.equal(h.requests.length,2);h.requests[1].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1)
})
test('sessão revogada ou adulterada não abre e apaga a sessão guardada',async t=>{
 const h=await setup(t,{reduzido:true,token:tokenValido()})
 assert.notEqual(h.render.value,h.child)
 h.requests[0].resolve({ok:false,revogado:true,erro:'Acesso não reconhecido.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child,'fecha o painel');assert.equal(h.clears.length,1,'apaga a sessão guardada')
})
test('sessão vencida não abre, nem sem rede',async t=>{
 const vencido=`${Math.floor(Date.now()/1000)-60}.${'a'.repeat(43)}`
 const h=await setup(t,{reduzido:true,token:vencido})
 assert.notEqual(h.render.value,h.child,'vencida não abre sem conferir')
 assert.equal(h.requests.length,0,'vencida no próprio dia seguinte nem consulta o servidor')
 assert.equal(h.clears.length,1)
 assert.match(textoDe(h),/E-mail|Enviar código/)
})
test('vencimento longe demais não abre e apaga a sessão guardada',async t=>{
 const longe=`${Math.floor(Date.now()/1000)+31*24*3600}.${'a'.repeat(43)}`
 const h=await setup(t,{reduzido:true,token:longe})
 assert.notEqual(h.render.value,h.child)
 assert.equal(h.requests.length,0)
 assert.equal(h.clears.length,1)
})

const botao=(h,texto)=>nodes(h.render.value).find(n=>n.type==='button'&&[n.props.children].flat().some(x=>typeof x==='string'&&x.includes(texto)))
test('primeira abertura do dia pergunta; Continuar confere no servidor, abre e registra uma linha',async t=>{
 const h=await setup(t,{reduzido:true,diaOk:false})
 assert.ok(botao(h,'Continuar como'));assert.equal(h.requests.length,0,'espera o toque')
 botao(h,'Continuar como').props.onClick();await h.render.settle()
 assert.deepEqual(h.dias,['ana@empresa.test']);assert.equal(h.requests.length,1);assert.notEqual(h.render.value,h.child,'ainda espera o servidor')
 h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1)
 assert.match(h.visits[0].abertura,/^[a-zA-Z0-9_-]{16,80}$/)
})
test('Trocar de pessoa apaga a sessão e volta ao e-mail com código, sem registrar',async t=>{
 const h=await setup(t,{reduzido:true,diaOk:false})
 botao(h,'Trocar de pessoa').props.onClick();await h.render.settle()
 assert.equal(h.clears.length,1);assert.equal(h.requests.length,0);assert.equal(h.visits.length,0);assert.equal(h.dias.length,0)
 assert.match(textoDe(h),/Enviar código/)
})
test('bloqueado depois do Continuar não abre nem registra',async t=>{
 const h=await setup(t,{reduzido:true,diaOk:false})
 botao(h,'Continuar como').props.onClick();await h.render.settle()
 h.requests[0].resolve({ok:false,revogado:true,erro:'E-mail bloqueado'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.equal(h.clears.length,1);assert.equal(h.visits.length,0)
})
test('sessão vencida vai direto ao código, sem perguntar o dia',async t=>{
 const h=await setup(t,{diaOk:false,token:`${Math.floor(Date.now()/1000)-60}.${'a'.repeat(43)}`})
 assert.equal(botao(h,'Continuar como'),undefined);assert.match(textoDe(h),/Enviar código/)
})
test('cartão da Lousa não pergunta, não marca o dia, não registra e não apaga a sessão',async t=>{
 const h=await setup(t,{reduzido:true,diaOk:false,cartao:true})
 assert.equal(h.requests.length,1);h.requests[0].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,0);assert.equal(h.dias.length,0)
 const r=await setup(t,{cartao:true});r.requests[0].resolve({ok:false,revogado:true,erro:'E-mail bloqueado'});await r.render.settle()
 assert.notEqual(r.render.value,r.child);assert.equal(r.clears.length,0)
 const v=await setup(t,{cartao:true,token:`${Math.floor(Date.now()/1000)-60}.${'a'.repeat(43)}`})
 assert.equal(v.clears.length,0)
 for(const x of [r,v]){assert.match(textoDe(x),/entre de novo pelo Painel/);assert.equal(nodes(x.render.value).some(n=>n.type==='input'||n.type==='form'),false,'cartão não tem formulário de entrada')}
})

test('fim de semana fecha a sessão lembrada sem apagar, com aviso de segunda-feira',async t=>{
 const h=await setup(t,{reduzido:true})
 h.requests[0].resolve({ok:false,erro:'fim_de_semana',mensagem:'No fim de semana o painel fica fechado para a equipe. Volte na segunda-feira.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child,'painel fechado no fim de semana')
 assert.equal(h.clears.length,0,'sessão guardada fica para a segunda')
 assert.equal(h.visits.length,0)
 assert.match(textoDe(h),/segunda-feira/)
})
