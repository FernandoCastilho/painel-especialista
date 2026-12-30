import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenarAreas, trechosLinha, espessuraLinha, corInicial, contraste, encaixar } from '../lousa/src/lousa-apresentacao-geometria.js';
const a=(id,x,y,width=1280,height=720,name=id)=>({id,x,y,width,height,name,type:'frame'});
test('ordem de leitura por fileiras, área dentro de área fora',()=>{
  const lista=[a('c',0,900),a('b',1400,10),a('a',0,0),a('dentro',100,100,300,200)];
  assert.deepEqual(ordenarAreas(lista).map(x=>x.id),['a','b','c']);
});
test('linha contínua por fora, um trecho por área',()=>{
  const lista=ordenarAreas([a('a',0,0),a('b',1400,0),a('c',0,900)]);
  const t=trechosLinha(lista); assert.equal(t.length,3);
  assert.match(t[0],/^M 0 748 L 1280 748 C/); assert.match(t[1],/C .*1400 1648|C .* 1648/);
  assert.equal(espessuraLinha(lista),22);
});
test('cor inicial com contraste',()=>{
  assert.equal(corInicial('#000d3c'),'#ffffffff'); assert.equal(corInicial('#ffffff'),'#0131ffff'); assert.equal(corInicial('#ff6200'),'#000d3cff');
  assert.ok(contraste('#000d3c','#ff6200')>6);
});
test('encaixe inteiro com folga da linha',()=>{
  const e=encaixar(a('a',0,0),1366,768); assert.ok(e.zoom*1280<1366); assert.ok(e.zoom*(720+70)<768);
});

test('áreas duplicadas exatas mantêm a primeira, não somem as duas',()=>{
  const lista=ordenarAreas([a('a',0,0),a('b',0,0),a('c',1400,0)]);
  assert.deepEqual(lista.map(x=>x.id),['a','c']);
});
test('linha desce abaixo da vizinha mais alta da mesma fileira',()=>{
  const lista=ordenarAreas([a('a',0,0,1000,500),a('b',1200,0,1000,900)]);
  const t=trechosLinha(lista);
  assert.match(t[0],/^M 0 928 L 1000 928 C/);
  assert.match(t[1],/^M 1200 928 L 2200 928$/);
});
