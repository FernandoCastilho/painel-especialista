import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'
import { timeWeightedMean } from '../src/terminal.js'
const t=(h,m)=>Date.parse(`2026-12-18T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00-03:00`)
test('média ponderada tempo exemplo Auditor 5,1250',()=>{
 const m=timeWeightedMean([{t:t(9,5),bid:5},{t:t(9,20),bid:5.2},{t:t(9,50),bid:5.1},{t:t(10,5),bid:5.4}],'2026-12-18')
 assert.equal(m.value,5.125); assert.equal(m.coverage,1)
})
test('lacuna grande oculta média',()=>{
 assert.equal(timeWeightedMean([{t:t(9,5),bid:5},{t:t(9,20),bid:5.2},{t:t(9,50),bid:5.1},{t:t(11,5),bid:5.4}],'2026-12-18'),null)
})
test('barras Ibov completas pesam 5 min',()=>{
 const pts=Array.from({length:8},(_,i)=>[t(9,5)+i*300000,100+i])
 const m=timeWeightedMean(pts,'2026-12-18',{barMinutes:5,now:t(12,0)})
 assert.ok(m); assert.equal(m.value,103.5)
})
test('traço azul e coleta EURUSD/Ibov',()=>{
 const desk=readFileSync(new URL('../src/TerminalDesk.jsx',import.meta.url),'utf8')
 const css=readFileSync(new URL('../src/Terminal.css',import.meta.url),'utf8')
 const quotes=readFileSync(new URL('../scripts/quotes-lib.mjs',import.meta.url),'utf8')
 const indices=readFileSync(new URL('../scripts/fetch-indices.mjs',import.meta.url),'utf8')
 assert.match(desk,/kpi-range-mean/); assert.match(desk,/│ média/); assert.match(css,/#4da3ff/)
 assert.match(quotes,/snaps\.EURUSD/); assert.match(indices,/intradayUrl/)
})
