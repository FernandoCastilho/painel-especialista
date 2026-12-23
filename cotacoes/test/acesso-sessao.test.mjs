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
async function setup(t,{today=true,required=true,reduzido=false,token='fixture'}={}){
 const requests=[],visits=[],clears=[],timers=[];const child=React.createElement('div',null,'PAINEL PRIVADO')
 const deps={react:React,'./AcessoPorEmail.css':{},'./acessoEmail.js':{...access,exigirAcesso:()=>required,lerAcesso:()=>({email:'teste@example.com',token}),validarAcesso:()=>{const d=deferred();requests.push(d);return d.promise},registrarVisita:async a=>{visits.push(a);return {ok:true}},limparAcesso:()=>clears.push(true)}}
 const code=(await transform(await readFile(new URL('../src/AcessoPorEmail.jsx',import.meta.url),'utf8'),{loader:'jsx',format:'cjs',jsx:'automatic'})).code
 const module={exports:{}}
 const window={innerWidth:1000,innerHeight:800,matchMedia:()=>({matches:reduzido}),addEventListener(){},removeEventListener(){}}
 runInNewContext(code,{module,exports:module.exports,require:n=>deps[n]??require(n),window,localStorage:{getItem:()=>today?new Date().toISOString().slice(0,10):null,setItem(){}},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){}})
 const render=hookRenderer(()=>module.exports.default({children:child}));t.after(()=>render.close());await render.settle()
 const concluirOnda=async()=>{timers.splice(0).forEach(({fn})=>fn());await render.settle()}
 return{render,requests,visits,clears,child,timers,concluirOnda}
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

const tokenValido=()=>`${Math.floor(Date.now()/1000)+3600}.${'a'.repeat(43)}`
const textoDe=h=>nodes(h.render.value).flatMap(n=>[n.props?.children].flat()).filter(x=>typeof x==='string').join(' ')
test('offline: sessão lembrada válida abre antes da conferência e continua aberta sem rede',async t=>{
 const h=await setup(t,{today:false,reduzido:true,token:tokenValido()})
 assert.equal(h.render.value,h.child,'abre sem esperar o servidor');assert.equal(h.requests.length,1,'conferência em segundo plano')
 h.requests[0].resolve({ok:false,rede:true,erro:'Sem rede'});await h.render.settle()
 assert.equal(h.render.value,h.child,'sem rede continua aberto');assert.equal(h.clears.length,0);assert.equal(h.visits.length,0,'visita só depois da conferência')
 assert.ok(h.timers.some(x=>x.ms===60000),'agenda nova conferência em 1 minuto')
 h.timers.filter(x=>x.ms===60000).forEach(({fn})=>fn());await h.render.settle()
 assert.equal(h.requests.length,2);h.requests[1].resolve({ok:true});await h.render.settle()
 assert.equal(h.render.value,h.child);assert.equal(h.visits.length,1,'conferida, registra a visita do dia')
})
test('offline: sessão revogada ou adulterada cai quando a conferência volta',async t=>{
 const h=await setup(t,{reduzido:true,token:tokenValido()})
 assert.equal(h.render.value,h.child)
 h.requests[0].resolve({ok:false,revogado:true,erro:'Acesso não reconhecido.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child,'fecha o painel');assert.equal(h.clears.length,1,'apaga a sessão guardada')
})
test('offline: sessão vencida não abre, nem sem rede',async t=>{
 const vencido=`${Math.floor(Date.now()/1000)-60}.${'a'.repeat(43)}`
 const h=await setup(t,{reduzido:true,token:vencido})
 assert.notEqual(h.render.value,h.child,'vencida não abre sem conferir')
 h.requests[0].resolve({ok:false,rede:true,erro:'Sem rede'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.match(textoDe(h),/sessão venceu/)
})
test('offline: vencimento longe demais (adulterado) não abre sem conferir',async t=>{
 const longe=`${Math.floor(Date.now()/1000)+30*24*3600}.${'a'.repeat(43)}`
 const h=await setup(t,{reduzido:true,token:longe})
 assert.notEqual(h.render.value,h.child)
 h.requests[0].resolve({ok:false,revogado:true,erro:'Acesso não reconhecido.'});await h.render.settle()
 assert.notEqual(h.render.value,h.child);assert.equal(h.clears.length,1)
})
